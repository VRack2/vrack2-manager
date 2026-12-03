//! Снапшот сессии — тот же набор и порядок полей, что отдаёт `snapshot()`
//! эталонного `vrack-session.js`: `id`, `status`, `level`, `clientId`,
//! `systemInfo`, `services`, `error` (пустые — как `null`, не пропускаются).

use crate::session_status::SessionStatus;
use serde::Serialize;
use serde_json::Value;

#[derive(Debug, Clone, Serialize)]
pub struct SessionSnapshot {
    pub id: String,
    pub status: SessionStatus,
    pub level: Option<u64>,
    #[serde(rename = "clientId")]
    pub client_id: Value,
    #[serde(rename = "systemInfo")]
    pub system_info: Value,
    pub services: Value,
    pub error: Option<String>,
}

impl SessionSnapshot {
    pub fn fresh(id: &str) -> Self {
        SessionSnapshot {
            id: id.to_string(),
            status: SessionStatus::Idle,
            level: None,
            client_id: Value::Null,
            system_info: Value::Null,
            services: Value::Null,
            error: None,
        }
    }
}
