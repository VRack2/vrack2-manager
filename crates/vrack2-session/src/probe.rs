//! Проба подключения (`connections:test`): тот же handshake, что при открытии
//! сессии, но без её состояния и с общим таймаутом 20 с. Порт `vrack-bridge.js`.

use crate::session_error::SessionError;
use crate::vrack_session::SESSION_TIMEOUT;
use serde_json::{json, Value};
use std::time::Duration;
use tokio::time::timeout;
use vrack2_protocol::VrackClient;
use vrack2_store::Connection;

pub const PROBE_TIMEOUT: Duration = Duration::from_secs(20);

pub struct ProbeResult {
    pub level: u64,
    pub client_id: Value,
    pub info: Value,
}

impl ProbeResult {
    /// Конверт ответа: `{ ok:true, level, clientId, info }` — без `data`,
    /// как возвращает `vrack-bridge.js`.
    pub fn to_envelope(&self) -> Value {
        json!({
            "ok": true,
            "level": self.level,
            "clientId": self.client_id,
            "info": self.info,
        })
    }
}

pub async fn probe(conn: &Connection) -> Result<ProbeResult, SessionError> {
    if conn.address.trim().is_empty() {
        return Err(SessionError::NoAddress);
    }
    let private = (!conn.private.trim().is_empty()).then_some(conn.private.as_str());

    let handshaked = timeout(PROBE_TIMEOUT, async {
        let client =
            VrackClient::connect_with(&conn.address, &conn.secret, private, SESSION_TIMEOUT).await?;
        let info = client.command("systemInfo", json!({})).await?;
        let result = ProbeResult {
            level: client.level(),
            client_id: client.client_id().clone(),
            info,
        };
        client.close().await;
        Ok::<ProbeResult, SessionError>(result)
    })
    .await
    .map_err(|_| SessionError::ProbeTimeout(PROBE_TIMEOUT.as_millis() as u64))?;

    handshaked
}
