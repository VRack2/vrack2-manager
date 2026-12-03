//! Кадры AES-256-GCM: base64url(nonce || ct || tag) с AAD из контекста сессии.

use crate::error::CryptoError;
use aes_gcm::aead::{Aead, Generate, KeyInit, Payload};
/// `aes_gcm::Nonce` параметризуется размером nonce, а не алгоритмом, поэтому
/// алиас берётся из `aead` — там он привязан к алгоритму.
use aes_gcm::aead::Nonce as AlgorithmNonce;
use aes_gcm::Aes256Gcm;
use base64ct::{Base64UrlUnpadded, Encoding};
use serde_json::Value;

/// Направление кадра — поле `d` в AAD: запрос клиента или ответ сервера.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Direction {
    Req,
    Res,
}

impl Direction {
    fn tag(self) -> &'static str {
        match self {
            Direction::Req => "req",
            Direction::Res => "res",
        }
    }
}

/// AAD кадра — контекст, который сервер подмешивает в GCM.
///
/// `client_id` и `session` приходят из handshake (`clientId` и `verify`) и
/// хранятся как `Value`: AAD считается по `JSON.stringify` с исходными типами,
/// так что число не должно превратиться в строку.
#[derive(Debug, Clone)]
pub struct FrameAad {
    pub client_id: Value,
    pub seq: u64,
    pub session: Value,
}

impl FrameAad {
    /// JSON AAD в том же порядке ключей, что у эталона: `c`, `s`, `d`, `v`.
    fn json(&self, direction: Direction) -> String {
        format!(
            "{{\"c\":{},\"s\":{},\"d\":\"{}\",\"v\":{}}}",
            self.client_id,
            self.seq,
            direction.tag(),
            self.session
        )
    }
}

/// Шифрование: 12 случайных байт nonce, затем ct||tag, всё base64url без padding.
pub fn encrypt_frame(
    key: &[u8; 32],
    plaintext: &str,
    direction: Direction,
    aad: &FrameAad,
) -> Result<String, CryptoError> {
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|e| CryptoError::Key(e.to_string()))?;
    let nonce: AlgorithmNonce<Aes256Gcm> = AlgorithmNonce::<Aes256Gcm>::generate();
    let aad_json = aad.json(direction);
    let sealed = cipher
        .encrypt(
            &nonce,
            Payload {
                msg: plaintext.as_bytes(),
                aad: aad_json.as_bytes(),
            },
        )
        .map_err(|_| CryptoError::Decrypt)?;
    let mut frame = Vec::with_capacity(nonce.len() + sealed.len());
    frame.extend_from_slice(&nonce);
    frame.extend_from_slice(&sealed);
    Ok(Base64UrlUnpadded::encode_string(&frame))
}

/// Расшифрование. Неверная метка — сломанный канал (replay/подмена/расхождение
/// seq), а не «испорченные данные»: её нельзя превращать в обычный ответ.
pub fn decrypt_frame(
    key: &[u8; 32],
    frame: &str,
    direction: Direction,
    aad: &FrameAad,
) -> Result<String, CryptoError> {
    let raw = Base64UrlUnpadded::decode_vec(frame.trim_end_matches('='))
        .map_err(|e| CryptoError::FrameEncoding(e.to_string()))?;
    if raw.len() < 28 {
        return Err(CryptoError::FrameTooShort);
    }
    let (nonce, sealed) = raw.split_at(12);
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|e| CryptoError::Key(e.to_string()))?;
    let aad_json = aad.json(direction);
    let plain = cipher
        .decrypt(
            &AlgorithmNonce::<Aes256Gcm>::try_from(nonce).map_err(|_| CryptoError::FrameTooShort)?,
            Payload {
                msg: sealed,
                aad: aad_json.as_bytes(),
            },
        )
        .map_err(|_| CryptoError::Decrypt)?;
    String::from_utf8(plain).map_err(|_| CryptoError::PayloadUtf8)
}
