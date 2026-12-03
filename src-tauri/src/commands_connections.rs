// `connections:*` — CRUD подключений, импорт/экспорт и проба соединения.
// Имена команд — имена маршрутов с `:` → `_`; конверт ответа строит `Envelope`.
use serde_json::{json, Value};
use std::fs;
use tauri::State;
use vrack2_session::probe;
use vrack2_store::{Connection, ConnectionsStore};

use crate::backend::Backend;
use crate::envelope::Envelope;

const EXPORT_FILE_NAME: &str = "vrack2-connections.json";

#[tauri::command]
pub fn connections_list(state: State<'_, Backend>) -> Result<Value, String> {
    Ok(Envelope::ok(Value::Array(state.store.list())))
}

#[tauri::command]
pub fn connections_add(conn: Value, state: State<'_, Backend>) -> Result<Value, String> {
    Ok(Envelope::from_store(state.store.add(&conn)))
}

#[tauri::command]
pub fn connections_update(conn: Value, state: State<'_, Backend>) -> Result<Value, String> {
    Ok(Envelope::from_store(state.store.update(&conn)))
}

#[tauri::command]
pub fn connections_remove(id: String, state: State<'_, Backend>) -> Result<Value, String> {
    Ok(Envelope::from_store(state.store.remove(&id)))
}

#[tauri::command]
pub async fn connections_test(
    conn: Option<Value>,
    state: State<'_, Backend>,
) -> Result<Value, String> {
    let incoming = conn.unwrap_or(Value::Null);
    let record = stored_first(&incoming, &state.store);
    let Some(connection) = record.and_then(|value| Connection::from_value(&value)) else {
        return Ok(Envelope::fail("Нет адреса подключения", None));
    };
    // Проба отвечает своим конвертом `{ ok:true, level, clientId, info }`,
    // как `vrack-bridge.js`, — без обёртки `data`.
    Ok(match probe(&connection).await {
        Ok(result) => result.to_envelope(),
        Err(error) => Envelope::fail(error.to_string(), error.code()),
    })
}

#[tauri::command]
pub fn connections_export_to(file: String, state: State<'_, Backend>) -> Result<Value, String> {
    if file.trim().is_empty() {
        return Ok(Envelope::fail("Файл для экспорта не выбран", None));
    }
    let text = match serde_json::to_string_pretty(&state.store.export_to()) {
        Ok(text) => text,
        Err(error) => return Ok(Envelope::fail(error.to_string(), None)),
    };
    let path = std::path::Path::new(&file);
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() && fs::create_dir_all(parent).is_err() {
            return Ok(Envelope::fail(
                format!("Не удалось создать каталог: {}", parent.display()),
                None,
            ));
        }
    }
    if let Err(error) = fs::write(path, text) {
        return Ok(Envelope::fail(error.to_string(), None));
    }
    Ok(Envelope::ok(json!(file)))
}

#[tauri::command]
pub fn connections_import_from(file: String, state: State<'_, Backend>) -> Result<Value, String> {
    if file.trim().is_empty() {
        return Ok(Envelope::fail("Файл для импорта не выбран", None));
    }
    let text = match fs::read_to_string(&file) {
        Ok(text) => text,
        Err(error) => return Ok(Envelope::fail(error.to_string(), None)),
    };
    Ok(match import_items(&text, &state.store) {
        Ok(total) => Envelope::ok(json!({ "total": total, "file": file })),
        Err(message) => Envelope::fail(message, None),
    })
}

#[tauri::command]
pub fn connections_export_data(state: State<'_, Backend>) -> Result<Value, String> {
    let json =
        serde_json::to_string_pretty(&state.store.export_to()).unwrap_or_else(|_| "[]".to_string());
    Ok(Envelope::ok(json!({
        "fileName": EXPORT_FILE_NAME,
        "json": json,
    })))
}

#[tauri::command]
pub fn connections_import_data(text: String, state: State<'_, Backend>) -> Result<Value, String> {
    Ok(match import_items(&text, &state.store) {
        Ok(total) => Envelope::ok(json!({ "total": total })),
        Err(message) => Envelope::fail(message, None),
    })
}

/// Разбор текста импорта: сообщения об ошибках — как у сайдкера.
fn import_items(text: &str, store: &ConnectionsStore) -> Result<usize, String> {
    let parsed: Value =
        serde_json::from_str(text).map_err(|error| format!("Некорректный JSON: {error}"))?;
    if !parsed.is_array() {
        return Err("Ожидался массив подключений".to_string());
    }
    store.import_from(&parsed).map_err(|error| error.to_string())
}

/// Запись из стора по `id`, а если её нет — переданная форма (как `connections:test`).
fn stored_first(incoming: &Value, store: &ConnectionsStore) -> Option<Value> {
    let id = incoming.get("id").and_then(Value::as_str);
    match id.and_then(|id| store.get(id)) {
        Some(record) => Some(record),
        None if incoming.is_object() => Some(incoming.clone()),
        None => None,
    }
}
