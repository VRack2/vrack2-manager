//! Отправка событий в UI: каналы `session:event` и `mcp:event`, конверт
//! `{ event, payload }` (ключ `payload` отсутствует, когда данных нет — так
//! делает эталон, и renderer на это не опирается, но копия точная).

use serde_json::{Map, Value};

pub const SESSION_CHANNEL: &str = "session:event";
pub const MCP_CHANNEL: &str = "mcp:event";

/// Куда уходят толчки из сессии/MCP. В Tauri это `app.emit`, в тестах —
/// коллектор, в browser-режиме — WebSocket-мост.
pub trait EventSink: Send + Sync {
    fn send(&self, channel: &str, payload: Value);

    /// Конверт `{event, payload}` в указанный канал.
    fn push(&self, channel: &str, event: &str, payload: Option<Value>) {
        let mut envelope = Map::new();
        envelope.insert("event".to_string(), Value::String(event.to_string()));
        if let Some(payload) = payload {
            envelope.insert("payload".to_string(), payload);
        }
        self.send(channel, Value::Object(envelope));
    }
}
