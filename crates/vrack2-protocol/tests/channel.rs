//! Семантика счётчиков канала по эталону `VRackRemote.js`: `_pkgIndex` от 1000,
//! proof = req seq 1, дальнейшие запросы со 2, ответы с 1, сбой метки ломает канал.

use std::collections::HashSet;
use serde_json::{json, Value};
use vrack2_protocol::channel::{Channel, ChannelError, Dispatch};
use vrack2_protocol::frame::{decrypt_frame, encrypt_frame, Direction, FrameAad};

const EK: [u8; 32] = [7; 32];

fn server_frame(payload: &str, seq: u64) -> String {
    encrypt_frame(
        &EK,
        payload,
        Direction::Res,
        &FrameAad {
            client_id: json!(42),
            seq,
            session: json!("sess-1"),
        },
    )
    .expect("server frame")
}

fn cipher_channel() -> Channel {
    let mut ch = Channel::new();
    ch.open_cipher(EK, json!(42), json!("sess-1"));
    ch
}

#[test]
fn plain_requests_are_plain_json_and_pkg_index_starts_at_1000() {
    let mut ch = Channel::new();
    let first = ch
        .take_request("apiKeyAuth", json!({ "key": "k" }))
        .expect("plain request");
    assert_eq!(first.pkg_index, 1000);
    assert_eq!(first.seq, 0);
    let body: Value = serde_json::from_str(&first.wire).expect("plain json");
    assert_eq!(body["command"], "apiKeyAuth");
    assert_eq!(body["_pkgIndex"], 1000);
    assert_eq!(body["data"], json!({ "key": "k" }));

    let second = ch
        .take_request("systemInfo", Value::Null)
        .expect("plain request");
    assert_eq!(second.pkg_index, 1001);
}

#[test]
fn proof_frame_is_the_first_req_frame_with_verify_as_payload_and_session() {
    let frame = Channel::proof_frame(&EK, &json!("sess-1"), &json!(42)).expect("proof");
    let opened = decrypt_frame(
        &EK,
        &frame,
        Direction::Req,
        &FrameAad {
            client_id: json!(42),
            seq: 1,
            session: json!("sess-1"),
        },
    )
    .expect("proof decrypts");
    assert_eq!(opened, "sess-1");
}

#[test]
fn cipher_channel_numbers_requests_from_2_and_answers_from_1() {
    let mut ch = cipher_channel();
    let (req, res) = ch.seq_state();
    assert_eq!((req, res), (2, 1));

    let a = ch.take_request("commandsList", json!({})).expect("frame");
    let b = ch.take_request("systemInfo", json!({})).expect("frame");
    assert_eq!((a.seq, b.seq), (2, 3));

    for (out, expected_seq) in [(&a, 2u64), (&b, 3)] {
        let plain = decrypt_frame(
            &EK,
            &out.wire,
            Direction::Req,
            &FrameAad {
                client_id: json!(42),
                seq: expected_seq,
                session: json!("sess-1"),
            },
        )
        .expect("request decrypts");
        let body: Value = serde_json::from_str(&plain).expect("request json");
        assert_eq!(body["_pkgIndex"], out.pkg_index);
    }

    let first = ch
        .take_incoming(&server_frame(r#"{"result":"ok","_pkgIndex":1000,"resultData":[]}"#, 1))
        .expect("answer 1");
    assert_eq!(first["result"], "ok");
    ch.take_incoming(&server_frame(r#"{"result":"ok","_pkgIndex":1001}"#, 2))
        .expect("answer 2");
    let (req, res) = ch.seq_state();
    assert_eq!((req, res), (4, 3));
}

#[test]
fn a_bad_tag_is_reported_and_the_sequence_is_already_consumed() {
    let mut ch = cipher_channel();
    let skewed = server_frame(r#"{"result":"ok"}"#, 2);
    let err = ch
        .take_incoming(&skewed)
        .expect_err("server seq skew must fail");
    assert!(matches!(err, ChannelError::Frame(_)));
    let (_, res) = ch.seq_state();
    assert_eq!(res, 2);
    assert!(ch.is_cipher());
    ch.reset();
    assert!(!ch.is_cipher());
    let (req, res) = ch.seq_state();
    assert_eq!((req, res), (1, 1));
}

#[test]
fn classify_splits_responses_broadcasts_and_strays() {
    let mut pending = HashSet::new();
    pending.insert(1000u64);

    match Channel::classify(&json!({ "_pkgIndex": 1000, "result": "ok", "resultData": { "level": 3 } }), &pending) {
        Dispatch::Response {
            pkg_index,
            result: Ok(value),
        } => {
            assert_eq!(pkg_index, 1000);
            assert_eq!(value["resultData"]["level"], 3);
        }
        other => panic!("expected response, got {other:?}"),
    }

    match Channel::classify(
        &json!({ "_pkgIndex": 1000, "result": "error", "resultData": { "message": "Access denied" } }),
        &pending,
    ) {
        Dispatch::Response {
            pkg_index,
            result: Err(data),
        } => {
            assert_eq!(pkg_index, 1000);
            assert_eq!(data["message"], "Access denied");
        }
        other => panic!("expected error response, got {other:?}"),
    }

    match Channel::classify(&json!({ "command": "broadcast", "target": "serviceList", "data": [1, 2] }), &pending) {
        Dispatch::Broadcast { target, response } => {
            assert_eq!(target, "serviceList");
            assert_eq!(response["data"].as_array().expect("data").len(), 2);
        }
        other => panic!("expected broadcast, got {other:?}"),
    }

    match Channel::classify(&json!({ "_pkgIndex": 1234, "result": "ok" }), &pending) {
        Dispatch::Unmatched(_) => {}
        other => panic!("expected unmatched, got {other:?}"),
    }
}
