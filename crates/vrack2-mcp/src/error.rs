//! Ошибки MCP-сервера: текст уходит в конверт `{ ok:false, error }` и в
//! `isError`-ответ инструмента, поэтому отдельной иерархии кодов не нужно.

use thiserror::Error;

#[derive(Debug, Error)]
#[error("{message}")]
pub struct McpError {
    message: String,
}

impl McpError {
    pub fn new(message: impl Into<String>) -> Self {
        McpError {
            message: message.into(),
        }
    }
}

impl From<std::io::Error> for McpError {
    fn from(error: std::io::Error) -> Self {
        McpError::new(error.to_string())
    }
}
