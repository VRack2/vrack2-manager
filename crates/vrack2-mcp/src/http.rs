//! HTTP-обвязка MCP: POST /mcp обслуживает JSON-RPC (`McpRpc`), GET и DELETE
//! отклоняются — сервер stateless, сессий не ведёт. Бearer-токен проверяется
//! тем же порядком, что middleware в эталоне. Порт обвязки `mcp-server.js`
//! c express на axum.

use std::sync::Arc;

use axum::body::Bytes;
use axum::extract::State;
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use axum::{Json, Router};
use serde_json::{json, Value};
use tokio::net::TcpListener;
use tokio::task::JoinHandle;

use crate::error::McpError;
use crate::host_guard::HostGuard;
use crate::rpc::{McpRpc, RpcReply};
use crate::server::McpServer;
use crate::settings::McpSettings;

const MAX_BODY_BYTES: usize = 1024 * 1024;

#[derive(Clone)]
struct AppState {
    server: Arc<McpServer>,
    token: String,
    guard: HostGuard,
}

pub struct McpHttp;

impl McpHttp {
    /// Поднимает сервер на адресе из настроек и возвращает задачу, снятие
    /// которой (abort) останавливает слушателя, и реальный адрес — с портом 0
    /// это временный порт, нужный тестам.
    pub async fn listen(
        server: Arc<McpServer>,
        settings: &McpSettings,
    ) -> Result<(JoinHandle<()>, std::net::SocketAddr), McpError> {
        // Пустой host в Node слушает все интерфейсы — то же даёт 0.0.0.0.
        let host = settings.bind_host().to_string();
        let mut addrs = tokio::net::lookup_host((host.as_str(), settings.port))
            .await
            .map_err(|error| {
                McpError::new(format!("listen {host}:{}: {error}", settings.port))
            })?;
        let addr = addrs.next().ok_or_else(|| {
            McpError::new(format!("listen {host}:{}: address not found", settings.port))
        })?;
        let listener = TcpListener::bind(addr)
            .await
            .map_err(|error| McpError::new(format!("listen {addr}: {error}")))?;
        let addr = listener
            .local_addr()
            .map_err(|error| McpError::new(error.to_string()))?;

        let state = AppState {
            server,
            token: settings.token.clone(),
            guard: HostGuard::new(&settings.host),
        };
        let app = Router::new()
            .route(
                "/mcp",
                post(handle_post)
                    .get(handle_get)
                    .delete(handle_delete),
            )
            .layer(axum::extract::DefaultBodyLimit::max(MAX_BODY_BYTES))
            .with_state(state);

        let handle = tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });
        Ok((handle, addr))
    }
}

fn unauthorized() -> Response {
    (
        StatusCode::UNAUTHORIZED,
        Json(json!({ "error": "Unauthorized" })),
    )
        .into_response()
}

fn forbidden() -> Response {
    (
        StatusCode::FORBIDDEN,
        Json(json!({ "error": "Forbidden host" })),
    )
        .into_response()
}

fn stateless(message: &'static str) -> Response {
    (StatusCode::METHOD_NOT_ALLOWED, Json(json!({ "error": message }))).into_response()
}

async fn handle_post(
    State(state): State<AppState>,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    if !state.guard.accepts(
        headers.get(header::HOST).and_then(|value| value.to_str().ok()),
        headers.get(header::ORIGIN).and_then(|value| value.to_str().ok()),
    ) {
        return forbidden();
    }
    if !state.token.is_empty() {
        let provided = headers
            .get(header::AUTHORIZATION)
            .and_then(|value| value.to_str().ok())
            .unwrap_or("");
        if provided != format!("Bearer {}", state.token) {
            return unauthorized();
        }
    }
    let parsed: Option<Value> = if body.is_empty() {
        None
    } else {
        serde_json::from_slice(&body).ok()
    };
    let reply = McpRpc::handle(state.server.as_ref(), parsed).await;
    respond(reply)
}

async fn handle_get() -> Response {
    stateless("Stateless MCP server: use POST /mcp")
}

async fn handle_delete() -> Response {
    stateless("Stateless MCP server: sessions are not supported")
}

fn respond(reply: RpcReply) -> Response {
    match reply.body {
        Some(body) => (
            StatusCode::from_u16(reply.status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR),
            Json(body),
        )
            .into_response(),
        None => StatusCode::from_u16(reply.status)
            .unwrap_or(StatusCode::ACCEPTED)
            .into_response(),
    }
}
