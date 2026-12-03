//! Кольцевой журнал обмена MCP-сервера: одна запись на каждый вызов
//! инструмента (имя, аргументы, статус, краткий итог). Старые вытесняются
//! новыми. Порт `mcp-journal.js`.

use std::collections::VecDeque;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::{Map, Value};

pub const MAX_ENTRIES: usize = 500;
pub const MAX_SUMMARY_CHARS: usize = 800;

#[derive(Debug, Default)]
pub struct McpJournal {
    max: usize,
    next_id: AtomicU64,
    items: Mutex<VecDeque<Value>>,
}

impl McpJournal {
    pub fn new() -> Self {
        McpJournal {
            max: MAX_ENTRIES,
            next_id: AtomicU64::new(1),
            items: Mutex::new(VecDeque::new()),
        }
    }

    pub fn with_max(max: usize) -> Self {
        McpJournal {
            max: max.max(1),
            next_id: AtomicU64::new(1),
            items: Mutex::new(VecDeque::new()),
        }
    }

    pub fn add(
        &self,
        tool: &str,
        args: Option<Value>,
        ok: bool,
        ms: Option<u64>,
        summary: &str,
    ) -> Value {
        let mut entry = Map::new();
        entry.insert("id".to_string(), Value::from(self.next_id.fetch_add(1, Ordering::Relaxed)));
        entry.insert("time".to_string(), Value::from(now_millis()));
        entry.insert("tool".to_string(), Value::String(tool.to_string()));
        entry.insert("args".to_string(), args.unwrap_or(Value::Null));
        entry.insert("ok".to_string(), Value::Bool(ok));
        entry.insert(
            "ms".to_string(),
            ms.map(Value::from).unwrap_or(Value::Null),
        );
        entry.insert(
            "summary".to_string(),
            Value::String(summary.chars().take(MAX_SUMMARY_CHARS).collect()),
        );
        let item = Value::Object(entry);
        let mut items = self.items.lock().expect("журнал MCP не должен паниковать");
        items.push_back(item.clone());
        while items.len() > self.max {
            items.pop_front();
        }
        item
    }

    /// Новые сверху — так удобнее читать в UI.
    pub fn entries(&self) -> Vec<Value> {
        let items = self.items.lock().expect("журнал MCP не должен паниковать");
        items.iter().rev().cloned().collect()
    }

    pub fn clear(&self) {
        self.items.lock().expect("журнал MCP не должен паниковать").clear();
    }
}

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|since| since.as_millis() as u64)
        .unwrap_or(0)
}
