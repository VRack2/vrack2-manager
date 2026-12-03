// `app:info` — версия/платформа для renderer'а и список доступных методов
// (диагностика транспорта). В Rust-бэкенде нет WebSocket-моста, поэтому вместо
// адреса моста сообщаем `tauri`.
use serde_json::{json, Value};
use std::process;
use tauri::State;

use crate::backend::Backend;
use crate::envelope::Envelope;

/// Методы в тех же именах, что у моста: `:` остаётся, чтобы diagnostics
/// в UI не менялся.
pub const METHODS: &[&str] = &[
    "app:info",
    "connections:list",
    "connections:add",
    "connections:update",
    "connections:remove",
    "connections:test",
    "connections:export-to",
    "connections:import-from",
    "connections:export-data",
    "connections:import-data",
    "session:open",
    "session:sync",
    "session:close",
    "session:command",
    "session:channel-subscribe",
    "session:channel-unsubscribe",
    "session:device-channels",
    "session:channels",
    "mcp:status",
    "mcp:settings",
    "mcp:start",
    "mcp:stop",
    "mcp:save-settings",
    "mcp:log",
    "mcp:log-clear",
];

#[tauri::command]
pub fn app_info(state: State<'_, Backend>) -> Result<Value, String> {
    Ok(Envelope::ok(json!({
        "version": state.version,
        "platform": state.platform,
        "pid": process::id(),
        "bridge": "tauri",
        "methods": METHODS,
    })))
}
