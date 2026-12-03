//! Встроенный MCP-сервер V2 Manager: три инструмента поверх жив сессии,
//! кольцевой журнал, настройки в `mcp.json` и stateless streamable-HTTP
//! транспорт. Контракт (`mcp:*`, `mcp:event`) совпадает с эталонным
//! сайдкером, поэтому renderer не меняется.

pub mod coerce;
pub mod error;
pub mod host_guard;
pub mod http;
pub mod journal;
pub mod rpc;
pub mod server;
pub mod settings;
pub mod tools;

pub use error::McpError;
pub use host_guard::HostGuard;
pub use http::McpHttp;
pub use journal::{McpJournal, MAX_ENTRIES};
pub use rpc::{McpRpc, RpcReply, ToolHost};
pub use server::McpServer;
pub use settings::{McpSettings, McpSettingsStore};
pub use tools::{is_hidden, CommandGateway, McpTools, HIDDEN_COMMANDS};
