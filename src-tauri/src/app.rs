// Сборка приложения: sidecar запускается до окна, чтобы initialization script
// получил порт и токен моста сразу, без асинхронных ожиданий в renderer'е.
use tauri::{RunEvent};

use crate::dialogs;
use crate::sidecar;
use crate::window;

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            sidecar::bridge_endpoint,
            dialogs::save_json_file,
            dialogs::open_json_file
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            let info = sidecar::start(&handle);
            window::create(&handle, &info)?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("VRack2 Manager: сборка приложения не удалась");

    app.run(|handle, event| match event {
        #[cfg(target_os = "macos")]
        RunEvent::Reopen { .. } => window::reopen(handle),
        RunEvent::Exit | RunEvent::ExitRequested { .. } => sidecar::shutdown(handle),
        _ => {}
    });
}
