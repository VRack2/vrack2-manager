//! Протокол VRack2 v2: криптография канала и кадры управления.
//!
//! Формат задан эталонной реализацией `vrack2-remote` (Node) и сервером VRack2;
//! побайтовая совместимость проверяется golden-векторами из
//! `tests/fixtures/v2-crypto-vectors.json`.

pub mod channel;
pub mod client;
pub mod error;
pub mod frame;
pub mod handshake;
pub mod keys;
pub mod server_failure;

pub use channel::{Channel, ChannelError, Dispatch, Outgoing};
pub use client::{ClientError, VrackClient, DEFAULT_TIMEOUT};
pub use error::CryptoError;
pub use handshake::{AuthMode, Handshake, HandshakeError};
pub use server_failure::ServerFailure;
pub use frame::{encrypt_frame, Direction, FrameAad};
pub use keys::{ecdh_channel_key, legacy_channel_key, private_scalar, public_point};
