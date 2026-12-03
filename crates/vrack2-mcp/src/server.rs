//! Встроенный MCP-сервер: инструменты выполняет `McpTools` через текущую
//! сессию, каждый вызов пишется в `McpJournal` и пушится окну как
//! `mcp:event`; транспорт — `McpHttp` (stateless streamable HTTP).
//! Порт `mcp-server.js`.

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};
use std::time::Instant;

use serde_json::{json, Value};
use tokio::task::JoinHandle;
use vrack2_session::{EventSink, MCP_CHANNEL};

use crate::error::McpError;
use crate::http::McpHttp;
use crate::journal::McpJournal;
use crate::rpc::ToolHost;
use crate::settings::{McpSettings, McpSettingsStore};
use crate::tools::McpTools;

pub struct McpServer {
    tools: Arc<McpTools>,
    settings_store: Arc<McpSettingsStore>,
    events: Arc<dyn EventSink>,
    version: String,
    journal: McpJournal,
    /// Задача HTTP-сервера; presence == `running: true` в статусе.
    running: Mutex<Option<JoinHandle<()>>>,
    error: Mutex<Option<String>>,
}

impl McpServer {
    pub fn new(
        tools: Arc<McpTools>,
        settings_store: Arc<McpSettingsStore>,
        events: Arc<dyn EventSink>,
        version: String,
    ) -> Self {
        McpServer {
            tools,
            settings_store,
            events,
            version,
            journal: McpJournal::new(),
            running: Mutex::new(None),
            error: Mutex::new(None),
        }
    }

    pub fn settings(&self) -> McpSettings {
        self.settings_store.get()
    }

    pub fn status(&self) -> Value {
        let settings = self.settings();
        let running = self.running.lock().expect("замок запуска MCP").is_some();
        let error = self.error.lock().expect("замок ошибки MCP").clone();
        // Тот же курьёз эталона: статус показывает «0.0.0.0» при пустом
        // host, а endpoint — «127.0.0.1».
        let display_host = if settings.host.is_empty() {
            "0.0.0.0".to_string()
        } else {
            settings.host.clone()
        };
        let endpoint_host = if settings.host.is_empty() {
            "127.0.0.1".to_string()
        } else {
            settings.host.clone()
        };
        json!({
            "running": running,
            "port": settings.port,
            "host": display_host,
            "tokenProtected": !settings.token.is_empty(),
            "endpoint": format!("http://{endpoint_host}:{}/mcp", settings.port),
            "error": error,
        })
    }

    fn push(&self, event: &str, payload: Value) {
        self.events.push(MCP_CHANNEL, event, Some(payload));
    }

    fn set_error(&self, error: Option<String>) {
        *self.error.lock().expect("замок ошибки MCP") = error;
    }

    fn is_running(&self) -> bool {
        self.running.lock().expect("замок запуска MCP").is_some()
    }

    /// Записывает вызов в журнал, шлёт событие окну и отдаёт MCP-ответ.
    pub async fn run_tool<F>(&self, name: &str, args: Value, call: F) -> Value
    where
        F: Future<Output = Result<Value, McpError>>,
    {
        let started = Instant::now();
        match call.await {
            Ok(result) => {
                let result = if result.is_null() { json!({}) } else { result };
                let entry = self.journal.add(
                    name,
                    Some(args),
                    true,
                    Some(elapsed_millis(started)),
                    &serde_json::to_string(&result).unwrap_or_default(),
                );
                self.push("journal", entry);
                json!({
                    "content": [{
                        "type": "text",
                        "text": serde_json::to_string_pretty(&result).unwrap_or_default(),
                    }],
                })
            }
            Err(error) => {
                let entry = self.journal.add(
                    name,
                    Some(args),
                    false,
                    Some(elapsed_millis(started)),
                    &error.to_string(),
                );
                self.push("journal", entry);
                json!({
                    "content": [{
                        "type": "text",
                        "text": serde_json::to_string(&json!({ "error": error.to_string() }))
                            .unwrap_or_default(),
                    }],
                    "isError": true,
                })
            }
        }
    }

    /// Включённый в настройках сервер стартует вместе с приложением.
    pub async fn autostart(self: &Arc<Self>) {
        if self.settings().enabled {
            let _ = self.start().await;
        }
    }

    pub async fn start(self: &Arc<Self>) -> Result<Value, McpError> {
        if self.is_running() {
            return Ok(self.status());
        }
        let settings = self.settings();
        match McpHttp::listen(Arc::clone(self), &settings).await {
            Ok((handle, _addr)) => {
                *self.running.lock().expect("замок запуска MCP") = Some(handle);
                self.set_error(None);
                self.push("status", self.status());
                Ok(self.status())
            }
            Err(error) => {
                self.set_error(Some(error.to_string()));
                self.push("status", self.status());
                Err(error)
            }
        }
    }

    pub async fn stop(&self) -> Value {
        let handle = { self.running.lock().expect("замок запуска MCP").take() };
        if let Some(handle) = handle {
            handle.abort();
            let _ = handle.await;
        }
        self.set_error(None);
        self.push("status", self.status());
        self.status()
    }

    /// Смена настроек — единственный авторитетный путь: сохраняем, затем
    /// сверяем состояние: выключен — остановить, включён — стартовать
    /// (с новым портом/хостом/токеном, если уже слушал).
    pub async fn save_settings(self: &Arc<Self>, next: Option<&Value>) -> Result<Value, McpError> {
        let saved = self.settings_store.save(next)?;
        if self.is_running() {
            self.stop().await;
        }
        if saved.enabled {
            self.start().await?;
        }
        Ok(self.status())
    }

    pub fn log(&self) -> Vec<Value> {
        self.journal.entries()
    }

    pub fn clear_log(&self) {
        self.journal.clear();
    }

    fn definitions() -> Value {
        json!([
            {
                "name": "commands_list",
                "title": "Platform commands list",
                "description": "Compact table of all commands available on the CURRENT V2 Manager session (current connection and API key): the commands registered in the platform Master plus service submaster commands (serviceCommandsList, ...). Use it to discover what can be called. For the full card of one command use command_info. Execute commands with command_execute.",
                "inputSchema": { "type": "object", "additionalProperties": false },
            },
            {
                "name": "command_info",
                "title": "Platform command info",
                "description": "Full compact card of a command: description, level, owner, parameters (name, type, required, description, example) and the return shape (object fields or array item, recursively). Command names — see commands_list.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "name": {
                            "type": "string",
                            "description": "Command name (see commands_list), e.g. \"serviceStart\", \"serviceCommandsList\"",
                        },
                    },
                    "required": ["name"],
                    "additionalProperties": false,
                },
            },
            {
                "name": "command_execute",
                "title": "Platform command execute",
                "description": "Execute a platform command on the current V2 Manager session by name with its parameters. Command names — from commands_list or from the return of serviceCommandsList {service}. Service submaster commands require the \"service\" parameter (the service must be running). The platform Master validates the parameters and enforces the access level of the current key.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "name": {
                            "type": "string",
                            "description": "Command name (see commands_list or serviceCommandsList), e.g. \"serviceStart\", \"serviceLog\", \"serviceCommandsList\"",
                        },
                        "data": {
                            "description": "Command parameters as a JSON object ({} if the command takes none)",
                        },
                    },
                    "required": ["name"],
                    "additionalProperties": false,
                },
            },
        ])
    }
}

impl ToolHost for McpServer {
    fn server_info(&self) -> Value {
        json!({ "name": "vrack2-manager", "version": self.version })
    }

    fn tool_definitions(&self) -> Value {
        McpServer::definitions()
    }

    fn call_tool(
        &self,
        name: String,
        arguments: Option<Value>,
    ) -> Pin<Box<dyn Future<Output = Value> + Send + '_>> {
        Box::pin(async move {
            let arguments = arguments.unwrap_or(Value::Null);
            match name.as_str() {
                "commands_list" => {
                    self.run_tool("commands_list", json!({}), self.tools.list_commands())
                        .await
                }
                "command_info" => {
                    let name = arguments
                        .get("name")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .to_string();
                    let fut = self.tools.command_info(&name);
                    self.run_tool("command_info", json!({ "name": name }), fut)
                        .await
                }
                "command_execute" => {
                    let name = arguments
                        .get("name")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .to_string();
                    let data = arguments
                        .get("data")
                        .filter(|data| !data.is_null())
                        .cloned()
                        .unwrap_or(json!({}));
                    let fut = self.tools.command_execute(&name, data.clone());
                    self.run_tool("command_execute", json!({ "name": name, "data": data }), fut)
                        .await
                }
                other => json!({
                    "content": [{
                        "type": "text",
                        "text": serde_json::to_string(&json!({
                            "error": format!("Unknown tool: {other}")
                        }))
                        .unwrap_or_default(),
                    }],
                    "isError": true,
                }),
            }
        })
    }
}

fn elapsed_millis(started: Instant) -> u64 {
    started.elapsed().as_millis() as u64
}
