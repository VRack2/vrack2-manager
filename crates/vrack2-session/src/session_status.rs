//! Состояние сессии: те же строковые значения, что читает renderer.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SessionStatus {
    /// Нет handshake'а — начальное состояние новой сессии.
    #[default]
    Idle,
    Connecting,
    Connected,
    Error,
    Closed,
}

impl SessionStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            SessionStatus::Idle => "idle",
            SessionStatus::Connecting => "connecting",
            SessionStatus::Connected => "connected",
            SessionStatus::Error => "error",
            SessionStatus::Closed => "closed",
        }
    }

    /// Renderer считает сессию «упавшей» при `closed` и `error` и сбрасывает ленты.
    pub fn is_down(self) -> bool {
        matches!(self, SessionStatus::Closed | SessionStatus::Error)
    }
}
