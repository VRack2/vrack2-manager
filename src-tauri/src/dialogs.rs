// Нативные файловые диалоги — замена Electron `dialog.showSaveDialog` /
// `showOpenDialog`. Путь возвращается в renderer, а файл читает/пишет sidecar
// (методы connections:export-to / connections:import-from).
use tauri::AppHandle;
use tauri_plugin_dialog::{DialogExt, FilePath};

const JSON_FILTER: &[&str] = &["json"];

// Путь из диалога — либо обычный PathBuf, либо file://-URI; sidecar понимает
// только путь, поэтому URI по возможности разворачиваем в путь.
fn path_of(value: FilePath) -> String {
    match value {
        FilePath::Path(path) => path.to_string_lossy().to_string(),
        FilePath::Url(url) => url
            .to_file_path()
            .map(|path| path.to_string_lossy().to_string())
            .unwrap_or_else(|_| url.to_string()),
    }
}

#[tauri::command]
pub async fn save_json_file(app: AppHandle, default_name: String) -> Option<String> {
    app.dialog()
        .file()
        .add_filter("JSON", JSON_FILTER)
        .set_file_name(default_name)
        .blocking_save_file()
        .map(path_of)
}

#[tauri::command]
pub async fn open_json_file(app: AppHandle) -> Option<String> {
    app.dialog()
        .file()
        .add_filter("JSON", JSON_FILTER)
        .blocking_pick_file()
        .map(path_of)
}
