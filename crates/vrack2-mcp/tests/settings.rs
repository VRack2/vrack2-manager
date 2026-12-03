// @file tests/settings.rs — нормализация и хранение настроек MCP.
use std::path::PathBuf;

use serde_json::json;
use vrack2_mcp::{McpSettings, McpSettingsStore};
use vrack2_store::AppPaths;

fn temp_dir(tag: &str) -> PathBuf {
    use std::sync::atomic::{AtomicU32, Ordering};
    static SEQ: AtomicU32 = AtomicU32::new(0);
    let dir = std::env::temp_dir().join(format!(
        "v2mcp-{tag}-{}-{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos(),
        SEQ.fetch_add(1, Ordering::Relaxed)
    ));
    std::fs::create_dir_all(&dir).expect("временный каталог");
    dir
}

#[test]
fn defaults_without_file() {
    let store = McpSettingsStore::new(AppPaths::new(temp_dir("defaults")));
    let settings = store.get();
    assert!(!settings.enabled);
    assert_eq!(settings.port, 4405);
    assert_eq!(settings.host, "127.0.0.1");
    assert_eq!(settings.token, "");
}

#[test]
fn persists_and_reads_back() {
    let dir = temp_dir("roundtrip");
    let store = McpSettingsStore::new(AppPaths::new(dir.clone()));
    store
        .save(Some(&json!({ "enabled": true, "port": 5000, "host": "0.0.0.0", "token": "sekret" })))
        .expect("сохранение");
    let settings = store.get();
    assert!(settings.enabled);
    assert_eq!(settings.port, 5000);
    assert_eq!(settings.host, "0.0.0.0");
    assert_eq!(settings.token, "sekret");
    assert!(dir.join("mcp.json").is_file());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn coerces_bad_values() {
    let store = McpSettingsStore::new(AppPaths::new(temp_dir("coerce")));
    let saved = store
        .save(Some(&json!({ "enabled": 1, "port": 99999, "host": "  ", "token": null })))
        .expect("сохранение");
    assert!(saved.enabled);
    assert_eq!(saved.port, 4405);
    assert_eq!(saved.host, "");
    assert_eq!(saved.token, "");

    assert_eq!(McpSettings::normalize(Some(&json!({ "port": "5000" }))).port, 5000);
    assert_eq!(McpSettings::normalize(Some(&json!({ "port": 4405.5 }))).port, 4405);
    assert_eq!(McpSettings::normalize(Some(&json!({ "port": 0 }))).port, 4405);
    assert_eq!(McpSettings::normalize(Some(&json!(null))).host, "127.0.0.1");
    assert_eq!(McpSettings::normalize(None).host, "127.0.0.1");
}
