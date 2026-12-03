// `mcp:*` — встроенный MCP-сервер: статус, старт/стоп, настройки, журнал.
// Конверт `{ ok, data|error }` собирается здесь — как у остальных доменов.
use serde_json::{json, Value};
use tauri::State;

use crate::backend::Backend;
use crate::envelope::Envelope;

#[tauri::command]
pub fn mcp_status(state: State<'_, Backend>) -> Result<Value, String> {
    Ok(Envelope::ok(state.mcp.status()))
}

#[tauri::command]
pub fn mcp_settings(state: State<'_, Backend>) -> Result<Value, String> {
    let settings = state.mcp.settings();
    Ok(Envelope::ok(
        serde_json::to_value(settings).unwrap_or_else(|_| json!({})),
    ))
}

#[tauri::command]
pub async fn mcp_start(state: State<'_, Backend>) -> Result<Value, String> {
    match state.mcp.clone().start().await {
        Ok(status) => Ok(Envelope::ok(status)),
        Err(error) => Ok(Envelope::fail(error.to_string(), None)),
    }
}

#[tauri::command]
pub async fn mcp_stop(state: State<'_, Backend>) -> Result<Value, String> {
    Ok(Envelope::ok(state.mcp.stop().await))
}

#[tauri::command]
pub async fn mcp_save_settings(
    next: Option<Value>,
    state: State<'_, Backend>,
) -> Result<Value, String> {
    match state.mcp.clone().save_settings(next.as_ref()).await {
        Ok(status) => Ok(Envelope::ok(status)),
        Err(error) => Ok(Envelope::fail(error.to_string(), None)),
    }
}

#[tauri::command]
pub fn mcp_log(state: State<'_, Backend>) -> Result<Value, String> {
    Ok(Envelope::ok(json!(state.mcp.log())))
}

#[tauri::command]
pub fn mcp_log_clear(state: State<'_, Backend>) -> Result<Value, String> {
    state.mcp.clear_log();
    Ok(Envelope::ok_empty())
}
