//! Канал сервисов `manager.service`: полный снимок из `serviceUpdateList` плюс
//! точечные слияния из broadcast'ов. Порт `service-channel.js`.

use serde_json::{Map, Value};

pub const SERVICE_CHANNEL: &str = "manager.service";

pub struct ServiceChannel {
    services: Map<String, Value>,
    joined: bool,
}

impl Default for ServiceChannel {
    fn default() -> Self {
        Self::new()
    }
}

impl ServiceChannel {
    pub fn new() -> Self {
        ServiceChannel {
            services: Map::new(),
            joined: false,
        }
    }

    /// Снимок сервисов целиком (его отдаёт снапшот сессии и толчок `services`).
    pub fn services_value(&self) -> Value {
        Value::Object(self.services.clone())
    }

    pub fn is_joined(&self) -> bool {
        self.joined
    }

    pub fn mark_joined(&mut self) {
        self.joined = true;
    }

    /// Результат `serviceUpdateList`: карта заменяется целиком; возвращается копия
    /// для толчка `services`.
    pub fn apply_snapshot(&mut self, snapshot: &Value) -> Value {
        self.services = snapshot.as_object().cloned().unwrap_or_default();
        self.services_value()
    }

    /// Broadcast `manager.service`: слияние записи по `data.id`; возвращается
    /// сам `data` для толчка `service` (как в эталоне — без обёрток).
    pub fn apply_broadcast(&mut self, message: &Value) -> Option<Value> {
        let data = message.get("data")?;
        let id = record_id(data)?;
        let mut merged = self
            .services
            .get(&id)
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default();
        if let Value::Object(fields) = data {
            for (key, value) in fields {
                merged.insert(key.clone(), value.clone());
            }
        }
        self.services.insert(id, Value::Object(merged));
        Some(data.clone())
    }

    pub fn clear(&mut self) {
        self.services.clear();
        self.joined = false;
    }
}

fn record_id(data: &Value) -> Option<String> {
    match data.get("id") {
        Some(Value::String(id)) if !id.is_empty() => Some(id.clone()),
        Some(Value::Number(id)) => Some(id.to_string()),
        _ => None,
    }
}
