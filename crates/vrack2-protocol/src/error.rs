//! Ошибки криптографического слоя протокола.

use thiserror::Error;

#[derive(Debug, Error)]
pub enum CryptoError {
    #[error("vrack2: в PEM нет P-256 приватного скаляра (ожидался PKCS#8)")]
    PrivateScalarNotFound,

    #[error("vrack2: в PEM нет точки P-256 (ожидался SPKI)")]
    PublicPointNotFound,

    #[error("vrack2: нечитаемый PEM или base64 в нём: {0}")]
    PEM(String),

    #[error("vrack2: некорректный ключ или скаляр: {0}")]
    Key(String),

    #[error("vrack2: HKDF не смог вывести ключ: {0}")]
    KeyDerivation(String),

    #[error("vrack2: кадр короче 28 байт (nonce + tag)")]
    FrameTooShort,

    #[error("vrack2: кадр не является base64url: {0}")]
    FrameEncoding(String),

    #[error("vrack2: метка GCM не сошлась — канал испорчен (replay, подмена или расхождение seq)")]
    Decrypt,

    #[error("vrack2: кадр содержит не-UTF8 полезную нагрузку")]
    PayloadUtf8,
}
