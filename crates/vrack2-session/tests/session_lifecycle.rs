//! Жизненный цикл менеджера без живого сервера: отказ подключения, `Нет
//! активной сессии`, очистка текущей сессии.

use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use vrack2_session::event_sink::{EventSink, SESSION_CHANNEL};
use vrack2_session::{SessionError, SessionManager};
use vrack2_store::{AppPaths, ConnectionsStore};

type Frame = (String, String, Option<Value>);

#[derive(Clone, Default)]
struct Collector {
    events: Arc<Mutex<Vec<Frame>>>,
}

impl Collector {
    fn take(&self) -> Vec<Frame> {
        std::mem::take(&mut *self.events.lock().expect("events lock"))
    }

    fn statuses(&self) -> Vec<String> {
        self.take()
            .into_iter()
            .filter(|(_, event, _)| event == "status")
            .filter_map(|(_, _, payload)| payload?.get("status")?.as_str().map(str::to_string))
            .collect()
    }
}

impl EventSink for Collector {
    fn send(&self, channel: &str, payload: Value) {
        let event = payload
            .get("event")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        self.events
            .lock()
            .expect("events lock")
            .push((channel.to_string(), event, payload.get("payload").cloned()));
    }
}

fn temp_store(tag: &str) -> (PathBuf, Arc<ConnectionsStore>) {
    use std::sync::atomic::{AtomicU32, Ordering};
    static SEQ: AtomicU32 = AtomicU32::new(0);
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let dir = std::env::temp_dir().join(format!(
        "v2sess-{tag}-{nanos}-{}-{}",
        std::process::id(),
        SEQ.fetch_add(1, Ordering::Relaxed)
    ));
    let store = Arc::new(ConnectionsStore::new(AppPaths::new(dir.clone())));
    (dir, store)
}

#[tokio::test]
async fn an_unreachable_address_ends_in_closed_and_forgets_the_session() {
    let (dir, store) = temp_store("down");
    let collector = Collector::default();
    let manager = SessionManager::new(Arc::clone(&store), Arc::new(collector.clone()));

    let record = store
        .add(&json!({
            "name": "down",
            "address": "ws://127.0.0.1:1",
            "secret": "s",
            "private": ""
        }))
        .expect("add");
    let id = record["id"].as_str().unwrap().to_string();

    let error = manager.open(&id).await.expect_err("must fail");
    assert!(!error.to_string().is_empty());

    // Последовательность толчков как при живой операции: connecting → error → closed.
    assert_eq!(
        collector.statuses(),
        vec!["connecting", "error", "closed"],
        "сбой открытия должен показать и ошибку, и закрытие"
    );
    assert!(matches!(manager.sync(), Err(SessionError::NoSession)));
    assert_eq!(
        manager.sync().expect_err("no session").to_string(),
        "Нет активной сессии"
    );

    std::fs::remove_dir_all(dir).ok();
}

#[tokio::test]
async fn unknown_id_and_missing_session_report_the_reference_messages() {
    let (dir, store) = temp_store("empty");
    let collector = Collector::default();
    let manager = SessionManager::new(Arc::clone(&store), Arc::new(collector.clone()));

    let error = manager.open("nope").await.expect_err("unknown id");
    assert_eq!(error.to_string(), "Подключение не найдено: nope");
    assert!(collector.take().is_empty(), "отказ до handshake не двигает статус");

    assert_eq!(
        manager.command("commandsList", json!({})).await.expect_err("no session").to_string(),
        "Нет активной сессии"
    );
    assert_eq!(
        manager.channels_snapshot().expect_err("no session").to_string(),
        "Нет активной сессии"
    );
    assert_eq!(
        manager.device_snapshot("svc", "d1").expect_err("no session").to_string(),
        "Нет активной сессии"
    );
    assert_eq!(
        manager.subscribe("svc", "d1", "event").await.expect_err("no session").to_string(),
        "Нет активной сессии"
    );

    std::fs::remove_dir_all(dir).ok();
}

#[tokio::test]
async fn closing_without_a_session_is_harmless() {
    let (dir, store) = temp_store("close");
    let collector = Collector::default();
    let manager = SessionManager::new(Arc::clone(&store), Arc::new(collector.clone()));
    manager.close().await;
    let events = collector.take();
    assert!(events.iter().all(|(channel, _, _)| channel == SESSION_CHANNEL));
    assert!(events.is_empty());
    std::fs::remove_dir_all(dir).ok();
}

/// Фейковый мастер: plain-handshake, `systemInfo`, карта сервисов — и гасит
/// сокет сразу после `serviceUpdateList`, как обрыв на живой платформе.
async fn spawn_dying_master() -> u16 {
    use futures_util::stream::TryStreamExt;
    use futures_util::SinkExt;
    use tokio::net::TcpListener;
    use tokio_tungstenite::tungstenite::Message;
    use tokio_tungstenite::accept_async;

    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let port = listener.local_addr().expect("addr").port();
    tokio::spawn(async move {
        let Ok((stream, _)) = listener.accept().await else {
            return;
        };
        let Ok(mut ws) = accept_async(stream).await else {
            return;
        };
        while let Ok(Some(frame)) = ws.try_next().await {
            let text = match frame {
                Message::Text(text) => text,
                _ => continue,
            };
            let Ok(value) = serde_json::from_str::<Value>(text.as_ref()) else {
                continue;
            };
            let Some(index) = value.get("_pkgIndex").cloned() else {
                continue;
            };
            let reply = match value.get("command").and_then(Value::as_str).unwrap_or("") {
                "systemInfo" => json!({
                    "result": "success", "_pkgIndex": index, "clientId": 7,
                    "resultData": { "version": "test" }
                }),
                "serviceUpdateList" => {
                    let ack = json!({
                        "result": "success", "_pkgIndex": index,
                        "resultData": { "services": {} }
                    });
                    if ws.send(Message::Text(ack.to_string().into())).await.is_err() {
                        return;
                    }
                    let _ = ws.send(Message::Close(None)).await;
                    break;
                }
                _ => json!({ "result": "success", "_pkgIndex": index, "resultData": {} }),
            };
            if ws.send(Message::Text(reply.to_string().into())).await.is_err() {
                return;
            }
        }
    });
    port
}

#[tokio::test]
async fn an_abrupt_server_close_pushes_closed_status() {
    let (dir, store) = temp_store("death");
    let collector = Collector::default();
    let manager = SessionManager::new(Arc::clone(&store), Arc::new(collector.clone()));

    let port = spawn_dying_master().await;
    let record = store
        .add(&json!({
            "name": "dying",
            "address": format!("ws://127.0.0.1:{port}"),
            "secret": "s",
            "private": ""
        }))
        .expect("add");
    let id = record["id"].as_str().unwrap().to_string();

    manager.open(&id).await.expect("open");
    let mut seen = collector.statuses();
    assert_eq!(seen.first().expect("first push"), "connecting");
    assert!(seen.contains(&"connected".to_string()), "открытие должно дойти до connected");

    for _ in 0..50 {
        if seen.contains(&"closed".to_string()) {
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;
        seen.extend(collector.statuses());
    }
    assert!(
        seen.contains(&"closed".to_string()),
        "обрыв сокета обязан толкнуть closed, как remote.on('close'): {seen:?}"
    );

    std::fs::remove_dir_all(dir).ok();
}
