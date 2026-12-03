// Конверт ответа: `{ ok:true, data }` | `{ ok:true }` | `{ ok:false, error, code? }`.
// Тот же формат, что у сайдкера (`session/result.js`), поэтому виджеты не меняются:
// `data` отсутствует при `None`, `code` — только если сервер его прислал.
use serde_json::{Map, Value};

pub struct Envelope;

impl Envelope {
    pub fn ok(data: Value) -> Value {
        let mut envelope = Map::new();
        envelope.insert("ok".to_string(), Value::Bool(true));
        if !data.is_null() {
            envelope.insert("data".to_string(), data);
        }
        Value::Object(envelope)
    }

    /// `{ ok: true }` — методы без полезного ответа (`session:close`, подписки).
    pub fn ok_empty() -> Value {
        Self::ok(Value::Null)
    }

    pub fn fail(message: impl Into<String>, code: Option<&str>) -> Value {
        let mut envelope = Map::new();
        envelope.insert("ok".to_string(), Value::Bool(false));
        envelope.insert("error".to_string(), Value::String(message.into()));
        if let Some(code) = code {
            envelope.insert("code".to_string(), Value::String(code.to_string()));
        }
        Value::Object(envelope)
    }

    /// Конверт из результата хранилища: кода у него нет.
    pub fn from_store<T: serde::Serialize>(
        result: Result<T, vrack2_store::StoreError>,
    ) -> Value {
        match result {
            Ok(data) => Self::ok(serde_json::to_value(data).unwrap_or(Value::Null)),
            Err(error) => Self::fail(error.to_string(), None),
        }
    }

    /// Конверт из результата сессионного слоя: текст ошибки и её код.
    pub fn from_result<T: serde::Serialize>(result: Result<T, vrack2_session::SessionError>) -> Value {
        match result {
            Ok(data) => Self::ok(serde_json::to_value(data).unwrap_or(Value::Null)),
            Err(error) => Self::fail(error.to_string(), error.code()),
        }
    }
}
