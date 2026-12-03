// Состояние Rust-бэкенда: каталог данных, хранилище подключений, одна
// активная сессия и встроенный MCP-сервер. Строится один раз в `setup`
// и живёт в `app.manage`.
use std::sync::Arc;
use tauri::{AppHandle, Manager};
use vrack2_mcp::{CommandGateway, McpServer, McpSettingsStore, McpTools};
use vrack2_session::{EventSink, SessionManager};
use vrack2_store::{AppPaths, ConnectionsStore};

use crate::event_sink::TauriEventSink;

pub struct Backend {
    pub store: Arc<ConnectionsStore>,
    pub manager: Arc<SessionManager>,
    pub mcp: Arc<McpServer>,
    pub version: String,
    pub platform: &'static str,
}

impl Backend {
    pub fn new(app: &AppHandle) -> Self {
        // Каталог данных — тот же порядок поиска, что у сайдкера: назначенный
        // оболочкой, собственный или унаследованный Electron-каталог.
        let assigned = app.path().app_data_dir().ok();
        let root = AppPaths::resolve(assigned.as_deref());
        let store = Arc::new(ConnectionsStore::new(AppPaths::new(root.clone())));
        let sink: Arc<dyn EventSink> = Arc::new(TauriEventSink::new(app));
        let manager = Arc::new(SessionManager::new(Arc::clone(&store), sink.clone()));
        let gateway = Arc::clone(&manager) as Arc<dyn CommandGateway>;
        let mcp = Arc::new(McpServer::new(
            Arc::new(McpTools::new(gateway)),
            Arc::new(McpSettingsStore::new(AppPaths::new(root))),
            sink,
            app.package_info().version.to_string(),
        ));

        Backend {
            store,
            manager,
            mcp,
            version: app.package_info().version.to_string(),
            platform: platform_name(),
        }
    }
}

/// Платформа в тех же именах, что `process.platform` у Node.
pub fn platform_name() -> &'static str {
    match std::env::consts::OS {
        "macos" => "darwin",
        "windows" => "win32",
        other => other,
    }
}
