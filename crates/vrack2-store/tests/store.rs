//! Поведение стора и каталога данных — те же ожидания, что у
//! `connections-store.test.js`, чтобы миграция на Rust не меняла файл.

use serde_json::{json, Value};
use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};
use vrack2_store::app_paths::CONNECTIONS_FILE;
use vrack2_store::{AppPaths, ConnectionsStore, StoreError};

fn temp(tag: &str) -> PathBuf {
    use std::sync::atomic::{AtomicU32, Ordering};
    static SEQ: AtomicU32 = AtomicU32::new(0);
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let dir = std::env::temp_dir().join(format!(
        "v2{tag}-{nanos}-{}-{}",
        std::process::id(),
        SEQ.fetch_add(1, Ordering::Relaxed)
    ));
    fs::create_dir_all(&dir).expect("temp dir");
    dir
}

fn store_in(dir: &Path) -> ConnectionsStore {
    ConnectionsStore::new(AppPaths::new(dir.to_path_buf()))
}

#[test]
fn adds_a_connection_and_persists_it() {
    let dir = temp("store");
    let store = store_in(&dir);
    let item = store
        .add(&json!({ "name": "A", "address": "ws://a", "secret": "s" }))
        .expect("add");
    let id = item.get("id").and_then(Value::as_str).unwrap();
    assert_eq!(id.len(), 12);
    let list = store.list();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0]["name"], "A");
    assert!(dir.join(CONNECTIONS_FILE).is_file());

    let again = store
        .add(&json!({ "id": "caller-supplied", "name": "B", "address": "ws://b", "secret": "s" }))
        .expect("add");
    assert_ne!(
        again.get("id").and_then(Value::as_str).unwrap(),
        "caller-supplied",
        "add выдаёт новый id, как в эталоне"
    );
    fs::remove_dir_all(dir).ok();
}

#[test]
fn normalizes_values_and_strips_unknown_fields() {
    let dir = temp("store");
    let store = store_in(&dir);
    let item = store
        .add(&json!({ "name": "  A  ", "address": "ws://a", "secret": "s", "hack": "x" }))
        .expect("add");
    let object = item.as_object().expect("object");
    assert_eq!(object["name"], "A");
    assert!(!object.contains_key("hack"));
    assert_eq!(object["private"], "");
    fs::remove_dir_all(dir).ok();
}

#[test]
fn removes_by_id_and_returns_the_new_count() {
    let dir = temp("store");
    let store = store_in(&dir);
    let a = store.add(&json!({ "name": "A", "address": "ws://a", "secret": "s" })).expect("a");
    let b = store.add(&json!({ "name": "B", "address": "ws://b", "secret": "s" })).expect("b");
    assert_eq!(
        store.remove(a["id"].as_str().unwrap()).expect("remove"),
        1
    );
    let list = store.list();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0]["id"], b["id"]);
    fs::remove_dir_all(dir).ok();
}

#[test]
fn update_preserves_other_fields_and_reports_a_missing_id() {
    let dir = temp("store");
    let store = store_in(&dir);
    let a = store.add(&json!({ "name": "A", "address": "ws://a", "secret": "s" })).expect("a");
    let updated = store
        .update(&json!({ "id": a["id"], "name": "A2" }))
        .expect("update");
    assert_eq!(updated["name"], "A2");
    assert_eq!(updated["address"], "ws://a");
    assert_eq!(updated["secret"], "s");

    let err = store
        .update(&json!({ "id": "nope", "name": "X" }))
        .expect_err("missing id");
    assert_eq!(err.to_string(), "Подключение не найдено: nope");
    fs::remove_dir_all(dir).ok();
}

#[test]
fn import_merges_by_id_and_replaces_records_wholly() {
    let dir = temp("store");
    let store = store_in(&dir);
    let a = store
        .add(&json!({ "name": "A", "address": "ws://a", "secret": "s", "description": "keep" }))
        .expect("a");

    let total = store
        .import_from(&json!([
            { "id": a["id"], "name": "A-updated", "address": "ws://a2", "secret": "s" },
            { "name": "C", "address": "ws://c", "secret": "s" }
        ]))
        .expect("import");
    assert_eq!(total, 2);

    let list = store.list();
    assert_eq!(list[0]["id"], a["id"], "обновлённая запись остаётся на своём месте");
    assert_eq!(list[0]["name"], "A-updated");
    assert_eq!(
        list[0]["description"], "",
        "импорт заменяет запись целиком — description из импорта не пришёл"
    );
    assert_eq!(list[1]["name"], "C");

    assert!(matches!(
        store.import_from(&json!({ "nope": 1 })).expect_err("not an array"),
        StoreError::NotAnArray
    ));
    fs::remove_dir_all(dir).ok();
}

#[test]
fn a_missing_or_broken_file_reads_as_an_empty_list() {
    let dir = temp("store");
    let store = store_in(&dir);
    assert!(store.list().is_empty());
    fs::write(dir.join(CONNECTIONS_FILE), "{ не json").expect("write junk");
    assert!(store.list().is_empty());
    fs::remove_dir_all(dir).ok();
}

fn support(home: &Path, dir: &str) -> PathBuf {
    home.join("Library").join("Application Support").join(dir)
}

fn home_with(dirs: &[&str]) -> PathBuf {
    let home = temp("home");
    for dir in dirs {
        let full = support(&home, dir);
        fs::create_dir_all(&full).expect("support dir");
        fs::write(full.join(CONNECTIONS_FILE), "[]").expect("marker");
    }
    home
}

fn no_env(_: &str) -> Option<OsString> {
    None
}

#[test]
fn paths_prefer_the_directory_that_already_has_data() {
    let home = home_with(&["V2 Manager"]);
    assert_eq!(
        AppPaths::resolve_with(None, no_env, &home, "macos"),
        support(&home, "V2 Manager")
    );

    let assigned = support(&home, "dev.vrack2.manager");
    fs::create_dir_all(&assigned).expect("assigned dir");
    fs::write(assigned.join(CONNECTIONS_FILE), "[]").expect("marker");
    assert_eq!(
        AppPaths::resolve_with(Some(&assigned), no_env, &home, "macos"),
        assigned
    );
    fs::remove_dir_all(home).ok();
}

#[test]
fn paths_fall_back_to_the_assigned_or_own_directory_without_data() {
    let home = home_with(&[]);
    assert_eq!(
        AppPaths::resolve_with(None, no_env, &home, "macos"),
        support(&home, "vrack2-manager")
    );
    let assigned = support(&home, "dev.vrack2.manager");
    assert_eq!(
        AppPaths::resolve_with(Some(&assigned), no_env, &home, "macos"),
        assigned,
        "если данных нет нигде — берётся назначенный каталог"
    );
    fs::remove_dir_all(home).ok();
}
