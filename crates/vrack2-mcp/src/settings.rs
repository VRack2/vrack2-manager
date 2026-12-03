//! Настройки MCP-сервера (`<каталог данных>/mcp.json`): включён ли сервер,
//! порт, интерфейс привязки и Bearer-токен. Порт `mcp-settings-store.js`;
//! это настройки приложения, а не секрет подключения.

use std::fs;
use std::io;
use std::path::PathBuf;

use serde::Serialize;
use serde_json::Value;
use vrack2_store::AppPaths;

use crate::coerce;

pub const DEFAULT_PORT: u16 = 4405;
pub const DEFAULT_HOST: &str = "127.0.0.1";

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct McpSettings {
    pub enabled: bool,
    pub port: u16,
    pub host: String,
    pub token: String,
}

impl Default for McpSettings {
    fn default() -> Self {
        McpSettings {
            enabled: false,
            port: DEFAULT_PORT,
            host: DEFAULT_HOST.to_string(),
            token: String::new(),
        }
    }
}

impl McpSettings {
    /// Та же нормализация, что в эталоне: порт — целое 1..=65535 или дефолт,
    /// host — строка без пробелов (пустая остаётся пустой), token — строка.
    pub fn normalize(source: Option<&Value>) -> Self {
        let host = match source.and_then(|value| value.get("host")) {
            None => DEFAULT_HOST.to_string(),
            Some(value) => coerce::string_of(Some(value)).trim().to_string(),
        };
        McpSettings {
            enabled: coerce::truthy(source.and_then(|value| value.get("enabled"))),
            port: normalize_port(source.and_then(|value| value.get("port"))),
            host,
            // В эталоне token берётся через `??` — null приравнивается к пусто.
            token: match source.and_then(|value| value.get("token")) {
                None | Some(Value::Null) => String::new(),
                Some(value) => coerce::string_of(Some(value)),
            },
        }
    }

    /// Адрес bind: пустой host, как в Node, — все интерфейсы.
    pub fn bind_host(&self) -> &str {
        if self.host.trim().is_empty() {
            "0.0.0.0"
        } else {
            &self.host
        }
    }

    /// Host для endpoint-ссылки: пустой host показываем как loopback —
    /// курьёз эталона (статус «0.0.0.0», endpoint «127.0.0.1»).
    pub fn endpoint_host(&self) -> &str {
        if self.host.is_empty() {
            "127.0.0.1"
        } else {
            &self.host
        }
    }
}

fn normalize_port(value: Option<&Value>) -> u16 {
    let number = match value {
        Some(Value::Number(number)) => number.as_f64(),
        Some(Value::String(text)) => text.trim().parse::<f64>().ok(),
        _ => None,
    };
    match number {
        Some(number) if number.fract() == 0.0 && number > 0.0 && number <= 65535.0 => number as u16,
        _ => DEFAULT_PORT,
    }
}

pub struct McpSettingsStore {
    paths: AppPaths,
}

impl McpSettingsStore {
    pub fn new(paths: AppPaths) -> Self {
        McpSettingsStore { paths }
    }

    pub fn file(&self) -> PathBuf {
        self.paths.file("mcp.json")
    }

    pub fn get(&self) -> McpSettings {
        fs::read_to_string(self.file())
            .ok()
            .and_then(|text| serde_json::from_str(&text).ok())
            .map(|value| McpSettings::normalize(Some(&value)))
            .unwrap_or_default()
    }

    pub fn save(&self, next: Option<&Value>) -> io::Result<McpSettings> {
        let settings = McpSettings::normalize(next);
        let file = self.file();
        if let Some(parent) = file.parent() {
            fs::create_dir_all(parent)?;
        }
        let text = serde_json::to_string_pretty(&settings).unwrap_or_default();
        fs::write(&file, format!("{text}\n"))?;
        Ok(settings)
    }
}
