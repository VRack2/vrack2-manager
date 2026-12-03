//! Импорт ключей VRack2 v2 (PEM → сырые байты) и выведение ключа канала.
//!
//! Сервер выдаёт ключи как PEM: приватный — PKCS#8, публичный — SPKI. Эталон
//! (`vrack2-remote/lib/crypt.js`) не разбирает DER целиком, а ищет в нём
//! маркеры поля скаляра/точки — тут тот же приём, чтобы не тянуть DER-парсер.

use crate::error::CryptoError;
use base64ct::{Base64, Encoding};
use hkdf::Hkdf;
use sha2::Sha256;

const INFO: &[u8] = b"vrack2/v2/ek";
const LEGACY_SALT: &[u8] = b"vrack2/v2";

/// P-256 ECDH + HKDF-SHA256(salt="", info="vrack2/v2/ek") → 32-байтовый ключ канала.
pub fn ecdh_channel_key(
    private_pem: &str,
    server_public_pem: &str,
) -> Result<[u8; 32], CryptoError> {
    let scalar = private_scalar(private_pem)?;
    let point = public_point(server_public_pem)?;
    let secret = p256::SecretKey::from_slice(&scalar).map_err(|e| CryptoError::Key(e.to_string()))?;
    let public =
        p256::PublicKey::from_sec1_bytes(&point).map_err(|e| CryptoError::Key(e.to_string()))?;
    let shared = p256::ecdh::diffie_hellman(secret.to_nonzero_scalar(), public.as_affine());
    // соли нет: ровно как в эталоне, где salt — пустая строка байт
    hkdf(shared.raw_secret_bytes().as_slice(), Some(&[]))
}

/// Legacy-ключ: HKDF-SHA256(salt="vrack2/v2", info="vrack2/v2/ek") из общей фразы.
pub fn legacy_channel_key(secret: &str) -> Result<[u8; 32], CryptoError> {
    hkdf(secret.as_bytes(), Some(LEGACY_SALT))
}

/// 32-байтовый скаляр из PKCS#8 PEM: первое вхождение OCTET STRING длиной 0x20.
pub fn private_scalar(pem: &str) -> Result<[u8; 32], CryptoError> {
    let der = pem_body(pem)?;
    let at = der
        .windows(2)
        .position(|w| w[0] == 0x04 && w[1] == 0x20)
        .ok_or(CryptoError::PrivateScalarNotFound)?;
    let bytes = der
        .get(at + 2..at + 34)
        .ok_or(CryptoError::PrivateScalarNotFound)?
        .try_into()
        .map_err(|_| CryptoError::PrivateScalarNotFound)?;
    Ok(bytes)
}

/// Точка P-256 из SPKI PEM: строка длиной 0x03 с первым байтом 0x02/0x03/0x04.
pub fn public_point(pem: &str) -> Result<Vec<u8>, CryptoError> {
    let der = pem_body(pem)?;
    for i in 0..der.len().saturating_sub(2) {
        if der[i] != 0x03 {
            continue;
        }
        let len = der[i + 1] as usize;
        // len < 2 — это не BIT STRING с точкой (нужен байт unused-bits + координаты)
        if len < 2 || i + 2 + len > der.len() {
            continue;
        }
        let point = &der[i + 3..i + 2 + len];
        if matches!(point[0], 0x02..=0x04) {
            return Ok(point.to_vec());
        }
    }
    Err(CryptoError::PublicPointNotFound)
}

fn hkdf(ikm: &[u8], salt: Option<&[u8]>) -> Result<[u8; 32], CryptoError> {
    let hk = Hkdf::<Sha256>::new(salt, ikm);
    let mut key = [0u8; 32];
    hk.expand(INFO, &mut key)
        .map_err(|e| CryptoError::KeyDerivation(e.to_string()))?;
    Ok(key)
}

/// Содержимое PEM между строками `-----…-----` как байты.
fn pem_body(pem: &str) -> Result<Vec<u8>, CryptoError> {
    let packed: String = pem
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.starts_with("-----"))
        .collect();
    Base64::decode_vec(&packed).map_err(|e| CryptoError::PEM(e.to_string()))
}