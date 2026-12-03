//! Запись подключения и её нормализация: набор полей фиксирован, лишние
//! ключи из файла/формы отбрасываются. Порт `normalize()` из `connections-store.js`.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Connection {
    pub id: String,
    pub name: String,
    pub address: String,
    pub secret: String,
    /// Приватный ключ/секрет: пробелы значимы, поэтому не обрезается.
    pub private: String,
    pub description: String,
}

impl Connection {
    /// Поля как в файле: только известные, с приведением типов и обрезкой пробелов
    /// (кроме `private`). Существующий `id` сохраняется, иначе генерируется новый.
    pub fn normalized(fields: &Map<String, Value>) -> Self {
        Connection {
            id: match text(fields.get("id")).is_empty() {
                true => Self::new_id(),
                false => text(fields.get("id")),
            },
            name: text(fields.get("name")).trim().to_string(),
            address: text(fields.get("address")).trim().to_string(),
            secret: text(fields.get("secret")).trim().to_string(),
            private: text(fields.get("private")),
            description: text(fields.get("description")).trim().to_string(),
        }
    }

    /// Запись из произвольного JSON (толерантно, как `list()` в эталоне).
    pub fn from_value(value: &Value) -> Option<Self> {
        value.as_object().map(Self::normalized)
    }

    pub fn to_value(&self) -> Value {
        serde_json::to_value(self).unwrap_or(Value::Null)
    }

    /// Идентификатор как в эталоне: 12 hex-символов.
    pub fn new_id() -> String {
        let mut bytes = [0u8; 6];
        match getrandom::fill(&mut bytes) {
            Ok(()) => bytes.iter().map(|b| format!("{b:02x}")).collect(),
            Err(_) => fallback_id(),
        }
    }
}

fn text(value: Option<&Value>) -> String {
    match value {
        None | Some(Value::Null) => String::new(),
        Some(Value::String(s)) => s.clone(),
        Some(Value::Bool(b)) => b.to_string(),
        Some(Value::Number(n)) => n.to_string(),
        Some(other) => other.to_string(),
    }
}

/// Если системный генератор случайных чисел недоступен — уникальный id всё
/// равно нужен: берём наносекунды и счётчик.
fn fallback_id() -> String {
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::time::{SystemTime, UNIX_EPOCH};
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0);
    let mixed = nanos ^ (COUNTER.fetch_add(1, Ordering::Relaxed) << 40);
    format!("{mixed:012x}")
}
