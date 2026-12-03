//! Tray-иконка приложения: аффорданс для режима «окно закрыто, процесс жив»
//! (macOS-политика Electron: закрытие окна не завершает приложение).
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::App;

use crate::window;

pub const SHOW_ITEM: &str = "tray-show";

/// Строит tray с пунктами «показать окно» и «выйти»; без иконки — no-op.
pub fn build(app: &mut App) -> tauri::Result<()> {
    let Some(icon) = app.default_window_icon().cloned() else {
        return Ok(());
    };
    let handle = app.handle();
    let show = MenuItem::with_id(handle, SHOW_ITEM, "Show Window", true, None::<&str>)?;
    let quit = PredefinedMenuItem::quit(handle, Some("Quit"))?;
    let menu = Menu::with_items(handle, &[&show, &quit])?;
    TrayIconBuilder::with_id("v2-tray")
        .icon(icon)
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| {
            if event.id().as_ref() == SHOW_ITEM {
                window::show_or_create(app);
            }
        })
        .build(app)?;
    Ok(())
}
