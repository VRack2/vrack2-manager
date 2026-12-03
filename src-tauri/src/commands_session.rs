// `session:*` — прокси к активной сессии; имена команд — имена маршрутов
// с `:` → `_`, аргументы в renderer'е передаются по именам.
// Конверт `{ ok, data|error, code? }` собирается здесь, поэтому отказ
// (`Err`) не используется: widget'ы работают с ответом как с данными.
use serde_json::Value;
use tauri::State;

use crate::backend::Backend;
use crate::envelope::Envelope;

#[tauri::command]
pub async fn session_open(id: String, state: State<'_, Backend>) -> Result<Value, String> {
    Ok(Envelope::from_result(state.manager.open(&id).await))
}

#[tauri::command]
pub fn session_sync(state: State<'_, Backend>) -> Result<Value, String> {
    Ok(Envelope::from_result(state.manager.sync()))
}

#[tauri::command]
pub async fn session_close(state: State<'_, Backend>) -> Result<Value, String> {
    state.manager.close().await;
    Ok(Envelope::ok_empty())
}

#[tauri::command]
pub async fn session_command(
    cmd: String,
    payload: Option<Value>,
    state: State<'_, Backend>,
) -> Result<Value, String> {
    let result = state
        .manager
        .command(&cmd, payload.unwrap_or(Value::Null))
        .await;
    Ok(Envelope::from_result(result))
}

#[tauri::command]
pub async fn session_channel_subscribe(
    service: String,
    device: String,
    target: String,
    state: State<'_, Backend>,
) -> Result<Value, String> {
    let result = state.manager.subscribe(&service, &device, &target).await;
    Ok(Envelope::from_result(result))
}

#[tauri::command]
pub async fn session_channel_unsubscribe(
    service: String,
    device: String,
    target: String,
    state: State<'_, Backend>,
) -> Result<Value, String> {
    let result = state.manager.unsubscribe(&service, &device, &target).await;
    Ok(Envelope::from_result(result))
}

#[tauri::command]
pub fn session_device_channels(
    service: String,
    device: String,
    state: State<'_, Backend>,
) -> Result<Value, String> {
    Ok(Envelope::from_result(
        state.manager.device_snapshot(&service, &device),
    ))
}

#[tauri::command]
pub fn session_channels(state: State<'_, Backend>) -> Result<Value, String> {
    Ok(Envelope::from_result(state.manager.channels_snapshot()))
}
