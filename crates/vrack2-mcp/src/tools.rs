//! Логика трёх MCP-инструментов: `commands_list` (таблица команд текущей
//! связи), `command_info` (компактная карточка команды) и `command_execute`
//! (прямое выполнение текущим подключением и ключом). Все команды идут через
//! SessionManager — ту же живую связь, что и весь интерфейс; валидацию
//! параметров и уровень доступа обеспечивает Master платформы.

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

use serde_json::{json, Map, Value};
use vrack2_session::{SessionError, SessionManager};

use crate::coerce;
use crate::error::McpError;

/// Внутренние команды платформы: скрыты из каталога и отклоняются при
/// выполнении (тот же набор, что в эталонном Mcp).
pub const HIDDEN_COMMANDS: &[&str] = &[
    "apiKeyAuth",
    "apiPrivateAuth",
    "channelJoin",
    "channelLeave",
    "structureUpdate",
    "commandsList",
];

pub fn is_hidden(name: &str) -> bool {
    HIDDEN_COMMANDS.contains(&name)
}

/// Источник платформенных команд — та же живая сессия, что у UI.
/// Boxed-future вместо RPIT: трейт должен быть dyn-совместимым, чтобы
/// тесты подставляли фейк вместо настоящего `SessionManager`.
pub trait CommandGateway: Send + Sync {
    fn command(
        &self,
        cmd: String,
        payload: Value,
    ) -> Pin<Box<dyn Future<Output = Result<Value, SessionError>> + Send + '_>>;
}

impl CommandGateway for SessionManager {
    fn command(
        &self,
        cmd: String,
        payload: Value,
    ) -> Pin<Box<dyn Future<Output = Result<Value, SessionError>> + Send + '_>> {
        Box::pin(async move { SessionManager::command(self, &cmd, payload).await })
    }
}

pub struct McpTools {
    session: Arc<dyn CommandGateway>,
}

impl McpTools {
    pub fn new(session: Arc<dyn CommandGateway>) -> Self {
        McpTools { session }
    }

    pub async fn exec(&self, command: &str, data: Value) -> Result<Value, McpError> {
        match self.session.command(command.to_string(), data).await {
            Ok(data) => Ok(data),
            Err(error) => {
                let message = error.to_string();
                if message.is_empty() {
                    Err(McpError::new(format!(
                        "Команда \"{command}\" не выполнена"
                    )))
                } else {
                    Err(McpError::new(message))
                }
            }
        }
    }

    pub async fn list_commands(&self) -> Result<Value, McpError> {
        let data = self.exec("commandsList", json!({})).await?;
        Ok(Self::table(&data, true))
    }

    pub async fn command_info(&self, name: &str) -> Result<Value, McpError> {
        if is_hidden(name) {
            return Err(Self::hidden_error(name));
        }
        let data = self.exec("commandsList", json!({})).await?;
        let raw = match data.get(name).filter(|raw| coerce::truthy(Some(raw))) {
            Some(raw) => raw.clone(),
            None => {
                let available = coerce::keys(Some(&data))
                    .into_iter()
                    .map(|(name, _)| name)
                    .filter(|name| !is_hidden(name))
                    .collect::<Vec<String>>();
                let mut available = available;
                available.sort();
                return Err(McpError::new(format!(
                    "Команда \"{name}\" не найдена. Доступны: {}",
                    available.join(", ")
                )));
            }
        };
        Ok(Self::command_card(name, &raw))
    }

    pub async fn command_execute(&self, name: &str, data: Value) -> Result<Value, McpError> {
        if name.is_empty() {
            return Err(McpError::new("Не указано имя команды (see commands_list)"));
        }
        if is_hidden(name) {
            return Err(Self::hidden_error(name));
        }
        // Как в эталонном Mcp: каталог подмастерья сервиса приходит огромной
        // сырой картой — компаким его в тот же формат, что и commands_list;
        // а карточка одной команды сервиса строится из этого каталога на лету.
        if name == "serviceCommandsList" {
            let catalog = self.exec(name, data).await?;
            return Ok(Self::table(&catalog, false));
        }
        if name == "serviceCommandInfo" {
            let mut query = Map::new();
            if let Some(service) = data.get("service").filter(|v| !v.is_null()) {
                query.insert("service".to_string(), service.clone());
            }
            let catalog = self.exec("serviceCommandsList", Value::Object(query)).await?;
            let command = coerce::string_of(data.get("command"));
            let raw = match catalog.get(&command).filter(|raw| coerce::truthy(Some(raw))) {
                Some(raw) => raw.clone(),
                None => {
                    return Err(McpError::new(format!(
                        "Команда \"{command}\" не найдена в сервисе \"{}\"",
                        coerce::string_of(data.get("service"))
                    )));
                }
            };
            return Ok(Self::command_card(&command, &raw));
        }
        let data = if data.is_null() { json!({}) } else { data };
        self.exec(name, data).await
    }

    fn hidden_error(name: &str) -> McpError {
        McpError::new(format!(
            "Команда \"{name}\" недоступна через MCP (внутренняя команда платформы)"
        ))
    }

    /// `{ count, captions, rows }` из сырой карты команд; `visible` — резать
    /// скрытые (для commandsList) или нет (для каталога сервиса).
    fn table(data: &Value, visible: bool) -> Value {
        let mut names = coerce::keys(Some(data))
            .into_iter()
            .map(|(name, _)| name)
            .filter(|name| !visible || !is_hidden(name))
            .collect::<Vec<String>>();
        names.sort();
        let rows: Vec<Value> = names
            .into_iter()
            .map(|name| {
                let raw = data.get(&name).cloned().unwrap_or(Value::Null);
                let description = Self::describe(&raw);
                json!([name, description, raw.get("level").cloned().unwrap_or(Value::Null)])
            })
            .collect();
        json!({
            "count": rows.len(),
            "captions": ["name", "description", "level"],
            "rows": rows,
        })
    }

    fn describe(raw: &Value) -> String {
        let description = coerce::text(raw.get("description"));
        if description.is_empty() {
            coerce::text(raw.get("short"))
        } else {
            description
        }
    }

    // --- Компакция карточек команд — как в эталонном vrack2-mcp ---

    fn param_type(p: &Value) -> String {
        let mut t = coerce::text(p.get("type"));
        if t.is_empty() {
            t = "any".to_string();
        }
        for rule in coerce::rules(Some(p)) {
            if rule.get("name").and_then(Value::as_str) == Some("maxLength")
                && coerce::truthy(rule.get("args"))
            {
                t = format!("{}({})", t, coerce::string_of(rule.get("args")));
            }
        }
        t
    }

    fn compact_rule(rule: &Value) -> Value {
        let mut out = Map::new();
        if coerce::truthy(rule.get("type")) {
            out.insert("t".to_string(), rule.get("type").cloned().unwrap_or(Value::Null));
        }
        if coerce::truthy(rule.get("description")) {
            out.insert(
                "d".to_string(),
                rule.get("description").cloned().unwrap_or(Value::Null),
            );
        }
        if let Some(default) = rule.get("default") {
            out.insert("def".to_string(), default.clone());
        }
        let mut rows: Vec<Value> = Vec::new();
        for rule_item in coerce::rules(Some(rule)) {
            let name = rule_item.get("name").and_then(Value::as_str).unwrap_or("");
            if name == "fields" {
                if !matches!(rule_item.get("args"), Some(Value::Object(_))) {
                    continue;
                }
                for (field_name, field) in coerce::keys(rule_item.get("args")) {
                    let fr = match &field {
                        Value::Object(object) => match object.get("rule") {
                            Some(Value::Object(_)) => field.get("rule").cloned().unwrap(),
                            _ => field.clone(),
                        },
                        _ => continue,
                    };
                    if !matches!(fr, Value::Object(_)) || !coerce::truthy(fr.get("type")) {
                        continue;
                    }
                    let nested = coerce::rules(Some(&fr)).into_iter().any(|cr| {
                        matches!(
                            cr.get("name").and_then(Value::as_str),
                            Some("fields") | Some("contain")
                        )
                    });
                    rows.push(json!([
                        field_name,
                        fr.get("type").cloned().unwrap_or(Value::Null),
                        coerce::text(fr.get("description")),
                        if nested { Self::compact_rule(&fr) } else { Value::Null },
                    ]));
                }
                if !rows.is_empty() {
                    out.insert(
                        "captions".to_string(),
                        json!(["field", "type", "description", "detail"]),
                    );
                    out.insert("rows".to_string(), Value::Array(rows.clone()));
                }
            } else if name == "contain" {
                if let Some(sub) = rule_item
                    .get("args")
                    .filter(|args| coerce::truthy(Some(args)))
                    .and_then(|args| args.get("rule"))
                    .filter(|sub| coerce::truthy(Some(sub)))
                {
                    out.insert("item".to_string(), Self::compact_rule(sub));
                }
            }
        }
        Value::Object(out)
    }

    fn command_card(name: &str, raw: &Value) -> Value {
        let cmd = raw.clone();
        let rules = match cmd.get("rules") {
            Some(Value::Object(_)) => cmd.get("rules").cloned().unwrap(),
            _ => json!({}),
        };
        let rows: Vec<Value> = coerce::keys(Some(&rules))
            .into_iter()
            .map(|(pname, p)| {
                let mut description = coerce::text(p.get("description"));
                if let Some(default) = p.get("default") {
                    let marker = format!(
                        "default: {}",
                        serde_json::to_string(default).unwrap_or_default()
                    );
                    description = if description.is_empty() {
                        marker
                    } else {
                        format!("{description} ({marker})")
                    };
                }
                let example = match p.get("example") {
                    Some(Value::Null) | None => Value::Null,
                    Some(Value::String(text)) if text.is_empty() => Value::Null,
                    Some(example) => example.clone(),
                };
                json!([
                    pname,
                    Self::param_type(&p),
                    coerce::truthy(p.get("require")),
                    description,
                    example,
                ])
            })
            .collect();
        let command_name = {
            let described = coerce::text(cmd.get("command"));
            if described.is_empty() {
                name.to_string()
            } else {
                described
            }
        };
        let description = {
            let described = coerce::text(cmd.get("description"));
            if described.is_empty() {
                coerce::text(cmd.get("short"))
            } else {
                described
            }
        };
        let mut card = Map::new();
        card.insert("n".to_string(), Value::String(command_name));
        card.insert("d".to_string(), Value::String(description));
        card.insert(
            "lvl".to_string(),
            cmd.get("level").cloned().unwrap_or(Value::Null),
        );
        card.insert("owner".to_string(), Value::String(coerce::text(cmd.get("owner"))));
        card.insert(
            "params".to_string(),
            json!({
                "captions": ["name", "type", "required", "description", "example"],
                "rows": rows,
            }),
        );
        if coerce::truthy(cmd.get("return")) {
            card.insert(
                "return".to_string(),
                Self::compact_rule(&cmd.get("return").cloned().unwrap()),
            );
        }
        Value::Object(card)
    }
}
