//! Ошибки сессионного слоя: что уходит в конверт `{ ok:false, error, code? }`.

use thiserror::Error;
use vrack2_protocol::client::ClientError;
use vrack2_protocol::ServerFailure;

#[derive(Debug, Error)]
pub enum SessionError {
    #[error("Нет активной сессии")]
    NoSession,

    #[error("Нет адреса подключения")]
    NoAddress,

    #[error("Подключение не найдено: {0}")]
    NotFound(String),

    #[error("Timeout: {0}ms")]
    ProbeTimeout(u64),

    #[error(transparent)]
    Client(#[from] ClientError),

    #[error(transparent)]
    Server(#[from] ServerFailure),
}

impl SessionError {
    /// Код серверной ошибки — UI по нему молча глотает отдельные случаи.
    pub fn code(&self) -> Option<&str> {
        match self {
            SessionError::Client(error) => error.server_code(),
            SessionError::Server(failure) => failure.code.as_deref(),
            _ => None,
        }
    }
}
