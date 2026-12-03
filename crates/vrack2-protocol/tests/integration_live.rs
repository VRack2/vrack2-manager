//! Живые проверки против настоящего мастера (`vrack2-service`).
//! Запуск: `cargo test -p vrack2-protocol --test integration_live -- --ignored`.
//! Переменные: `VRACK2_URL`, `VRACK2_KEY`, `VRACK2_LEGACY_KEY`, `VRACK2_LEGACY_PRIVATE`.

use serde_json::Value;
use std::env;
use vrack2_protocol::client::ClientError;
use vrack2_protocol::handshake::{AuthMode, HandshakeError};
use vrack2_protocol::VrackClient;

fn var(name: &str, default: &str) -> String {
    env::var(name).unwrap_or_else(|_| default.to_string())
}

#[tokio::test]
#[ignore]
async fn plain_key_authorizes_and_lists_commands() {
    let url = var("VRACK2_URL", "ws://127.0.0.1:4044");
    let key = var("VRACK2_KEY", "default");
    let client = VrackClient::connect(&url, &key, None)
        .await
        .expect("plain connect");

    assert!(client.is_connected());
    assert_eq!(client.mode(), AuthMode::Plain);
    assert!(client.client_id().is_number(), "server assigns clientId");
    assert!(client.level() < 1000, "key must carry a level");

    let list = client.command("commandsList", Value::Null).await.expect("commandsList");
    let count = match &list {
        Value::Array(items) => items.len(),
        Value::Object(map) => map.len(),
        other => panic!("commandsList вернул {other}"),
    };
    assert!(count > 0, "master has no commands");

    let again = client
        .command("commandsList", Value::Null)
        .await
        .expect("second commandsList");
    assert_eq!(again, list);

    client.close().await;
    assert!(!client.is_connected());
}

#[tokio::test]
#[ignore]
async fn legacy_cipher_key_round_trips_several_frames() {
    let url = var("VRACK2_URL", "ws://127.0.0.1:4044");
    let key = var("VRACK2_LEGACY_KEY", "");
    let private = var("VRACK2_LEGACY_PRIVATE", "");
    assert!(!key.is_empty() && !private.is_empty(), "set VRACK2_LEGACY_KEY and VRACK2_LEGACY_PRIVATE");

    let client = VrackClient::connect(&url, &key, Some(&private))
        .await
        .expect("cipher connect");
    assert_eq!(client.mode(), AuthMode::Legacy);
    assert!(client.level() < 1000);

    // Несколько подряд кадров: если счётчик seq разойдётся, метка не сойдётся.
    let first = client.command("commandsList", Value::Null).await.expect("frame 1");
    let second = client.command("commandsList", Value::Null).await.expect("frame 2");
    let third = client.command("commandsList", Value::Null).await.expect("frame 3");
    assert_eq!(first, second);
    assert_eq!(second, third);
    assert_ne!(first, Value::Null);

    client.close().await;
}

#[tokio::test]
#[ignore]
async fn a_wrong_key_is_refused_by_the_server() {
    let url = var("VRACK2_URL", "ws://127.0.0.1:4044");
    let err = VrackClient::connect(&url, "definitely-not-a-key", None)
        .await
        .expect_err("must be refused");
    match err {
        ClientError::Handshake(HandshakeError::Refused(failure)) => {
            assert!(!failure.message.is_empty(), "refusal must carry a reason");
        }
        other => panic!("expected a refusal, got {other:?}"),
    }
}
