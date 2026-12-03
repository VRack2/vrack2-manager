//! Каналы устройств: имена `services.<service>.devices.<device>.<target>`,
//! множество подписок, последние shares по `render` и разбор broadcast'ов.
//! Порт `device-channels.js`.

use serde_json::{Map, Value};
use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};

pub const RENDER_TARGET: &str = "render";

/// Что делать с обработанным broadcast'ом канала устройства.
pub enum DeviceUpdate {
    /// `render`: payload — сами shares.
    Shares { service: String, device: String, data: Value },
    /// Остальные цели: событие с сообщением/трейсом.
    Event {
        service: String,
        device: String,
        target: String,
        message: String,
        trace: Value,
        timestamp: u64,
    },
}

struct Subscription {
    service: String,
    device: String,
    target: String,
}

#[derive(Default)]
pub struct DeviceChannels {
    subscriptions: HashMap<String, Subscription>,
    shares: Map<String, Value>,
}

impl DeviceChannels {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn channel_name(service: &str, device: &str, target: &str) -> String {
        format!("services.{service}.devices.{device}.{target}")
    }

    pub fn key(service: &str, device: &str, target: &str) -> String {
        format!("{service}|{device}|{target}")
    }

    /// Разбор имени канала: `services.s.devices.d.t` → (`s`, `d`, `t`).
    pub fn parse_channel(channel: &str) -> Option<(String, String, String)> {
        let rest = channel.strip_prefix("services.")?;
        let (service, rest) = rest.split_once(".devices.")?;
        if service.is_empty() {
            return None;
        }
        let (device, target) = rest.split_once('.')?;
        if device.is_empty() || target.is_empty() {
            return None;
        }
        Some((service.to_string(), device.to_string(), target.to_string()))
    }

    pub fn is_subscribed(&self, service: &str, device: &str, target: &str) -> bool {
        self.subscriptions.contains_key(&Self::key(service, device, target))
    }

    /// `false`, если подписка уже есть — повторный `channelJoin` не нужен.
    pub fn note_subscribe(&mut self, service: &str, device: &str, target: &str) -> bool {
        let key = Self::key(service, device, target);
        self.subscriptions.insert(
            key,
            Subscription {
                service: service.to_string(),
                device: device.to_string(),
                target: target.to_string(),
            },
        )
        .is_none()
    }

    /// `true`, если подписка была и её сняли.
    pub fn note_unsubscribe(&mut self, service: &str, device: &str, target: &str) -> bool {
        self.subscriptions
            .remove(&Self::key(service, device, target))
            .is_some()
    }

    pub fn apply_shares(&mut self, service: &str, device: &str, data: &Value) {
        let by_device = self
            .shares
            .entry(service.to_string())
            .or_insert_with(|| Value::Object(Map::new()));
        let device_map = by_device.as_object_mut().expect("shares map");
        device_map.insert(device.to_string(), data.clone());
    }

    pub fn drop_shares(&mut self, service: &str, device: &str) {
        if let Some(by_device) = self.shares.get_mut(service).and_then(Value::as_object_mut) {
            by_device.remove(device);
        }
    }

    /// Обработка broadcast'а: `render` — payload это shares, остальное — событие.
    pub fn on_message(&mut self, service: &str, device: &str, target: &str, message: &Value) -> DeviceUpdate {
        let data = message
            .get("data")
            .cloned()
            .unwrap_or_else(|| Value::Object(Map::new()));
        if target == RENDER_TARGET {
            self.apply_shares(service, device, &data);
            return DeviceUpdate::Shares {
                service: service.to_string(),
                device: device.to_string(),
                data,
            };
        }
        DeviceUpdate::Event {
            service: service.to_string(),
            device: device.to_string(),
            target: target.to_string(),
            message: text_of(data.get("message")),
            trace: data.get("trace").cloned().unwrap_or(Value::Null),
            timestamp: now_ms(),
        }
    }

    pub fn targets_for(&self, service: &str, device: &str) -> Vec<String> {
        let mut targets: Vec<String> = self
            .subscriptions
            .values()
            .filter(|s| s.service == service && s.device == device)
            .map(|s| s.target.clone())
            .collect();
        targets.sort();
        targets
    }

    /// Список подписок — как `list()` в эталоне: `[{service, device, target}]`.
    pub fn list(&self) -> Vec<Value> {
        let mut items: Vec<Value> = self
            .subscriptions
            .values()
            .map(|s| {
                serde_json::json!({
                    "service": s.service,
                    "device": s.device,
                    "target": s.target
                })
            })
            .collect();
        items.sort_by_key(|item| {
            (
                item["service"].as_str().unwrap_or("").to_string(),
                item["device"].as_str().unwrap_or("").to_string(),
                item["target"].as_str().unwrap_or("").to_string(),
            )
        });
        items
    }

    pub fn shares_for(&self, service: &str, device: &str) -> Value {
        self.shares
            .get(service)
            .and_then(|by_device| by_device.get(device))
            .cloned()
            .unwrap_or(Value::Null)
    }

    pub fn shares(&self) -> Value {
        Value::Object(self.shares.clone())
    }

    pub fn clear(&mut self) {
        self.subscriptions.clear();
        self.shares.clear();
    }
}

fn text_of(value: Option<&Value>) -> String {
    match value {
        None | Some(Value::Null) => String::new(),
        Some(Value::String(text)) => text.clone(),
        Some(other) => other.to_string(),
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|since| since.as_millis() as u64)
        .unwrap_or(0)
}
