//! Транспортный слой Model Context Protocol: разбор JSON-RPC сообщения из
//! POST /mcp и ответ по спецификации streamable HTTP. Сервер stateless —
//! сессий не ведёт, `initialize` обрабатывается так же, как остальные вызовы.

use std::future::Future;
use std::pin::Pin;

use serde_json::{json, Value};

pub const LATEST_PROTOCOL_VERSION: &str = "2025-06-18";

const SUPPORTED_PROTOCOL_VERSIONS: &[&str] = &["2025-06-18", "2025-03-26", "2024-11-05"];

const PARSE_ERROR: i64 = -32700;
const INVALID_REQUEST: i64 = -32600;
const METHOD_NOT_FOUND: i64 = -32601;
const INVALID_PARAMS: i64 = -32602;
const INTERNAL_ERROR: i64 = -32603;

/// Инструменты и информация о сервере — то, что MCP-слой показывает клиенту.
/// Boxed-future — трейт используется через `&dyn ToolHost`.
pub trait ToolHost: Send + Sync {
    fn server_info(&self) -> Value;

    fn tool_definitions(&self) -> Value;

    fn call_tool(
        &self,
        name: String,
        arguments: Option<Value>,
    ) -> Pin<Box<dyn Future<Output = Value> + Send + '_>>;
}

/// HTTP-ответ: `body == None` — 202 Accepted без тела (уведомления).
#[derive(Debug)]
pub struct RpcReply {
    pub status: u16,
    pub body: Option<Value>,
}

impl RpcReply {
    fn result(id: Value, result: Value) -> Self {
        RpcReply {
            status: 200,
            body: Some(json!({ "jsonrpc": "2.0", "id": id, "result": result })),
        }
    }

    fn failure(id: Value, code: i64, message: impl Into<String>) -> Self {
        RpcReply {
            status: 200,
            body: Some(json!({
                "jsonrpc": "2.0",
                "id": id,
                "error": { "code": code, "message": message.into() },
            })),
        }
    }

    fn accepted() -> Self {
        RpcReply {
            status: 202,
            body: None,
        }
    }

    pub fn parse_error() -> Self {
        RpcReply {
            status: 400,
            body: Some(json!({
                "jsonrpc": "2.0",
                "id": null,
                "error": { "code": PARSE_ERROR, "message": "Parse error" },
            })),
        }
    }

    pub fn internal_error(message: impl Into<String>) -> Self {
        RpcReply {
            status: 500,
            body: Some(json!({
                "jsonrpc": "2.0",
                "id": null,
                "error": { "code": INTERNAL_ERROR, "message": message.into() },
            })),
        }
    }
}

pub struct McpRpc;

impl McpRpc {
    /// Разбор разбора не тут: `parsed == None` означает нечитаемое тело.
    pub async fn handle(host: &dyn ToolHost, parsed: Option<Value>) -> RpcReply {
        let message = match parsed {
            Some(message) => message,
            None => return RpcReply::parse_error(),
        };
        if let Value::Array(items) = message {
            let mut replies: Vec<Value> = Vec::new();
            let mut any_ok = false;
            for item in items {
                let reply = Self::handle_one(host, item).await;
                if reply.status == 202 {
                    continue;
                }
                any_ok = true;
                if let Some(body) = reply.body {
                    replies.push(body);
                }
            }
            if !any_ok {
                return RpcReply::accepted();
            }
            return RpcReply {
                status: 200,
                body: Some(Value::Array(replies)),
            };
        }
        Self::handle_one(host, message).await
    }

    async fn handle_one(host: &dyn ToolHost, message: Value) -> RpcReply {
        let method = match message.get("method").and_then(Value::as_str) {
            Some(method) => method.to_string(),
            None => {
                return RpcReply::failure(
                    message.get("id").cloned().unwrap_or(Value::Null),
                    INVALID_REQUEST,
                    "Invalid message",
                )
            }
        };
        let id = match message.get("id") {
            Some(id) if !id.is_null() => Some(id.clone()),
            _ => None,
        };
        let params = message.get("params").cloned().unwrap_or(Value::Null);

        let Some(id) = id else {
            return RpcReply::accepted();
        };

        match method.as_str() {
            "initialize" => {
                let requested = params
                    .get("protocolVersion")
                    .and_then(Value::as_str)
                    .unwrap_or("");
                let protocol_version = if SUPPORTED_PROTOCOL_VERSIONS.contains(&requested) {
                    requested.to_string()
                } else {
                    LATEST_PROTOCOL_VERSION.to_string()
                };
                RpcReply::result(
                    id,
                    json!({
                        "protocolVersion": protocol_version,
                        "capabilities": { "tools": {} },
                        "serverInfo": host.server_info(),
                    }),
                )
            }
            "ping" => RpcReply::result(id, json!({})),
            "tools/list" => RpcReply::result(id, json!({ "tools": host.tool_definitions() })),
            "tools/call" => {
                let name = match params.get("name").and_then(Value::as_str) {
                    Some(name) => name.to_string(),
                    None => {
                        return RpcReply::failure(id, INVALID_PARAMS, "'name' must be a string")
                    }
                };
                let known = host
                    .tool_definitions()
                    .as_array()
                    .into_iter()
                    .flatten()
                    .any(|tool| tool.get("name").and_then(Value::as_str) == Some(name.as_str()));
                if !known {
                    return RpcReply::failure(id, INVALID_PARAMS, format!("Unknown tool: {name}"));
                }
                let result = host
                    .call_tool(name, params.get("arguments").cloned())
                    .await;
                RpcReply::result(id, result)
            }
            _ => RpcReply::failure(id, METHOD_NOT_FOUND, "Method not found"),
        }
    }
}

