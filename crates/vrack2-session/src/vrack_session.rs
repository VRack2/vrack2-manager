//! Одна активная сессия: статус-машина, карта сервисов, каналы устройств и
//! рассылка broadcast'ов. Порт `vrack-session.js` (имена событий и порядок
//! толчков такие же, чтобы renderer не менялся).

use crate::device_channels::{DeviceChannels, DeviceUpdate, RENDER_TARGET};
use crate::event_sink::{EventSink, SESSION_CHANNEL};
use crate::service_channel::{ServiceChannel, SERVICE_CHANNEL};
use crate::session_error::SessionError;
use crate::session_snapshot::SessionSnapshot;
use crate::session_status::SessionStatus;
use serde_json::{json, Value};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::sync::broadcast;
use vrack2_protocol::VrackClient;
use vrack2_store::Connection;

/// Таймаут ответа на команду сессии — как `remote.timeout = 10000` в эталоне.
pub const SESSION_TIMEOUT: Duration = Duration::from_secs(10);

#[derive(Default)]
struct SessionState {
    status: SessionStatus,
    level: Option<u64>,
    client_id: Value,
    system_info: Value,
    /// `None` — канала сервисов нет (до `start` или после `close`) → `null` в снапшоте.
    services: Option<ServiceChannel>,
    devices: DeviceChannels,
    error: Option<String>,
}

pub struct VrackSession {
    conn: Connection,
    sink: Arc<dyn EventSink>,
    state: Mutex<SessionState>,
    remote: Mutex<Option<Arc<VrackClient>>>,
}

impl VrackSession {
    pub fn new(conn: Connection, sink: Arc<dyn EventSink>) -> Self {
        VrackSession {
            conn,
            sink,
            state: Mutex::new(SessionState::default()),
            remote: Mutex::new(None),
        }
    }

    pub fn id(&self) -> &str {
        &self.conn.id
    }

    pub fn snapshot(&self) -> SessionSnapshot {
        let state = self.state.lock().expect("state lock");
        self.snapshot_of(&state)
    }

    /// Handshake: `connecting` → (`systemInfo`) → `connected` → карта сервисов.
    /// При неудаче уходят толчки `error` и `closed`, как при живой операции.
    pub async fn open(self: &Arc<Self>) -> Result<SessionSnapshot, SessionError> {
        self.set_status(SessionStatus::Connecting);
        let private = (!self.conn.private.trim().is_empty()).then_some(self.conn.private.as_str());

        let client = match VrackClient::connect_with(
            &self.conn.address,
            &self.conn.secret,
            private,
            SESSION_TIMEOUT,
        )
        .await
        {
            Ok(client) => Arc::new(client),
            Err(error) => return self.fail_open(SessionError::from(error)),
        };
        let info = match client.command("systemInfo", json!({})).await {
            Ok(info) => info,
            Err(error) => {
                let error = SessionError::from(error);
                let _ = client.close().await;
                return self.fail_open(error);
            }
        };

        {
            let mut state = self.state.lock().expect("state lock");
            state.level = Some(client.level());
            state.client_id = client.client_id().clone();
            state.system_info = info;
            state.error = None;
            state.status = SessionStatus::Connected;
            *self.remote.lock().expect("remote lock") = Some(Arc::clone(&client));
        }
        self.push_status();

        tokio::spawn(run_pump(
            Arc::clone(self),
            Arc::clone(&client),
            client.subscribe(),
        ));
        self.start_services(&client).await;

        Ok(self.snapshot())
    }

    /// Закрытие: состояние каналов сбрасывается, сокета нет, статус `closed`.
    /// `level` и `clientId` остаются — как в эталоне.
    pub async fn close(&self) {
        let client = self.remote.lock().expect("remote lock").take();
        {
            let mut state = self.state.lock().expect("state lock");
            state.services = None;
            state.devices.clear();
            state.system_info = Value::Null;
        }
        if let Some(client) = client {
            client.close().await;
        }
        self.set_status(SessionStatus::Closed);
    }

    pub async fn command(&self, command: &str, payload: Value) -> Result<Value, SessionError> {
        let client = self.client()?;
        let payload = if payload.is_null() { json!({}) } else { payload };
        Ok(client.command(command, payload).await?)
    }

    pub async fn subscribe(&self, service: &str, device: &str, target: &str) -> Result<(), SessionError> {
        let client = self.client()?;
        if self.state.lock().expect("state lock").devices.is_subscribed(service, device, target) {
            return Ok(());
        }
        client
            .command(
                "channelJoin",
                json!({ "channel": DeviceChannels::channel_name(service, device, target) }),
            )
            .await?;

        self.state
            .lock()
            .expect("state lock")
            .devices
            .note_subscribe(service, device, target);
        self.sink.push(SESSION_CHANNEL, "channelsChanged", None);

        if target == RENDER_TARGET {
            if let Ok(data) = client
                .command("serviceDeviceShares", json!({ "service": service, "device": device }))
                .await
            {
                if !data.is_null() {
                    self.state
                        .lock()
                        .expect("state lock")
                        .devices
                        .apply_shares(service, device, &data);
                    self.sink.push(
                        SESSION_CHANNEL,
                        "deviceShares",
                        Some(json!({ "service": service, "device": device, "data": data })),
                    );
                }
            }
        }
        Ok(())
    }

    pub async fn unsubscribe(&self, service: &str, device: &str, target: &str) -> Result<(), SessionError> {
        let client = self.client()?;
        self.state
            .lock()
            .expect("state lock")
            .devices
            .note_unsubscribe(service, device, target);
        self.sink.push(SESSION_CHANNEL, "channelsChanged", None);

        // Ошибку `channelLeave` эталон глотает: подписку мы уже сняли.
        let _ignored = client
            .command(
                "channelLeave",
                json!({ "channel": DeviceChannels::channel_name(service, device, target) }),
            )
            .await;
        if target == RENDER_TARGET {
            self.state
                .lock()
                .expect("state lock")
                .devices
                .drop_shares(service, device);
        }
        Ok(())
    }

    /// `{ targets, shares }` — как `deviceChannelsSnapshot`.
    pub fn device_snapshot(&self, service: &str, device: &str) -> Result<Value, SessionError> {
        let _ = self.client()?;
        let state = self.state.lock().expect("state lock");
        Ok(json!({
            "targets": state.devices.targets_for(service, device),
            "shares": state.devices.shares_for(service, device),
        }))
    }

    /// `{ channels, shares }` — как `channelsSnapshot`.
    pub fn channels_snapshot(&self) -> Result<Value, SessionError> {
        let _ = self.client()?;
        let state = self.state.lock().expect("state lock");
        Ok(json!({
            "channels": state.devices.list(),
            "shares": state.devices.shares(),
        }))
    }

    fn client(&self) -> Result<Arc<VrackClient>, SessionError> {
        self.remote
            .lock()
            .expect("remote lock")
            .clone()
            .ok_or(SessionError::NoSession)
    }

    /// Отказ при открытии: толчки `error` и `closed`, затем та же ошибка наружу.
    fn fail_open(&self, error: SessionError) -> Result<SessionSnapshot, SessionError> {
        let message = error.to_string();
        self.state.lock().expect("state lock").error = Some(message);
        self.set_status(SessionStatus::Error);
        self.set_status(SessionStatus::Closed);
        Err(error)
    }

    /// Снимок сервисов и подписка на `manager.service`; сбой не роняет сессию,
    /// он уходит толчком `serviceError`.
    async fn start_services(&self, client: &VrackClient) {
        match client.command("serviceUpdateList", json!({})).await {
            Ok(snapshot) => {
                let services = {
                    let mut state = self.state.lock().expect("state lock");
                    let channel = state
                        .services
                        .get_or_insert_with(ServiceChannel::new);
                    channel.apply_snapshot(&snapshot)
                };
                self.sink.push(SESSION_CHANNEL, "services", Some(services));
            }
            Err(error) => {
                self.sink
                    .push(SESSION_CHANNEL, "serviceError", Some(json!(error.to_string())));
                return;
            }
        }
        match client
            .command("channelJoin", json!({ "channel": SERVICE_CHANNEL }))
            .await
        {
            Ok(_) => {
                self.state
                    .lock()
                    .expect("state lock")
                    .services
                    .get_or_insert_with(ServiceChannel::new)
                    .mark_joined();
            }
            Err(error) => {
                self.sink
                    .push(SESSION_CHANNEL, "serviceError", Some(json!(error.to_string())));
            }
        }
    }

    fn route_broadcast(&self, message: &Value) {
        let target = message.get("target").and_then(Value::as_str).unwrap_or("");
        if target == SERVICE_CHANNEL {
            let pushed = {
                let mut state = self.state.lock().expect("state lock");
                match state.services.as_mut() {
                    Some(channel) => channel.apply_broadcast(message),
                    None => None,
                }
            };
            if let Some(data) = pushed {
                self.sink.push(SESSION_CHANNEL, "service", Some(data));
            }
            return;
        }
        let Some((service, device, target)) = DeviceChannels::parse_channel(target) else {
            return;
        };
        let update = {
            let mut state = self.state.lock().expect("state lock");
            state.devices.on_message(&service, &device, &target, message)
        };
        match update {
            DeviceUpdate::Shares { service, device, data } => {
                self.sink.push(
                    SESSION_CHANNEL,
                    "deviceShares",
                    Some(json!({ "service": service, "device": device, "data": data })),
                );
            }
            DeviceUpdate::Event {
                service,
                device,
                target,
                message,
                trace,
                timestamp,
            } => {
                self.sink.push(
                    SESSION_CHANNEL,
                    "deviceEvent",
                    Some(json!({
                        "service": service,
                        "device": device,
                        "target": target,
                        "message": message,
                        "trace": trace,
                        "timestamp": timestamp,
                    })),
                );
            }
        }
    }

    /// Смерть сокета: как `remote.on('close')` — статус `closed` без повторов.
    fn note_socket_closed(&self) {
        let changed = {
            let mut state = self.state.lock().expect("state lock");
            if state.status == SessionStatus::Closed {
                false
            } else {
                state.status = SessionStatus::Closed;
                true
            }
        };
        if changed {
            self.push_status();
        }
    }

    fn set_status(&self, status: SessionStatus) {
        {
            let mut state = self.state.lock().expect("state lock");
            state.status = status;
        }
        self.push_status();
    }

    fn push_status(&self) {
        let snapshot = self.snapshot();
        self.sink.push(
            SESSION_CHANNEL,
            "status",
            Some(serde_json::to_value(snapshot).expect("snapshot serializes")),
        );
    }

    fn snapshot_of(&self, state: &SessionState) -> SessionSnapshot {
        SessionSnapshot {
            id: self.conn.id.clone(),
            status: state.status,
            level: state.level,
            client_id: state.client_id.clone(),
            system_info: state.system_info.clone(),
            services: state
                .services
                .as_ref()
                .map(ServiceChannel::services_value)
                .unwrap_or(Value::Null),
            error: state.error.clone(),
        }
    }
}

async fn run_pump(
    session: Arc<VrackSession>,
    client: Arc<VrackClient>,
    mut messages: broadcast::Receiver<Value>,
) {
    loop {
        match messages.recv().await {
            Ok(message) => session.route_broadcast(&message),
            Err(broadcast::error::RecvError::Lagged(_)) => continue,
            Err(broadcast::error::RecvError::Closed) => break,
        }
    }
    session.note_socket_closed();
    client.close().await;
}
