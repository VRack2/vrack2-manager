//! Приведение `Value` к JS-семантике: truthiness и `String(v)`/`${v}`.
//! Порт поведений Node, от которых зависят тексты ошибок и нормализация.

use serde_json::{Map, Value};

pub fn truthy(value: Option<&Value>) -> bool {
    match value {
        None | Some(Value::Null) | Some(Value::Bool(false)) => false,
        Some(Value::Bool(true)) => true,
        Some(Value::Number(number)) => match number.as_f64() {
            Some(number) => number != 0.0 && !number.is_nan(),
            None => true,
        },
        Some(Value::String(text)) => !text.is_empty(),
        Some(_) => true,
    }
}

/// Строковое значение поля: `v || ''` в JS оставляет только непустые строки.
pub fn text(value: Option<&Value>) -> String {
    value
        .and_then(Value::as_str)
        .filter(|text| !text.is_empty())
        .unwrap_or("")
        .to_string()
}

/// `String(v)` / `${v}`: строки как есть, числа/булевы — литералом,
/// `null` — «null», отсутствующее — «undefined», остальное — JSON.
pub fn string_of(value: Option<&Value>) -> String {
    match value {
        None => "undefined".to_string(),
        Some(Value::Null) => "null".to_string(),
        Some(Value::String(text)) => text.clone(),
        Some(Value::Number(number)) => number.to_string(),
        Some(Value::Bool(flag)) => flag.to_string(),
        Some(other) => serde_json::to_string(other).unwrap_or_default(),
    }
}

/// Достаёт правила из описания параметра/правила (`rules` — массив или пусто).
pub fn rules(value: Option<&Value>) -> Vec<Value> {
    match value {
        Some(Value::Object(object)) => match object.get("rules") {
            Some(Value::Array(items)) => items.clone(),
            _ => Vec::new(),
        },
        _ => Vec::new(),
    }
}

/// Ключи объекта в исходном порядке без гарантии сортировки — как `Object.keys`.
pub fn keys(object: Option<&Value>) -> Vec<(String, Value)> {
    match object {
        Some(Value::Object(map)) => map
            .iter()
            .map(|(key, value)| (key.clone(), value.clone()))
            .collect(),
        _ => Vec::new(),
    }
}

pub fn object(items: Vec<(String, Value)>) -> Value {
    let mut map = Map::new();
    for (key, value) in items {
        map.insert(key, value);
    }
    Value::Object(map)
}
