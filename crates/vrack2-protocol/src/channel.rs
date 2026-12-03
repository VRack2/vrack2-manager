//! Состояние канала: счётчики seq/`_pkgIndex` и шифрование кадров.
//!
//! Машина синхронная и не знает про транспорт: вызывающий (сессия) сам пишет
//! `wire` в сокет и сам хранит очередь ответов по `pkg_index`.

use crate::error::CryptoError;
use crate::frame::{decrypt_frame, encrypt_frame, Direction, FrameAad};
use serde_json::{json, Value};
use std::collections::HashSet;
use thiserror::Error;

/// Ошибка разбора входящего сообщения.
#[derive(Debug, Error)]
pub enum ChannelError {
    /// Метка GCM не сошлась: канал испорчен (replay/подмена/расхождение seq).
    /// Счётчик `resSeq` уже продвинут, как в эталоне, — соединение надо сбросить.
    #[error(transparent)]
    Frame(#[from] CryptoError),
    /// Сервер прислал не JSON.
    #[error("vrack2: сервер прислал не JSON")]
    InvalidJson,
}

#[derive(Debug)]
pub struct Outgoing {
    /// Идентификатор запроса для сопоставления с ответом.
    pub pkg_index: u64,
    /// Использованный `reqSeq` (0 для open-канала без шифрования).
    pub seq: u64,
    /// Что отправить в сокет: кадр либо plain JSON.
    pub wire: String,
}

#[derive(Debug)]
pub enum Dispatch {
    /// Ответ на наш запрос; `result_data` при `result:"error"` — текст ошибки.
    Response {
        pkg_index: u64,
        result: Result<Value, Value>,
    },
    Broadcast {
        target: Value,
        response: Value,
    },
    Unmatched(Value),
}

/// Учёт состояния канала VRack2 v2: порядок кадров и счётчики.
#[derive(Debug)]
pub struct Channel {
    cipher: bool,
    ek: Option<[u8; 32]>,
    client_id: Value,
    session: Value,
    req_seq: u64,
    res_seq: u64,
    pkg_index: u64,
}

impl Default for Channel {
    fn default() -> Self {
        Self::new()
    }
}

impl Channel {
    /// Канал до авторизации: plain, счётчики как у эталона.
    pub fn new() -> Self {
        Channel {
            cipher: false,
            ek: None,
            client_id: Value::Null,
            session: Value::Null,
            req_seq: 1,
            res_seq: 1,
            pkg_index: 1000,
        }
    }

    pub fn is_cipher(&self) -> bool {
        self.cipher
    }

    pub fn seq_state(&self) -> (u64, u64) {
        (self.req_seq, self.res_seq)
    }

    /// Первый req-кадр: доказательство владения приватным ключом.
    ///
    /// Payload — сам `verify` (не JSON), AAD `v` — тоже `verify`, seq = 1.
    pub fn proof_frame(
        ek: &[u8; 32],
        verify: &Value,
        client_id: &Value,
    ) -> Result<String, CryptoError> {
        let payload = match verify {
            Value::String(s) => s.clone(),
            other => other.to_string(),
        };
        encrypt_frame(
            ek,
            &payload,
            Direction::Req,
            &FrameAad {
                client_id: client_id.clone(),
                seq: 1,
                session: verify.clone(),
            },
        )
    }

    /// Канал зашифрован после `apiPrivateAuth`: proof сжёг reqSeq 1.
    pub fn open_cipher(&mut self, ek: [u8; 32], client_id: Value, verify: Value) {
        self.cipher = true;
        self.ek = Some(ek);
        self.client_id = client_id;
        self.session = verify;
        self.req_seq = 2;
        self.res_seq = 1;
    }

    /// Открытый ключ: канал остаётся plain, но `clientId` уже назначен.
    pub fn open_plain(&mut self, client_id: Value) {
        self.cipher = false;
        self.ek = None;
        self.client_id = client_id;
        self.session = Value::Null;
        self.req_seq = 1;
        self.res_seq = 1;
    }

    /// Сброс после закрытия соединения (`pkgIndex` не откатывается).
    pub fn reset(&mut self) {
        self.cipher = false;
        self.ek = None;
        self.client_id = Value::Null;
        self.session = Value::Null;
        self.req_seq = 1;
        self.res_seq = 1;
    }

    /// Собрать запрос: `{command,_pkgIndex,data}` (plain) или его кадр.
    pub fn take_request(
        &mut self,
        command: &str,
        data: Value,
    ) -> Result<Outgoing, ChannelError> {
        let pkg_index = self.pkg_index;
        self.pkg_index += 1;
        let payload = json!({ "command": command, "_pkgIndex": pkg_index, "data": data });
        let payload = payload.to_string();
        match self.ek {
            None => Ok(Outgoing {
                pkg_index,
                seq: 0,
                wire: payload,
            }),
            Some(ek) => {
                let seq = self.req_seq;
                self.req_seq += 1;
                let wire = encrypt_frame(
                    &ek,
                    &payload,
                    Direction::Req,
                    &FrameAad {
                        client_id: self.client_id.clone(),
                        seq,
                        session: self.session.clone(),
                    },
                )
                .map_err(ChannelError::Frame)?;
                Ok(Outgoing { pkg_index, seq, wire })
            }
        }
    }

    /// Расшифровать и разобрать входящий кадр/строку.
    pub fn take_incoming(&mut self, text: &str) -> Result<Value, ChannelError> {
        let plain = match self.ek {
            None => text.to_string(),
            Some(ek) => {
                let seq = self.res_seq;
                self.res_seq += 1;
                decrypt_frame(
                    &ek,
                    text,
                    Direction::Res,
                    &FrameAad {
                        client_id: self.client_id.clone(),
                        seq,
                        session: self.session.clone(),
                    },
                )
                .map_err(ChannelError::Frame)?
            }
        };
        serde_json::from_str(&plain).map_err(|_| ChannelError::InvalidJson)
    }

    /// Куда идёт разобранное сообщение (по эталону: `_pkgIndex`, иначе `broadcast`).
    pub fn classify(value: &Value, pending: &HashSet<u64>) -> Dispatch {
        if let Some(idx) = value.get("_pkgIndex").and_then(Value::as_u64) {
            if pending.contains(&idx) {
                let result = if value.get("result").and_then(Value::as_str) == Some("error") {
                    Err(value.get("resultData").cloned().unwrap_or(Value::Null))
                } else {
                    Ok(value.clone())
                };
                return Dispatch::Response {
                    pkg_index: idx,
                    result,
                };
            }
        }
        if value.get("command").and_then(Value::as_str) == Some("broadcast") {
            return Dispatch::Broadcast {
                target: value.get("target").cloned().unwrap_or(Value::Null),
                response: value.clone(),
            };
        }
        Dispatch::Unmatched(value.clone())
    }
}
