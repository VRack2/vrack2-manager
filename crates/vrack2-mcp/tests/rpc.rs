// @file tests/rpc.rs — разбор JSON-RPC без HTTP: initialize, tools, ошибки.
use std::future::Future;
use std::pin::Pin;
use std::sync::Mutex;

use serde_json::{json, Value};
use vrack2_mcp::{McpRpc, ToolHost};

struct FakeHost {
    calls: Mutex<Vec<(String, Option<Value>)>>,
}

impl FakeHost {
    fn new() -> Self {
        FakeHost {
            calls: Mutex::new(Vec::new()),
        }
    }
}

impl ToolHost for FakeHost {
    fn server_info(&self) -> Value {
        json!({ "name": "vrack2-manager", "version": "0.0.1" })
    }

    fn tool_definitions(&self) -> Value {
        json!([
            { "name": "commands_list", "inputSchema": {} },
            { "name": "command_info", "inputSchema": {} },
            { "name": "command_execute", "inputSchema": {} },
        ])
    }

    fn call_tool(
        &self,
        name: String,
        arguments: Option<Value>,
    ) -> Pin<Box<dyn Future<Output = Value> + Send + '_>> {
        Box::pin(async move {
            self.calls
                .lock()
                .expect("замок вызовов")
                .push((name, arguments));
            json!({ "content": [{ "type": "text", "text": "ok" }] })
        })
    }
}

#[tokio::test]
async fn initialize_echoes_supported_version() {
    let host = FakeHost::new();
    let reply = McpRpc::handle(
        &host,
        Some(json!({
            "jsonrpc": "2.0", "id": 1, "method": "initialize",
            "params": { "protocolVersion": "2025-03-26", "capabilities": {}, "clientInfo": { "name": "kilo", "version": "1" } }
        })),
    )
    .await;
    assert_eq!(reply.status, 200);
    let body = reply.body.expect("ответ initialize");
    assert_eq!(body["result"]["protocolVersion"], json!("2025-03-26"));
    assert_eq!(body["result"]["serverInfo"]["name"], json!("vrack2-manager"));
    assert!(body["result"]["capabilities"]["tools"].is_object());
}

#[tokio::test]
async fn initialize_downgrades_unknown_version() {
    let host = FakeHost::new();
    let reply = McpRpc::handle(
        &host,
        Some(json!({ "jsonrpc": "2.0", "id": 2, "method": "initialize", "params": { "protocolVersion": "1999-01-01" } })),
    )
    .await;
    assert_eq!(
        reply.body.unwrap()["result"]["protocolVersion"],
        json!("2025-06-18")
    );
}

#[tokio::test]
async fn ping_and_tools_list() {
    let host = FakeHost::new();
    let ping = McpRpc::handle(
        &host,
        Some(json!({ "jsonrpc": "2.0", "id": 3, "method": "ping" })),
    )
    .await;
    assert_eq!(ping.body.unwrap()["result"], json!({}));

    let list = McpRpc::handle(
        &host,
        Some(json!({ "jsonrpc": "2.0", "id": 4, "method": "tools/list" })),
    )
    .await;
    let tools = list.body.unwrap()["result"]["tools"].clone();
    assert_eq!(tools.as_array().expect("tools").len(), 3);
}

#[tokio::test]
async fn tools_call_dispatches_arguments() {
    let host = FakeHost::new();
    let reply = McpRpc::handle(
        &host,
        Some(json!({
            "jsonrpc": "2.0", "id": 5, "method": "tools/call",
            "params": { "name": "command_info", "arguments": { "name": "serviceList" } }
        })),
    )
    .await;
    assert_eq!(reply.status, 200);
    assert_eq!(reply.body.unwrap()["result"]["content"][0]["text"], json!("ok"));
    assert_eq!(
        *host.calls.lock().unwrap(),
        vec![(
            "command_info".to_string(),
            Some(json!({ "name": "serviceList" }))
        )]
    );
}

#[tokio::test]
async fn tools_call_validation_errors() {
    let host = FakeHost::new();
    let unknown = McpRpc::handle(
        &host,
        Some(json!({ "jsonrpc": "2.0", "id": 6, "method": "tools/call", "params": { "name": "nope" } })),
    )
    .await
    .body
    .expect("ответ");
    assert_eq!(unknown["error"]["code"], json!(-32602));
    assert_eq!(unknown["error"]["message"], json!("Unknown tool: nope"));

    let noname = McpRpc::handle(
        &host,
        Some(json!({ "jsonrpc": "2.0", "id": 7, "method": "tools/call", "params": {} })),
    )
    .await
    .body
    .expect("ответ");
    assert_eq!(noname["error"]["code"], json!(-32602));
}

#[tokio::test]
async fn notifications_get_accepted() {
    let host = FakeHost::new();
    let reply = McpRpc::handle(
        &host,
        Some(json!({ "jsonrpc": "2.0", "method": "notifications/initialized" })),
    )
    .await;
    assert_eq!(reply.status, 202);
    assert!(reply.body.is_none());
}

#[tokio::test]
async fn unknown_method_is_not_found() {
    let host = FakeHost::new();
    let reply = McpRpc::handle(
        &host,
        Some(json!({ "jsonrpc": "2.0", "id": 8, "method": "resources/list" })),
    )
    .await
    .body
    .expect("ответ");
    assert_eq!(reply["error"]["code"], json!(-32601));
}

#[tokio::test]
async fn unreadable_body_is_parse_error() {
    let host = FakeHost::new();
    let reply = McpRpc::handle(&host, None).await;
    assert_eq!(reply.status, 400);
    assert_eq!(reply.body.unwrap()["error"]["code"], json!(-32700));
}
