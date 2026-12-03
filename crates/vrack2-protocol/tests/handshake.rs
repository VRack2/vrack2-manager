//! Разбор `apiKeyAuth`: три ветки (plain / ecdh / legacy) и вывод ключа по
//! golden-фикстурам, плюс отказ сервера и требование приватного ключа.

use serde_json::{json, Value};
use std::fs;
use std::path::Path;
use vrack2_protocol::channel::Channel;
use vrack2_protocol::frame::{decrypt_frame, Direction, FrameAad};
use vrack2_protocol::handshake::{AuthMode, Handshake, HandshakeError};

fn fixture() -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/v2-crypto-vectors.json");
    let raw = fs::read_to_string(path).expect("golden vectors fixture");
    serde_json::from_str(&raw).expect("fixture is valid json")
}

#[test]
fn plain_key_keeps_the_channel_unencrypted() {
    let h = Handshake::from_auth_response(
        &json!({ "clientId": 7, "result": "ok", "resultData": { "level": 1 } }),
        None,
    )
    .expect("plain handshake");
    assert_eq!(h.mode, AuthMode::Plain);
    assert_eq!(h.level, 1);
    assert!(!h.is_cipher());
    assert_eq!(h.session, Value::Null);

    let mut ch = Channel::new();
    h.apply_to(&mut ch);
    assert!(!ch.is_cipher());
    let out = ch.take_request("systemInfo", json!({})).expect("plain req");
    let body: Value = serde_json::from_str(&out.wire).expect("plain json");
    assert_eq!(body["command"], "systemInfo");
}

#[test]
fn missing_level_means_no_commands() {
    let h = Handshake::from_auth_response(
        &json!({ "clientId": 7, "result": "ok", "resultData": {} }),
        None,
    )
    .expect("handshake");
    assert_eq!(h.level, 1000);
}

#[test]
fn verify_with_server_pub_uses_ecdh() {
    let keys = &fixture()["keys"];
    let h = Handshake::from_auth_response(
        &json!({
            "clientId": 4271,
            "result": "ok",
            "resultData": {
                "verify": "sess-7f3a9c",
                "serverPub": keys["bPublicPem"],
                "level": 2
            }
        }),
        keys["aPrivatePem"].as_str(),
    )
    .expect("ecdh handshake");
    assert_eq!(h.mode, AuthMode::Ecdh);
    assert_eq!(h.level, 2);
    assert_eq!(hex::encode(h.ek.expect("ek")), keys["ecdhKeyAHex"].as_str().unwrap());
}

#[test]
fn verify_without_server_pub_uses_the_shared_secret() {
    let keys = &fixture()["keys"];
    let secret = keys["legacySecret"].as_str().unwrap();
    let h = Handshake::from_auth_response(
        &json!({
            "clientId": 4271,
            "result": "ok",
            "resultData": { "verify": "sess-7f3a9c", "level": 3 }
        }),
        Some(secret),
    )
    .expect("legacy handshake");
    assert_eq!(h.mode, AuthMode::Legacy);
    assert_eq!(hex::encode(h.ek.expect("ek")), keys["legacyKeyHex"].as_str().unwrap());

    let proof = h.proof_frame().expect("proof frame");
    let opened = decrypt_frame(
        &h.ek.expect("ek"),
        &proof,
        Direction::Req,
        &FrameAad {
            client_id: json!(4271),
            seq: 1,
            session: json!("sess-7f3a9c"),
        },
    )
    .expect("proof decrypts");
    assert_eq!(opened, "sess-7f3a9c");

    let mut ch = Channel::new();
    h.apply_to(&mut ch);
    assert!(ch.is_cipher());
    assert_eq!(ch.seq_state(), (2, 1));
}

#[test]
fn verify_without_a_private_key_is_an_error() {
    let err = Handshake::from_auth_response(
        &json!({ "clientId": 1, "result": "ok", "resultData": { "verify": "v" } }),
        Some("   "),
    )
    .expect_err("needs a private key");
    assert!(matches!(err, HandshakeError::PrivateKeyRequired));
}

#[test]
fn server_refusal_carries_its_message() {
    let err = Handshake::from_auth_response(
        &json!({ "result": "error", "resultData": { "message": "Invalid API key" } }),
        None,
    )
    .expect_err("refused");
    assert_eq!(err.to_string(), "vrack2: сервер отклонил ключ: Invalid API key");
}
