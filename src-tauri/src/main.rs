// Точка входа десктоп-оболочки. Вся логика — в модулях crate (lib.rs):
// app (сборка Tauri), sidecar (жизненный цикл Node-процесса), window
// (окно + вкладываемый endpoint моста), dialogs (нативные диалоги файлов).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    vrack2_manager::run();
}
