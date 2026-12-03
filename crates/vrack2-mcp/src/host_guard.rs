//! Защита MCP-эндпоинта от межсайтового доступа и DNS rebinding: Host и
//! Origin допустимы только loopback-именами, IP-литералами или явно
//! настроенным host. Литерал нельзя «перепривязать» DNS'ом, поэтому он
//! безопасен, а чужие доменные имена — нет.

use std::net::IpAddr;

#[derive(Clone)]
pub struct HostGuard {
    configured: String,
}

impl HostGuard {
    pub fn new(configured: &str) -> Self {
        HostGuard {
            configured: configured.trim().to_lowercase(),
        }
    }

    /// `true`, если запрос можно обслужить. Заголовков может не быть —
    /// их отсутствие безопасно (нативные MCP-клиенты их не шлют).
    pub fn accepts(&self, host: Option<&str>, origin: Option<&str>) -> bool {
        host.and_then(authority_host)
            .is_none_or(|name| self.allowed(&name))
            && origin
                .and_then(origin_host)
                .is_none_or(|name| self.allowed(&name))
    }

    fn allowed(&self, name: &str) -> bool {
        name == "localhost"
            || name == "127.0.0.1"
            || name == "::1"
            || (!self.configured.is_empty() && name == self.configured)
            || name.parse::<IpAddr>().is_ok()
    }
}

/// Host-заголовок → имя без порта (IPv6 в скобках).
fn authority_host(value: &str) -> Option<String> {
    let value = value.trim().to_lowercase();
    if value.is_empty() {
        return None;
    }
    if let Some(rest) = value.strip_prefix('[') {
        return rest.split(']').next().map(str::to_string);
    }
    match value.rsplit_once(':') {
        Some((name, port)) if port.chars().all(|c| c.is_ascii_digit()) && !name.is_empty() => {
            Some(name.to_string())
        }
        _ => Some(value),
    }
}

/// Origin (`scheme://host:port/...`) → имя без порта и userinfo.
fn origin_host(value: &str) -> Option<String> {
    let value = value.trim().to_lowercase();
    if value == "null" {
        return Some(value);
    }
    let rest = match value.split_once("://") {
        Some((_, rest)) => rest,
        None => return None,
    };
    let authority = rest.split('/').next().unwrap_or("");
    let authority = authority.rsplit('@').next().unwrap_or("");
    if let Some(rest) = authority.strip_prefix('[') {
        return rest.split(']').next().map(str::to_string);
    }
    match authority.rsplit_once(':') {
        Some((name, port)) if port.chars().all(|c| c.is_ascii_digit()) => Some(name.to_string()),
        _ => Some(authority.to_string()),
    }
}
