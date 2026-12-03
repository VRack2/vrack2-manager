// @file tests/http.rs — HTTP-обвязка MCP на живом порту: токен, методы, journal-события.
use std::future::Future;
use std::path::PathBuf;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use vrack2_mcp::{
    CommandGateway, McpHttp, McpServer, McpSettings, McpSettingsStore, McpTools,
};
use vrack2_session::{EventSink, SessionError};
use vrack2_store::AppPaths;

struct CollectSink {
    sent: Mutex<Vec<(String, Value)>>,
}

impl EventSink for CollectSink {
    fn send(&self, channel: &str, payload: Value) {
        self.sent
            .lock()
            .expect("замок событий")
            .push((channel.to_string(), payload));
    }
}

impl CollectSink {
    fn events(&self, channel: &str, event: &str) -> Vec<Value> {
        self.sent
            .lock()
            .expect("замок событий")
            .iter()
            .filter(|(name, payload)| {
                name == channel && payload["event"].as_str() == Some(event)
            })
            .map(|(_, payload)| payload.clone())
            .collect()
    }
}

struct FakeGateway;

impl CommandGateway for FakeGateway {
    fn command(
        &self,
        cmd: String,
        _payload: Value,
    ) -> Pin<Box<dyn Future<Output = Result<Value, SessionError>> + Send + '_>> {
        Box::pin(async move {
            if cmd == "commandsList" {
                Ok(json!({
                    "serviceList": { "command": "serviceList", "description": "List services", "level": 1, "rules": {} }
                }))
            } else {
                Ok(json!({ "echo": cmd }))
            }
        })
    }
}

fn temp_dir(tag: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "v2mcp-http-{tag}-{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    std::fs::create_dir_all(&dir).expect("временный каталог");
    dir
}

async fn serve(token: &str) -> (std::net::SocketAddr, Arc<CollectSink>) {
    let sink = Arc::new(CollectSink {
        sent: Mutex::new(Vec::new()),
    });
    let server = Arc::new(McpServer::new(
        Arc::new(McpTools::new(Arc::new(FakeGateway))),
        Arc::new(McpSettingsStore::new(AppPaths::new(temp_dir(token)))),
        sink.clone() as Arc<dyn EventSink>,
        "0.0.1-test".to_string(),
    ));
    let settings = McpSettings {
        enabled: true,
        port: 0,
        host: "127.0.0.1".to_string(),
        token: token.to_string(),
    };
    // Задачу не ждём: снятие JoinHandle лишь отвязывает её, сервер жив.
    let (_handle, addr) = McpHttp::listen(server, &settings).await.expect("listen");
    (addr, sink)
}

async fn request(addr: std::net::SocketAddr, method: &str, body: &str, auth: Option<&str>) -> (u16, String) {
    let mut stream = TcpStream::connect(addr).await.expect("подключение");
    let auth_line = auth
        .map(|token| format!("Authorization: Bearer {token}\r\n"))
        .unwrap_or_default();
    let head = if body.is_empty() {
        format!("GET {method} HTTP/1.1\r\nHost: {addr}\r\nConnection: close\r\n\r\n")
    } else {
        format!(
            "POST /mcp HTTP/1.1\r\nHost: {addr}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n{auth_line}Connection: close\r\n\r\n{body}",
            body.len()
        )
    };
    stream.write_all(head.as_bytes()).await.expect("запрос");
    stream.flush().await.expect("flush");
    let mut raw = Vec::new();
    stream.read_to_end(&mut raw).await.expect("ответ");
    let text = String::from_utf8_lossy(&raw).into_owned();
    let (head, body) = text.split_once("\r\n\r\n").expect("HTTP-ответ");
    let status = head
        .lines()
        .next()
        .expect("стартовая строка")
        .split_whitespace()
        .nth(1)
        .expect("статус")
        .parse()
        .expect("числовой статус");
    (status, body.to_string())
}

#[tokio::test]
async fn token_guard_and_initialize() {
    let (addr, sink) = serve("sekret").await;
    let init = json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": { "protocolVersion": "2025-06-18" } }).to_string();

    let (status, body) = request(addr, "POST", &init, None).await;
    assert_eq!(status, 401);
    assert!(body.contains("Unauthorized"));

    let (status, _body) = request(addr, "POST", &init, Some("wrong")).await;
    assert_eq!(status, 401);

    let (status, body) = request(addr, "POST", &init, Some("sekret")).await;
    assert_eq!(status, 200);
    let parsed: Value = serde_json::from_str(&body).expect("json");
    assert_eq!(parsed["result"]["serverInfo"]["version"], json!("0.0.1-test"));

    let statuses = sink.events("mcp:event", "status");
    assert!(statuses.is_empty(), "сам listen не шлёт статус");
}

#[tokio::test]
async fn tools_call_writes_journal_event() {
    let (addr, sink) = serve("").await;
    let call = json!({
        "jsonrpc": "2.0", "id": 2, "method": "tools/call",
        "params": { "name": "commands_list", "arguments": {} }
    })
    .to_string();
    let (status, body) = request(addr, "POST", &call, None).await;
    assert_eq!(status, 200);
    let parsed: Value = serde_json::from_str(&body).expect("json");
    let text = parsed["result"]["content"][0]["text"].as_str().expect("текст");
    assert!(text.contains("serviceList"));
    assert!(parsed["result"].get("isError").is_none());

    let journal = sink.events("mcp:event", "journal");
    assert_eq!(journal.len(), 1);
    let entry = &journal[0]["payload"];
    assert_eq!(entry["tool"], json!("commands_list"));
    assert_eq!(entry["ok"], json!(true));
}

#[tokio::test]
async fn error_tool_call_marks_journal() {
    let (addr, sink) = serve("").await;
    let call = json!({
        "jsonrpc": "2.0", "id": 3, "method": "tools/call",
        "params": { "name": "command_info", "arguments": { "name": "structureUpdate" } }
    })
    .to_string();
    let (_, body) = request(addr, "POST", &call, None).await;
    let parsed: Value = serde_json::from_str(&body).expect("json");
    assert_eq!(parsed["result"]["isError"], json!(true));
    let journal = sink.events("mcp:event", "journal");
    assert_eq!(journal[0]["payload"]["ok"], json!(false));
}

#[tokio::test]
async fn tool_schemas_are_objects_for_sdk_clients() {
    // Клиенты SDK валидируют tools/list: у каждого inputSchema.type обязан
    // быть "object" — пустая `{}` роняет «Failed to get tools» на клиенте.
    let (addr, _sink) = serve("").await;
    let list = json!({ "jsonrpc": "2.0", "id": 9, "method": "tools/list" }).to_string();
    let (status, body) = request(addr, "POST", &list, None).await;
    assert_eq!(status, 200);
    let parsed: Value = serde_json::from_str(&body).expect("json");
    let tools = parsed["result"]["tools"].as_array().expect("tools").clone();
    assert_eq!(tools.len(), 3);
    for tool in tools {
        assert_eq!(tool["inputSchema"]["type"], json!("object"));
    }
}

#[tokio::test]
async fn get_is_rejected_and_bad_body_is_parse_error() {
    let (addr, _sink) = serve("").await;
    let (status, body) = request(addr, "/mcp", "", None).await;
    assert_eq!(status, 405);
    assert!(body.contains("use POST"));

    let (status, body) = request(addr, "POST", "{не json", None).await;
    assert_eq!(status, 400);
    assert!(body.contains("-32700"));
}

#[tokio::test]
async fn notification_is_accepted_without_body() {
    let (addr, _sink) = serve("").await;
    let note = json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }).to_string();
    let (status, body) = request(addr, "POST", &note, None).await;
    assert_eq!(status, 202);
    assert!(body.is_empty());
}
