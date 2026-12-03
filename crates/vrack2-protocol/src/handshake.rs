//! Результат `apiKeyAuth`: режим канала, выведенный ключ и доказательство.
//!
//! Ветка выбирается по ответу сервера ровно как в эталоне: без `verify` канал
//! open (plain), с `verify` — `serverPub` даёт ecdh, иначе legacy-секрет.

use crate::channel::Channel;
use crate::error::CryptoError;
use crate::keys::{ecdh_channel_key, legacy_channel_key};
use crate::server_failure::ServerFailure;
use serde_json::Value;
use thiserror::Error;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AuthMode {
    Plain,
    Ecdh,
    Legacy,
}

/// Состояние канала после авторизации, готовое переложить его в `Channel`.
#[derive(Debug)]
pub struct Handshake {
    pub mode: AuthMode,
    /// AAD `c` — id, который назначил сервер.
    pub client_id: Value,
    /// AAD `v` и payload proof-кадра; `Null` для open-канала.
    pub session: Value,
    pub ek: Option<[u8; 32]>,
    /// Уровень доступа ключа; 1000 означает «команд нет» (как в эталоне).
    pub level: u64,
    /// Полный `resultData` ответа — его показывает UI (verify, serverPub, …).
    pub result_data: Value,
}

#[derive(Debug, Error)]
pub enum HandshakeError {
    #[error("vrack2: сервер отклонил ключ: {0}")]
    Refused(ServerFailure),

    #[error("vrack2: ключ требует шифрования (verify), но приватный ключ не задан")]
    PrivateKeyRequired,

    #[error("vrack2: ответ apiKeyAuth не распознан: {0}")]
    Malformed(String),

    #[error(transparent)]
    Crypto(#[from] CryptoError),
}

impl Handshake {
    /// Разобрать ответ `apiKeyAuth` и вывести ключ канала.
    ///
    /// `private_key` — приватный PEM (ecdh) либо общая фраза legacy-ключа.
    pub fn from_auth_response(
        response: &Value,
        private_key: Option<&str>,
    ) -> Result<Self, HandshakeError> {
        if let Some(message) = refusal(response) {
            return Err(HandshakeError::Refused(message));
        }
        let data = response
            .get("resultData")
            .cloned()
            .unwrap_or(Value::Object(Default::default()));
        if !data.is_object() {
            return Err(HandshakeError::Malformed(format!(
                "resultData — не объект, а {}",
                short_type(&data)
            )));
        }
        let client_id = response.get("clientId").cloned().unwrap_or(Value::Null);
        let level = data.get("level").and_then(Value::as_u64).unwrap_or(1000);

        let verify = data.get("verify").cloned().unwrap_or(Value::Null);
        if verify.is_null() {
            return Ok(Handshake {
                mode: AuthMode::Plain,
                client_id,
                session: Value::Null,
                ek: None,
                level,
                result_data: data,
            });
        }

        let private = private_key.filter(|k| !k.trim().is_empty());
        let Some(private) = private else {
            return Err(HandshakeError::PrivateKeyRequired);
        };
        let server_pub = data.get("serverPub").cloned().unwrap_or(Value::Null);
        let (mode, ek) = if let Some(pem) = server_pub.as_str() {
            let ek = ecdh_channel_key(private, pem)?;
            (AuthMode::Ecdh, ek)
        } else {
            (AuthMode::Legacy, legacy_channel_key(private)?)
        };
        Ok(Handshake {
            mode,
            client_id,
            session: verify,
            ek: Some(ek),
            level,
            result_data: data,
        })
    }

    pub fn is_cipher(&self) -> bool {
        self.ek.is_some()
    }

    /// Первый req-кадр: `verify`, зашифрованный под seq 1.
    pub fn proof_frame(&self) -> Result<String, HandshakeError> {
        let ek = self.ek.ok_or(HandshakeError::PrivateKeyRequired)?;
        Ok(Channel::proof_frame(&ek, &self.session, &self.client_id)?)
    }

    /// Переложить результат в канал: шифрование либо plain.
    pub fn apply_to(&self, channel: &mut Channel) {
        match self.ek {
            Some(ek) => channel.open_cipher(ek, self.client_id.clone(), self.session.clone()),
            None => channel.open_plain(self.client_id.clone()),
        }
    }
}

/// Отказ сервера в конверте ответа: `Some(ошибка)`, если `result:"error"`.
pub fn refusal(response: &Value) -> Option<ServerFailure> {
    (response.get("result").and_then(Value::as_str) == Some("error"))
        .then(|| ServerFailure::from_result_data(response.get("resultData").unwrap_or(&Value::Null)))
}

fn short_type(value: &Value) -> &'static str {
    match value {
        Value::Null => "null",
        Value::Bool(_) => "bool",
        Value::Number(_) => "number",
        Value::String(_) => "string",
        Value::Array(_) => "array",
        Value::Object(_) => "object",
    }
}
