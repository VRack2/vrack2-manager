//! Хранилище подключений: файл `connections.json` в каталоге данных.
//! Приватные ключи читаются только здесь — renderer их не видит целиком.
//! Порт `connections-store.js` (слияние только у `update`, `add` всегда даёт
//! новый id, импорт заменяет запись целиком).

use crate::app_paths::AppPaths;
use crate::connection::Connection;
use serde_json::{Map, Value};
use std::fs;
use std::path::PathBuf;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum StoreError {
    #[error("Подключение не найдено: {0}")]
    NotFound(String),

    #[error("Ожидался массив подключений")]
    NotAnArray,

    #[error("{0}")]
    Io(String),
}

impl From<std::io::Error> for StoreError {
    fn from(error: std::io::Error) -> Self {
        StoreError::Io(error.to_string())
    }
}

pub struct ConnectionsStore {
    paths: AppPaths,
}

impl ConnectionsStore {
    pub fn new(paths: AppPaths) -> Self {
        ConnectionsStore { paths }
    }

    pub fn file(&self) -> PathBuf {
        self.paths.connections_file()
    }

    /// Записи как в файле: неизвестные поля сохраняются, битый файл — пустой список.
    pub fn list(&self) -> Vec<Value> {
        match fs::read_to_string(self.file()) {
            Ok(text) => match serde_json::from_str::<Value>(&text) {
                Ok(Value::Array(items)) => items,
                _ => Vec::new(),
            },
            Err(_) => Vec::new(),
        }
    }

    pub fn get(&self, id: &str) -> Option<Value> {
        self.list()
            .into_iter()
            .find(|item| item.get("id").and_then(Value::as_str) == Some(id))
    }

    /// Нормализованная запись (как её увидит UI) по объекту из формы.
    pub fn record(value: &Value) -> Option<Connection> {
        Connection::from_value(value)
    }

    /// Добавляет подключение; id всегда выдаётся новый, как в эталоне.
    pub fn add(&self, input: &Value) -> Result<Value, StoreError> {
        let mut fields = object(input);
        fields.insert("id".to_string(), Value::String(Connection::new_id()));
        let item = Connection::normalized(&fields).to_value();
        let mut list = self.list();
        list.push(item.clone());
        self.save(&list)?;
        Ok(item)
    }

    /// Обновление по id: поля из `input` перекрывают существующие, остальные
    /// остаются как были.
    pub fn update(&self, input: &Value) -> Result<Value, StoreError> {
        let fields = object(input);
        let id = fields
            .get("id")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        let mut list = self.list();
        let position = list
            .iter()
            .position(|item| item.get("id").and_then(Value::as_str) == Some(id.as_str()))
            .ok_or_else(|| StoreError::NotFound(id.clone()))?;
        let existing = list[position].as_object().cloned().unwrap_or_default();
        let merged = merge(&existing, &fields);
        let item = Connection::normalized(&merged).to_value();
        list[position] = item.clone();
        self.save(&list)?;
        Ok(item)
    }

    pub fn remove(&self, id: &str) -> Result<usize, StoreError> {
        let kept: Vec<Value> = self
            .list()
            .into_iter()
            .filter(|item| item.get("id").and_then(Value::as_str) != Some(id))
            .collect();
        self.save(&kept)?;
        Ok(kept.len())
    }

    /// Слияние по id: существующие заменяются на месте, новые дописываются.
    pub fn import_from(&self, items: &Value) -> Result<usize, StoreError> {
        let Some(items) = items.as_array() else {
            return Err(StoreError::NotAnArray);
        };
        let mut merged = self.list();
        for incoming in items {
            let mut fields = object(incoming);
            let has_id = fields
                .get("id")
                .and_then(Value::as_str)
                .is_some_and(|id| !id.is_empty());
            if !has_id {
                fields.insert("id".to_string(), Value::String(Connection::new_id()));
            }
            let item = Connection::normalized(&fields).to_value();
            let id = item.get("id").and_then(Value::as_str).unwrap_or("").to_string();
            match merged
                .iter()
                .position(|item| item.get("id").and_then(Value::as_str) == Some(id.as_str()))
            {
                Some(at) => merged[at] = item,
                None => merged.push(item),
            }
        }
        self.save(&merged)?;
        Ok(merged.len())
    }

    pub fn export_to(&self) -> Vec<Value> {
        self.list()
    }

    fn save(&self, list: &[Value]) -> Result<(), StoreError> {
        self.paths.ensure()?;
        let text = serde_json::to_string_pretty(list)
            .map_err(|e| StoreError::Io(e.to_string()))?;
        fs::write(self.file(), text)?;
        Ok(())
    }
}

fn object(value: &Value) -> Map<String, Value> {
    value.as_object().cloned().unwrap_or_default()
}

fn merge(existing: &Map<String, Value>, incoming: &Map<String, Value>) -> Map<String, Value> {
    let mut merged = existing.clone();
    for (key, value) in incoming {
        merged.insert(key.clone(), value.clone());
    }
    merged
}
