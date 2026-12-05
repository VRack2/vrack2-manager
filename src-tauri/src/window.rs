// Окно приложения: размеры/фон как в Electron-версии. Окно создаётся вручную
// (в конфиге windows: []) — initialization script обязан вложить platform
// до монтирования Vue-приложения.
#[cfg(target_os = "macos")]
use tauri::utils::TitleBarStyle;
use tauri::{AppHandle, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::backend::platform_name;

pub const LABEL: &str = "main";

// window.__V2_BRIDGE__ читается renderer'ом синхронно, на старте main.js:
// по нему определяют frameless-окно и версию. WS-адреса больше нет: мост
// обслуживает Rust-бэкенд через invoke, поэтому url пустой.
fn bridge_globals(version: &str) -> String {
    let payload = serde_json::json!({
        "url": "",
        "token": "",
        "platform": platform_name(),
        "version": version,
    });
    format!("window.__V2_BRIDGE__=Object.freeze({payload});")
}

// Стартовый фон и плавное появление: окно не должно мигать белым, пока
// грузятся стили (в Electron это делал backgroundColor окна).
const REVEAL: &str = r#"(function(){var d=document;function on(){d.documentElement.style.cssText+=";background:#0f1115;opacity:0;transition:opacity .18s ease-out";requestAnimationFrame(function(){requestAnimationFrame(function(){d.documentElement.style.opacity="1"})})}if(d.readyState==="loading"){d.addEventListener("DOMContentLoaded",on,{once:true})}else{on()}})();"#;

pub fn create(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let script = format!(
        "{}{}",
        bridge_globals(&app.package_info().version.to_string()),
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

    let window = builder.build()?;

    // macOS: отключить rubber-band webview — на перекруте прокрутки окно
    // не смещается и не пружинит (tauri 2.13 не отдаёт bounces наружу).
    // setup() выполняется до event loop, а with_webview ждёт главный поток —
    // поэтому на отдельном потоке.
    #[cfg(target_os = "macos")]
    {
        let handle = window.clone();
        std::thread::spawn(move || disable_bounce(&handle));
    }

    Ok(window)
}

/// Rubber-band off: `setBounces:` есть только в iOS-заголовках WebKit, на
/// macOS он существует как приватный `_setBounces:` — зовёмguarded по
/// respondsToSelector, чтобы неизвестный селектор не уронил процесс.
#[cfg(target_os = "macos")]
fn disable_bounce(window: &WebviewWindow) {
    let _ = window.with_webview(|webview| unsafe {
        let view = webview.inner() as *mut objc2::runtime::AnyObject;
        let pub_sel = objc2::sel!(setBounces:);
        let priv_sel = objc2::sel!(_setBounces:);
        let has_pub: bool = objc2::msg_send![view, respondsToSelector: pub_sel];
        if has_pub {
            let _: () = objc2::msg_send![view, setBounces: false];
        }
        let has_priv: bool = objc2::msg_send![view, respondsToSelector: priv_sel];
        if has_priv {
            let _: () = objc2::msg_send![view, _setBounces: false];
        }
    });
}

/// Показывает существующее окно или создаёт новое: dock-reopen (macOS)
/// и «Show Window» из tray-меню.
pub fn show_or_create(app: &AppHandle) {
    use tauri::Manager;
    match app.get_webview_window(LABEL) {
        Some(window) => {
            let _ = window.show();
            let _ = window.set_focus();
        }
        None => {
            if let Err(e) = create(app) {
                eprintln!("[tauri] reopen failed: {e}");
            }
        }
    }
}
