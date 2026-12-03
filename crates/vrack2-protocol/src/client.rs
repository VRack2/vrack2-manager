//! WS-клиент VRack2 v2: авторизация ключом и команды поверх канала.
//!
//! Порядок такой же, как у эталона: кадры уходят в сокет в порядке `reqSeq`
//! (запись сериализована через очередь), ответы сопоставляются по `_pkgIndex`,
//! а сбой метки GCM считается гибелью канала, а не испорченным ответом.

use crate::channel::{Channel, ChannelError, Dispatch};
use crate::handshake::{refusal, AuthMode, Handshake, HandshakeError};
use crate::server_failure::ServerFailure;
use futures_util::stream::{SplitSink, SplitStream};
use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use thiserror::Error;
use tokio::sync::{broadcast, mpsc, oneshot};
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::MaybeTlsStream;
use tokio_tungstenite::WebSocketStream;

type WsStream = WebSocketStream<MaybeTlsStream<tokio::net::TcpStream>>;

/// Как долго ждать ответ на один запрос (эталон — 30 с).
pub const DEFAULT_TIMEOUT: Duration = Duration::from_secs(30);

/// Потолок на установку TCP/WS-соединения: без него `connect_async` на
/// недоступном хосте висит до TCP-таймаута ОС, а UI остаётся в «подключении».
pub const CONNECT_TIMEOUT: Duration = Duration::from_secs(20);

#[derive(Debug, Error)]
pub enum ClientError {
    #[error("vrack2: не удалось подключиться к {url}: {reason}")]
    Connect { url: String, reason: String },

    #[error("vrack2: соединение закрыто")]
    Closed,

    #[error("vrack2: таймаут ожидания ответа #{0}")]
    Timeout(u64),

    #[error("{0}")]
    Server(ServerFailure),

    #[error(transparent)]
    Handshake(#[from] HandshakeError),

    #[error(transparent)]
    Channel(#[from] ChannelError),
}

#[derive(Debug)]
struct ClientCore {
    channel: Mutex<Channel>,
    pending: Mutex<HashMap<u64, oneshot::Sender<Value>>>,
    writes: mpsc::UnboundedSender<String>,
    shutdown: Mutex<Option<oneshot::Sender<()>>>,
    /// Гасится в `fail`, чтобы подписчики (`run_pump`) получили `Closed`
    /// и сессия перешла в статус `closed`, как `remote.on('close')`.
    broadcasts: Mutex<Option<broadcast::Sender<Value>>>,
    closed: AtomicBool,
    level: Mutex<u64>,
    timeout: Duration,
}

/// Соединение с VRack2: авторизовано и готово к командам.
#[derive(Debug)]
pub struct VrackClient {
    core: Arc<ClientCore>,
    client_id: Value,
    mode: AuthMode,
}

impl VrackClient {
    pub async fn connect(
        url: &str,
        key: &str,
        private_key: Option<&str>,
    ) -> Result<Self, ClientError> {
        Self::connect_with(url, key, private_key, DEFAULT_TIMEOUT).await
    }

    pub async fn connect_with(
        url: &str,
        key: &str,
        private_key: Option<&str>,
        timeout: Duration,
    ) -> Result<Self, ClientError> {
        let (stream, _) = tokio::time::timeout(CONNECT_TIMEOUT, tokio_tungstenite::connect_async(url))
            .await
            .map_err(|_| ClientError::Connect {
                url: url.to_string(),
                reason: "connection timed out".to_string(),
            })?
            .map_err(|e| ClientError::Connect {
                url: url.to_string(),
                reason: e.to_string(),
            })?;
        let (writes, reads) = stream.split();
        let (tx, rx) = mpsc::unbounded_channel::<String>();
        let (shutdown_tx, shutdown_rx) = oneshot::channel();
        let core = Arc::new(ClientCore {
            channel: Mutex::new(Channel::new()),
            pending: Mutex::new(HashMap::new()),
            writes: tx,
            shutdown: Mutex::new(Some(shutdown_tx)),
            broadcasts: Mutex::new(Some(broadcast::channel(64).0)),
            closed: AtomicBool::new(false),
            level: Mutex::new(1000),
            timeout,
        });

        tokio::spawn(run_writer(Arc::clone(&core), writes, rx, shutdown_rx));
        tokio::spawn(run_reader(Arc::clone(&core), reads));

        let client = VrackClient {
            core,
            client_id: Value::Null,
            mode: AuthMode::Plain,
        };

        let auth = client.raw_request("apiKeyAuth", json!({ "key": key })).await?;
        let mut handshake = Handshake::from_auth_response(&auth, private_key)?;
        if handshake.is_cipher() {
            let frame = handshake.proof_frame()?;
            let proof = client
                .raw_request("apiPrivateAuth", json!({ "frame": frame }))
                .await?;
            if let Some(failure) = refusal(&proof) {
                return Err(HandshakeError::Refused(failure).into());
            }
            if let Some(level) = proof
                .get("resultData")
                .and_then(|rd| rd.get("level"))
                .and_then(Value::as_u64)
            {
                handshake.level = level;
            }
        }
        handshake.apply_to(&mut client.core.channel.lock().expect("channel lock"));
        *client.core.level.lock().expect("level lock") = handshake.level;

        Ok(VrackClient {
            core: client.core,
            client_id: handshake.client_id,
            mode: handshake.mode,
        })
    }

    /// Полный ответ сервера (включая `clientId`, как у эталона).
    pub async fn request(&self, command: &str, data: Value) -> Result<Value, ClientError> {
        let response = self.raw_request(command, data).await?;
        match response.get("result").and_then(Value::as_str) {
            Some("error") => Err(ClientError::Server(ServerFailure::from_result_data(
                response.get("resultData").unwrap_or(&Value::Null),
            ))),
            _ => Ok(response),
        }
    }

    /// То же, что `request`, но error-конверт отдаётся как обычный ответ:
    /// handshake должен различать «ключ не принят» и «команда не выполнена».
    async fn raw_request(&self, command: &str, data: Value) -> Result<Value, ClientError> {
        let outgoing = self
            .core
            .channel
            .lock()
            .expect("channel lock")
            .take_request(command, data)?;
        let (tx, rx) = oneshot::channel();
        self.core
            .pending
            .lock()
            .expect("pending lock")
            .insert(outgoing.pkg_index, tx);

        if self.core.closed.load(Ordering::Relaxed) {
            self.forget(outgoing.pkg_index);
            return Err(ClientError::Closed);
        }
        if self.core.writes.send(outgoing.wire).is_err() {
            self.forget(outgoing.pkg_index);
            return Err(ClientError::Closed);
        }

        let reply = tokio::time::timeout(self.core.timeout, rx).await;
        let reply = match reply {
            Ok(Ok(reply)) => reply,
            Ok(Err(_)) => {
                self.forget(outgoing.pkg_index);
                return Err(ClientError::Closed);
            }
            Err(_) => {
                self.forget(outgoing.pkg_index);
                return Err(ClientError::Timeout(outgoing.pkg_index));
            }
        };
        Ok(reply)
    }

    /// Только `resultData` ответа — как `command()` в эталоне.
    pub async fn command(&self, command: &str, data: Value) -> Result<Value, ClientError> {
        let response = self.request(command, data).await?;
        Ok(response.get("resultData").cloned().unwrap_or(Value::Null))
    }

    /// Поток широковещательных сообщений сервера (без `channelJoin` их нет).
    pub fn subscribe(&self) -> broadcast::Receiver<Value> {
        if let Some(tx) = self.core.broadcasts.lock().expect("broadcasts lock").as_ref() {
            return tx.subscribe();
        }
        let (tx, rx) = broadcast::channel(1);
        drop(tx);
        rx
    }

    pub fn client_id(&self) -> &Value {
        &self.client_id
    }

    pub fn mode(&self) -> AuthMode {
        self.mode
    }

    pub fn level(&self) -> u64 {
        *self.core.level.lock().expect("level lock")
    }

    pub fn is_connected(&self) -> bool {
        !self.core.closed.load(Ordering::Relaxed)
    }

    pub async fn close(&self) {
        self.core.fail("closed by client");
        if let Some(tx) = self.core.shutdown.lock().expect("shutdown lock").take() {
            let _ = tx.send(());
        }
    }

    fn forget(&self, pkg_index: u64) {
        self.core
            .pending
            .lock()
            .expect("pending lock")
            .remove(&pkg_index);
    }
}

impl ClientError {
    /// Код серверной ошибки, если она есть: UI по нему молча глотает отдельные
    /// случаи (`SERVICE_CAPTURE_PORT_TIMEOUT` и т.п.).
    pub fn server_code(&self) -> Option<&str> {
        match self {
            ClientError::Server(failure) => failure.code.as_deref(),
            ClientError::Handshake(HandshakeError::Refused(failure)) => failure.code.as_deref(),
            _ => None,
        }
    }
}

impl ClientCore {
    fn mark_closed(&self) {
        self.closed.store(true, Ordering::Relaxed);
    }

    /// Погасить все ожидание: соединение умерло или канал испорчен.
    fn fail(&self, reason: &str) {
        self.mark_closed();
        drop(self.broadcasts.lock().expect("broadcasts lock").take());
        let drained: Vec<oneshot::Sender<Value>> = self
            .pending
            .lock()
            .expect("pending lock")
            .drain()
            .map(|(_, tx)| tx)
            .collect();
        for tx in drained {
            let _ = tx.send(json!({ "result": "error", "resultData": { "message": reason } }));
        }
    }
}

async fn run_writer(
    core: Arc<ClientCore>,
    mut writes: SplitSink<WsStream, Message>,
    mut queue: mpsc::UnboundedReceiver<String>,
    mut shutdown: oneshot::Receiver<()>,
) {
    loop {
        tokio::select! {
            _ = &mut shutdown => break,
            next = queue.recv() => match next {
                Some(text) => {
                    if let Err(e) = writes.send(Message::Text(text.into())).await {
                        core.fail(&format!("запись в сокет не удалась: {e}"));
                        break;
                    }
                }
                None => break,
            },
        }
    }
    let _ = writes.close().await;
    core.fail("connection closed");
}

async fn run_reader(core: Arc<ClientCore>, mut reads: SplitStream<WsStream>) {
    while let Some(message) = reads.next().await {
        let text = match message {
            Ok(Message::Text(text)) => text,
            Ok(Message::Close(_)) => break,
            Ok(_) => continue,
            Err(e) => {
                core.fail(&format!("сокет ошибся: {e}"));
                break;
            }
        };
        let value = match core.channel.lock().expect("channel lock").take_incoming(text.as_str()) {
            Ok(value) => value,
            Err(e) => {
                // Метка не сошлась — seq рассинхронизирован, дальше доверять нельзя.
                core.fail(&e.to_string());
                return;
            }
        };
        let pending: HashSet<u64> = core
            .pending
            .lock()
            .expect("pending lock")
            .keys()
            .copied()
            .collect();
        match Channel::classify(&value, &pending) {
            Dispatch::Response { pkg_index, .. } => {
                let slot = core.pending.lock().expect("pending lock").remove(&pkg_index);
                if let Some(tx) = slot {
                    let _ = tx.send(value);
                }
            }
            Dispatch::Broadcast { .. } => {
                if let Some(tx) = core.broadcasts.lock().expect("broadcasts lock").as_ref() {
                    let _ = tx.send(value);
                }
            }
            Dispatch::Unmatched(_) => {}
        }
    }
    core.fail("connection closed");
}
