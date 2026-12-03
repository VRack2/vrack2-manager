// @file tests/tools.rs — три MCP-инструмента поверх фейковой сессии.
use std::collections::HashMap;
use std::future::Future;
use std::pin::Pin;
use std::sync::Mutex;

use serde_json::{json, Value};
use vrack2_mcp::{is_hidden, CommandGateway, McpTools};
use vrack2_protocol::ServerFailure;
use vrack2_session::SessionError;

struct FakeSession {
    map: HashMap<String, Value>,
    calls: Mutex<Vec<(String, Value)>>,
}

impl FakeSession {
    fn new(entries: &[(&str, Value)]) -> Self {
        FakeSession {
            map: entries
                .iter()
                .map(|(name, value)| (name.to_string(), value.clone()))
                .collect(),
            calls: Mutex::new(Vec::new()),
        }
    }

    fn calls(&self) -> Vec<(String, Value)> {
        self.calls.lock().expect("замок вызовов").clone()
    }
}

impl CommandGateway for FakeSession {
    fn command(
        &self,
        cmd: String,
        payload: Value,
    ) -> Pin<Box<dyn Future<Output = Result<Value, SessionError>> + Send + '_>> {
        Box::pin(async move {
            self.calls
                .lock()
                .expect("замок вызовов")
                .push((cmd.clone(), payload));
            match self.map.get(&cmd) {
                Some(data) => Ok(data.clone()),
                None => Err(SessionError::Server(ServerFailure {
                    message: "нет такой команды".to_string(),
                    code: None,
                })),
            }
        })
    }
}

fn tools_with(entries: &[(&str, Value)]) -> (McpTools, std::sync::Arc<FakeSession>) {
    let session = std::sync::Arc::new(FakeSession::new(entries));
    let gateway: std::sync::Arc<dyn CommandGateway> = session.clone();
    (McpTools::new(gateway), session)
}

fn catalog() -> Value {
    json!({
        "serviceStart": {
            "command": "serviceStart",
            "description": "Start a service",
            "level": 2,
            "rules": { "service": { "type": "string", "require": true, "description": "id" } },
            "return": { "type": "object" }
        },
        "apiKeyAuth": { "command": "apiKeyAuth", "description": "internal", "level": 0, "rules": {} },
        "commandsList": { "command": "commandsList", "level": 1, "rules": {} }
    })
}

fn submaster() -> Value {
    json!({
        "serviceDeviceAction": { "command": "serviceDeviceAction", "description": "Calling a device action", "level": 2, "rules": { "service": { "type": "string", "require": true } } },
        "deviceStop": { "command": "deviceStop", "short": "Stop device", "level": 1, "rules": {} }
    })
}

#[tokio::test]
async fn lists_commands_without_hidden() {
    let (tools, _session) = tools_with(&[("commandsList", catalog())]);
    let result = tools.list_commands().await.expect("список команд");
    assert_eq!(result["captions"], json!(["name", "description", "level"]));
    assert_eq!(result["count"], json!(1));
    assert_eq!(
        result["rows"],
        json!([["serviceStart", "Start a service", 2]])
    );
}

#[tokio::test]
async fn executes_visible_command() {
    let (tools, session) = tools_with(&[("serviceStart", json!({ "ok": true }))]);
    let out = tools
        .command_execute("serviceStart", json!({ "service": "x" }))
        .await
        .expect("выполнение");
    assert_eq!(out, json!({ "ok": true }));
    assert_eq!(
        session.calls(),
        vec![("serviceStart".to_string(), json!({ "service": "x" }))]
    );
}

#[tokio::test]
async fn rejects_hidden_commands() {
    let (tools, _session) = tools_with(&[("commandsList", catalog())]);
    let execute = tools.command_execute("structureUpdate", json!({})).await;
    assert!(execute
        .unwrap_err()
        .to_string()
        .contains("недоступна через MCP"));
    let info = tools.command_info("commandsList").await;
    assert!(info.unwrap_err().to_string().contains("недоступна через MCP"));
    assert!(is_hidden("channelJoin"));
}

#[tokio::test]
async fn command_info_builds_card() {
    let (tools, _session) = tools_with(&[("commandsList", catalog())]);
    let card = tools.command_info("serviceStart").await.expect("карточка");
    assert_eq!(card["n"], json!("serviceStart"));
    assert_eq!(card["d"], json!("Start a service"));
    assert_eq!(card["lvl"], json!(2));
    assert_eq!(
        card["params"]["rows"][0],
        json!(["service", "string", true, "id", null])
    );
    assert_eq!(card["return"], json!({ "t": "object" }));
}

#[tokio::test]
async fn propagates_session_errors() {
    let (tools, _session) = tools_with(&[]);
    let error = tools.command_execute("nope", json!({})).await.unwrap_err();
    assert_eq!(error.to_string(), "нет такой команды");
}

#[tokio::test]
async fn compacts_service_catalog() {
    let (tools, _session) = tools_with(&[("serviceCommandsList", submaster())]);
    let result = tools
        .command_execute("serviceCommandsList", json!({ "service": "x" }))
        .await
        .expect("каталог сервиса");
    assert_eq!(result["captions"], json!(["name", "description", "level"]));
    assert_eq!(
        result["rows"],
        json!([
            ["deviceStop", "Stop device", 1],
            ["serviceDeviceAction", "Calling a device action", 2]
        ])
    );
    assert_eq!(result["count"], json!(2));
}

#[tokio::test]
async fn service_command_info_from_catalog() {
    let (tools, session) = tools_with(&[("serviceCommandsList", submaster())]);
    let card = tools
        .command_execute("serviceCommandInfo", json!({ "service": "x", "command": "serviceDeviceAction" }))
        .await
        .expect("карточка сервиса");
    assert_eq!(card["n"], json!("serviceDeviceAction"));
    assert_eq!(card["params"]["rows"][0][0], json!("service"));
    assert_eq!(
        session.calls(),
        vec![("serviceCommandsList".to_string(), json!({ "service": "x" }))]
    );

    let error = tools
        .command_execute("serviceCommandInfo", json!({ "service": "x", "command": "zzz" }))
        .await
        .unwrap_err();
    assert!(error.to_string().contains("не найдена в сервисе"));
}

#[tokio::test]
async fn empty_name_is_rejected() {
    let (tools, _session) = tools_with(&[]);
    let error = tools.command_execute("", json!({})).await.unwrap_err();
    assert_eq!(
        error.to_string(),
        "Не указано имя команды (see commands_list)"
    );
}
