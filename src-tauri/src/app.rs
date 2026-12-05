// Сборка приложения: Rust-бэкенд (хранилище, сессии, MCP) поднимается до
// окна — renderer с invoke стартует уже с живым бэкендом. Node-sidecar
// остался только dev-инструментом для browser-режима (`npm run dev:sidecar`).
use tauri::Manager;
#[cfg(target_os = "macos")]
use tauri::RunEvent;

use crate::backend::Backend;
use crate::commands_app;
use crate::commands_connections;
use crate::commands_mcp;
use crate::commands_session;
use crate::dialogs;
use crate::window;

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init());
    // Dev-only: WebDriver-сервер (tauri-plugin-webdriver-automation) внутри
    // приложения — клик/чтение DOM/скриншот по HTTP 127.0.0.1:{порт из
    // stdout}, без внешних драйверов и прав macOS.
    #[cfg(debug_assertions)]
    let app = app.plugin(tauri_plugin_webdriver_automation::init());
    let app = app
        .invoke_handler(tauri::generate_handler![
            dialogs::save_json_file,
            dialogs::open_json_file,
            commands_app::app_info,
            commands_connections::connections_list,
            commands_connections::connections_add,
            commands_connections::connections_update,
            commands_connections::connections_remove,
            commands_connections::connections_test,
            commands_connections::connections_export_to,
            commands_connections::connections_import_from,
            commands_connections::connections_export_data,
            commands_connections::connections_import_data,
            commands_session::session_open,
            commands_session::session_sync,
            commands_session::session_close,
            commands_session::session_command,
            commands_session::session_channel_subscribe,
            commands_session::session_channel_unsubscribe,
            commands_session::session_device_channels,
            commands_session::session_channels,
            commands_mcp::mcp_status,
            commands_mcp::mcp_settings,
            commands_mcp::mcp_start,
            commands_mcp::mcp_stop,
            commands_mcp::mcp_save_settings,
            commands_mcp::mcp_log,
            commands_mcp::mcp_log_clear
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            app.manage(Backend::new(&handle));
            // Включённый в настройках MCP-сервер стартует вместе с приложением.
            let mcp = handle.state::<Backend>().mcp.clone();
            tauri::async_runtime::spawn(async move {
                mcp.autostart().await;
            });
            // Tray нужен, пока закрытое окно не завершает процесс (macOS).
            crate::tray::build(app)?;
            window::create(&handle)?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("VRack2 Manager: сборка приложения не удалась");

    app.run(|handle, event| {
        let _ = handle;
        match event {
            #[cfg(target_os = "macos")]
            RunEvent::Reopen { .. } => window::show_or_create(handle),
            // macOS-политика Electron-версии: закрытие последнего окна —
            // не выход, приложение остаётся в доке до Cmd+Q (`code: None`
            // — закрыли окна; `Some` — явный exit/quit).
            #[cfg(target_os = "macos")]
            RunEvent::ExitRequested { code: None, api, .. } => {
                api.prevent_exit();
            }
            _ => {}
        }
    });
}
