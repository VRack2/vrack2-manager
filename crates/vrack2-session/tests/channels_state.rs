//! Состояние каналов и форма снапшота/событий — то, что читает renderer.

use serde_json::{json, Map, Value};
use std::sync::{Arc, Mutex};
use vrack2_session::device_channels::{DeviceChannels, DeviceUpdate};
use vrack2_session::event_sink::{EventSink, SESSION_CHANNEL};
use vrack2_session::service_channel::ServiceChannel;
use vrack2_session::session_snapshot::SessionSnapshot;
use vrack2_session::session_status::SessionStatus;

#[derive(Clone, Default)]
struct Collector {
    frames: Arc<Mutex<Vec<(String, Value)>>>,
}

impl EventSink for Collector {
    fn send(&self, channel: &str, payload: Value) {
        self.frames
            .lock()
            .expect("frames lock")
            .push((channel.to_string(), payload));
    }
}

#[test]
fn channel_names_round_trip_and_reject_garbage() {
    assert_eq!(
        DeviceChannels::channel_name("svc", "dev-1", "terminal"),
        "services.svc.devices.dev-1.terminal"
    );
    assert_eq!(
        DeviceChannels::parse_channel("services.svc.devices.dev-1.render"),
        Some(("svc".into(), "dev-1".into(), "render".into()))
    );
    for bad in [
        "manager.service",
        "services.svc.devices.dev-1",
        "services..devices.d.t",
        "services.svc.devices..t",
        "services.svc.devices.d.",
        "other.svc.devices.d.t",
    ] {
        assert_eq!(DeviceChannels::parse_channel(bad), None, "не должно парситься: {bad}");
    }
}

#[test]
fn subscriptions_are_idempotent_and_listed_sorted() {
    let mut channels = DeviceChannels::new();
    assert!(channels.note_subscribe("svc", "d1", "terminal"));
    assert!(!channels.note_subscribe("svc", "d1", "terminal"), "повтор не даёт повторного join");
    assert!(channels.note_subscribe("svc", "d1", "render"));
    assert!(channels.note_subscribe("svc", "d2", "notify"));

    assert_eq!(channels.targets_for("svc", "d1"), vec!["render", "terminal"]);
    let list = channels.list();
    assert_eq!(list.len(), 3);
    assert_eq!(list[0], json!({ "service": "svc", "device": "d1", "target": "render" }));
    assert_eq!(list[2]["device"], "d2");

    assert!(channels.note_unsubscribe("svc", "d1", "render"));
    assert!(!channels.note_unsubscribe("svc", "d1", "render"));
    assert_eq!(channels.targets_for("svc", "d1"), vec!["terminal"]);

    channels.clear();
    assert!(channels.list().is_empty());
    assert_eq!(channels.shares(), json!({}));
}

#[test]
fn render_broadcasts_are_shares_and_others_are_events() {
    let mut channels = DeviceChannels::new();
    channels.note_subscribe("svc", "d1", "render");
    channels.note_subscribe("svc", "d1", "event");

    match channels.on_message("svc", "d1", "render", &json!({ "command": "broadcast", "data": { "state": "run" } })) {
        DeviceUpdate::Shares { service, device, data } => {
            assert_eq!((service.as_str(), device.as_str()), ("svc", "d1"));
            assert_eq!(data["state"], "run");
        }
        DeviceUpdate::Event { .. } => panic!("render должен давать shares"),
    }
    assert_eq!(channels.shares_for("svc", "d1"), json!({ "state": "run" }));
    assert_eq!(channels.shares(), json!({ "svc": { "d1": { "state": "run" } } }));

    match channels.on_message("svc", "d1", "event", &json!({ "command": "broadcast", "data": { "message": "готов", "trace": "T1" } })) {
        DeviceUpdate::Event { message, trace, timestamp, target, .. } => {
            assert_eq!(message, "готов");
            assert_eq!(trace, "T1");
            assert_eq!(target, "event");
            assert!(timestamp > 0);
        }
        DeviceUpdate::Shares { .. } => panic!("event-канал должен давать событие"),
    }

    // Каналы событий присылают {message, trace}; пустой payload допустим.
    match channels.on_message("svc", "d1", "alert", &json!({ "command": "broadcast" })) {
        DeviceUpdate::Event { message, trace, .. } => {
            assert_eq!(message, "");
            assert_eq!(trace, Value::Null);
        }
        DeviceUpdate::Shares { .. } => panic!("ожидалось событие"),
    }

    channels.note_subscribe("svc", "d1", "render");
    channels.note_unsubscribe("svc", "d1", "render");
    channels.drop_shares("svc", "d1");
    assert_eq!(channels.shares_for("svc", "d1"), Value::Null);
}

#[test]
fn service_channel_replaces_on_snapshot_and_merges_on_broadcast() {
    let mut services = ServiceChannel::new();
    let snapshot = services.apply_snapshot(&json!({ "auth": { "id": "auth", "status": "run" } }));
    assert_eq!(snapshot["auth"]["status"], "run");
    assert!(!services.is_joined());
    services.mark_joined();
    assert!(services.is_joined());

    let pushed = services
        .apply_broadcast(&json!({ "command": "broadcast", "target": "manager.service", "data": { "id": "auth", "status": "stop" } }))
        .expect("broadcast with id");
    assert_eq!(pushed["status"], "stop", "пуш — это сам data, как в эталоне");
    assert_eq!(services.services_value()["auth"]["status"], "stop");

    assert!(services.apply_broadcast(&json!({ "data": { "status": "x" } })).is_none());
    services.apply_snapshot(&json!({ "other": { "id": "other" } }));
    assert_eq!(services.services_value()["other"]["id"], "other");
    services.clear();
    assert_eq!(services.services_value(), Value::Object(Map::new()));
    assert!(!services.is_joined());
}

#[test]
fn snapshot_has_the_exact_field_set_from_the_reference() {
    let value = serde_json::to_value(SessionSnapshot::fresh("caff46eb")).expect("serialize");
    let mut keys: Vec<&str> = value
        .as_object()
        .expect("object")
        .keys()
        .map(String::as_str)
        .collect();
    keys.sort_unstable();
    // Порядок ключей не важен (renderer читает по именам), важен набор.
    assert_eq!(
        keys,
        vec![
            "clientId",
            "error",
            "id",
            "level",
            "services",
            "status",
            "systemInfo"
        ]
    );
    assert_eq!(value["status"], "idle");
    assert_eq!(value["level"], Value::Null, "пустые поля — null, не отсутствие ключа");
    assert_eq!(value["clientId"], Value::Null);

    let closed = serde_json::from_value::<SessionStatus>(json!("closed")).expect("closed");
    assert!(SessionStatus::Error.is_down() && SessionStatus::Closed.is_down() && !SessionStatus::Connected.is_down());
    assert_eq!(closed.as_str(), "closed");
}

#[test]
fn event_envelope_carries_payload_only_when_present() {
    let sink = Collector::default();
    sink.push(SESSION_CHANNEL, "channelsChanged", None);
    sink.push(SESSION_CHANNEL, "status", Some(json!({ "id": "x", "status": "connected" })));

    let frames = sink.frames.lock().expect("frames lock");
    assert_eq!(frames.len(), 2);
    assert_eq!(frames[0].0, SESSION_CHANNEL);
    assert_eq!(frames[0].1, json!({ "event": "channelsChanged" }));
    assert_eq!(frames[1].1["event"], "status");
    assert_eq!(frames[1].1["payload"]["status"], "connected");
}
