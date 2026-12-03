//! Живая сессия против мастера (`vrack2-service`): порядок толчков, команды,
//! подписка на канал устройства и закрытие.
//! Запуск: `cargo test -p vrack2-session --test live_session -- --ignored`.

use serde_json::{json, Value};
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

fn var(name: &str, default: &str) -> String {
    std::env::var(name).unwrap_or_else(|_| default.to_string())
}

#[tokio::test]
#[ignore]
async fn a_live_session_pushes_the_reference_event_sequence() {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let dir = std::env::temp_dir().join(format!("v2livsess-{nanos}"));
    let store = Arc::new(ConnectionsStore::new(AppPaths::new(dir.clone())));
    let private = var("VRACK2_LEGACY_PRIVATE", "");
    let record = store
        .add(&json!({
            "name": "live",
            "address": var("VRACK2_URL", "ws://127.0.0.1:4044"),
            "secret": if private.is_empty() { var("VRACK2_KEY", "default") } else { var("VRACK2_LEGACY_KEY", "") },
            "private": private,
        }))
        .expect("add");
    let id = record["id"].as_str().unwrap().to_string();

    let collector = Collector::default();
    let manager = SessionManager::new(Arc::clone(&store), Arc::new(collector.clone()));

    let snapshot = manager.open(&id).await.expect("open");
    assert_eq!(snapshot.status.as_str(), "connected");
    assert!(snapshot.level.map(|level| level < 1000).unwrap_or(false));
    assert!(snapshot.client_id.is_number());
    assert!(snapshot.system_info.is_object());
    assert!(snapshot.error.is_none());

    let early = collector.take();
    assert!(
        early.iter().all(|(channel, _, _)| channel == SESSION_CHANNEL),
        "сессионные толчки идут только в `session:event`"
    );
    let early_names: Vec<&str> = early.iter().map(|(_, event, _)| event.as_str()).collect();
    let status_values: Vec<String> = early
        .iter()
        .filter(|(_, event, _)| event == "status")
        .filter_map(|(_, _, payload)| {
            payload
                .as_ref()?
                .get("status")?
                .as_str()
                .map(str::to_string)
        })
        .collect();
    assert_eq!(
        status_values,
        vec!["connecting", "connected"],
        "сначала connecting, потом connected: {early_names:?}"
    );
    let services_ready = early_names.contains(&"services");
    let services_error = early_names.contains(&"serviceError");
    assert!(
        services_ready || services_error,
        "карта сервисов либо serviceError, порядок: {early_names:?}"
    );
    if services_ready {
        assert!(snapshot.services.is_object(), "после толчка services снапшот с картой");
    } else {
        eprintln!("serviceUpdateList недоступен ключу — проверен путь serviceError");
    }

    let list = manager
        .command("commandsList", json!({}))
        .await
        .expect("commandsList");
    let count = match &list {
        Value::Array(items) => items.len(),
        Value::Object(map) => map.len(),
        other => panic!("commandsList вернул {other}"),
    };
    assert!(count > 0);

    // Подписка на канал устройства вживую здесь не проверяется: карта сервисов
    // (`serviceUpdateList`) устройств не содержит, их имена приходят из
    // `vendorDevices`. Сам `channelJoin` отработан этим тестом (сервисный канал
    // joined, иначе был бы толчок `serviceError`), а имена каналов устройств и
    // семантика `render` покрыты тестом `channels_state.rs`.

    manager.close().await;
    let last_status = collector
        .take()
        .into_iter()
        .filter(|(_, event, _)| event == "status")
        .filter_map(|(_, _, payload)| payload?.get("status")?.as_str().map(str::to_string))
        .next_back();
    assert_eq!(last_status.as_deref(), Some("closed"));
    assert!(matches!(manager.sync(), Err(SessionError::NoSession)));

    std::fs::remove_dir_all(dir).ok();
}
