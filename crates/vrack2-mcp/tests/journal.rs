// @file tests/journal.rs — кольцевой журнал вызовов MCP-инструментов.
use serde_json::json;
use vrack2_mcp::McpJournal;

#[test]
fn newest_first_with_ids_and_time() {
    let journal = McpJournal::new();
    journal.add("a", Some(json!({ "x": 1 })), true, Some(5), "done");
    journal.add("b", None, false, Some(9), "boom");
    let items = journal.entries();
    assert_eq!(items[0]["tool"], json!("b"));
    assert_eq!(items[1]["tool"], json!("a"));
    assert_eq!(items[0]["ok"], json!(false));
    assert_eq!(items[0]["summary"], json!("boom"));
    assert_eq!(items[0]["args"], json!(null));
    assert!(items[1]["id"].as_u64().unwrap() < items[0]["id"].as_u64().unwrap());
    assert!(items[0]["time"].as_u64().unwrap() > 0);
}

#[test]
fn ring_keeps_newest() {
    let journal = McpJournal::with_max(3);
    for i in 0..5 {
        journal.add(&format!("t{i}"), None, true, None, "");
    }
    let tools: Vec<String> = journal
        .entries()
        .into_iter()
        .map(|item| item["tool"].as_str().unwrap().to_string())
        .collect();
    assert_eq!(tools, ["t4", "t3", "t2"]);
}

#[test]
fn truncates_summary_to_800_chars() {
    let journal = McpJournal::new();
    let entry = journal.add("x", None, true, None, &"з".repeat(2000));
    assert_eq!(entry["summary"].as_str().unwrap().chars().count(), 800);
}

#[test]
fn clear_empties() {
    let journal = McpJournal::new();
    journal.add("a", None, true, None, "");
    journal.clear();
    assert!(journal.entries().is_empty());
}
