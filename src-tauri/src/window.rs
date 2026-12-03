// Окно приложения: размеры/фон как в Electron-версии, плюс вкладываемый
// endpoint моста. Окно создаётся вручную (в конфиге windows: []) — так
// initialization script успевает получить порт и токен из handshake.
#[cfg(target_os = "macos")]
use tauri::utils::TitleBarStyle;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::sidecar::{node_platform, BridgeInfo, Endpoint};

pub const LABEL: &str = "main";

// window.__V2_BRIDGE__ читается renderer'ом синхронно, на старте main.js:
// мост обязан существовать до монтирования Vue-приложения.
fn bridge_globals(info: &BridgeInfo, version: &str) -> String {
    let payload = serde_json::json!({
        "url": info.ws_url(),
        "token": info.token,
        "platform": node_platform(),
        "version": version,
    });
    format!("window.__V2_BRIDGE__=Object.freeze({payload});")
}

// Стартовый фон и плавное появление: окно не должно мигать белым, пока
// грузятся стили (в Electron это делал backgroundColor окна).
const REVEAL: &str = r#"(function(){var d=document;function on(){d.documentElement.style.cssText+=";background:#0f1115;opacity:0;transition:opacity .18s ease-out";requestAnimationFrame(function(){requestAnimationFrame(function(){d.documentElement.style.opacity="1"})})}if(d.readyState==="loading"){d.addEventListener("DOMContentLoaded",on,{once:true})}else{on()}})();"#;

pub fn create(app: &AppHandle, info: &BridgeInfo) -> tauri::Result<WebviewWindow> {
    let script = format!(
        "{}{}",
        bridge_globals(info, &app.package_info().version.to_string()),
        REVEAL
    );

    let builder = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::default())
        .title("VRack2 Manager")
        .inner_size(1280.0, 820.0)
        .min_inner_size(900.0, 600.0)
        .resizable(true)
        .center()
        .initialization_script(&script)
        .background_color(tauri::window::Color(15, 17, 21, 255));

    // macOS: нативный title bar скрыт — traffic lights ложатся в topbar
    // (renderer помечает <html data-frameless> и сдвигает контент).
    #[cfg(target_os = "macos")]
    let builder = builder.title_bar_style(TitleBarStyle::Overlay).hidden_title(true);

    builder.build()
}

// macOS: клик по иконке в доке, когда все окна закрыты, — окно заново.
#[cfg(target_os = "macos")]
pub fn reopen(app: &AppHandle) {
    if app.get_webview_window(LABEL).is_some() {
        return;
    }
    if let Some(endpoint) = app.try_state::<Endpoint>() {
        let info = endpoint.0.clone();
        if let Err(e) = create(app, &info) {
            eprintln!("[tauri] reopen failed: {e}");
        }
    }
}
