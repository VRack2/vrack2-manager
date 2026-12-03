//! Ошибки сервера v2: как их формулирует эталонный `errorify`.

use serde_json::Value;
use std::fmt;

/// Ошибка, пришедшая от сервера v2.
///
/// Повторяет `errorify` из эталона: сообщение берётся из первого непустого поля
/// `message` → `errorId` → `error` → `code`, иначе `"VRack2 error"`; отдельно
/// живёт `code` (`vShort` → `errorId`) — по нему UI молча глотает отдельные
/// ошибки (например `SERVICE_CAPTURE_PORT_TIMEOUT` в опросе порта).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ServerFailure {
    pub message: String,
    pub code: Option<String>,
}

impl ServerFailure {
    pub fn from_result_data(data: &Value) -> Self {
        let field = |key: &str| {
            data.get(key)
                .and_then(Value::as_str)
                .filter(|value| !value.is_empty())
                .map(str::to_string)
        };
        ServerFailure {
            message: field("message")
                .or_else(|| field("errorId"))
                .or_else(|| field("error"))
                .or_else(|| field("code"))
                .unwrap_or_else(|| "VRack2 error".to_string()),
            code: field("vShort").or_else(|| field("errorId")),
        }
    }
}

impl fmt::Display for ServerFailure {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.message)
    }
}

impl std::error::Error for ServerFailure {}

impl From<&Value> for ServerFailure {
    fn from(data: &Value) -> Self {
        Self::from_result_data(data)
    }
}
