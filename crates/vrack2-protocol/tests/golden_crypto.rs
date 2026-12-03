//! Побайтовая сверка с эталонной реализацией (`vrack2-remote`): те же ключи
//! канала и вскрываемые кадры из `tests/fixtures/v2-crypto-vectors.json`.

use serde_json::Value;
use std::fs;
use std::path::Path;
use vrack2_protocol::frame::{decrypt_frame, encrypt_frame, Direction, FrameAad};
use vrack2_protocol::keys::{ecdh_channel_key, legacy_channel_key};

fn fixture() -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/v2-crypto-vectors.json");
    let raw = fs::read_to_string(path).expect("golden vectors fixture");
    serde_json::from_str(&raw).expect("fixture is valid json")
}

fn key32(hex_str: &str) -> [u8; 32] {
    hex::decode(hex_str)
        .expect("hex key")
        .as_slice()
        .try_into()
        .expect("32 byte key")
}

fn direction(value: &Value) -> Direction {
    match value.as_str().expect("dir") {
        "req" => Direction::Req,
        _ => Direction::Res,
    }
}

fn aad_of(case: &Value, seq: u64, client_id: Value) -> FrameAad {
    FrameAad {
        client_id,
        seq,
        session: case["session"].clone(),
    }
}

#[test]
fn derives_the_same_channel_keys_as_the_reference() {
    let keys = &fixture()["keys"];
    let ecdh = ecdh_channel_key(
        keys["aPrivatePem"].as_str().unwrap(),
        keys["bPublicPem"].as_str().unwrap(),
    )
    .expect("ecdh key");
    assert_eq!(hex::encode(ecdh), keys["ecdhKeyAHex"].as_str().unwrap());

    let reverse = ecdh_channel_key(
        keys["bPrivatePem"].as_str().unwrap(),
        keys["aPublicPem"].as_str().unwrap(),
    )
    .expect("ecdh key from the other side");
    assert_eq!(hex::encode(reverse), keys["ecdhKeyBHex"].as_str().unwrap());

    let legacy = legacy_channel_key(keys["legacySecret"].as_str().unwrap()).expect("legacy key");
    assert_eq!(hex::encode(legacy), keys["legacyKeyHex"].as_str().unwrap());
}

#[test]
fn decrypts_every_reference_frame_and_round_trips_its_own() {
    let fix = fixture();
    let keys = &fix["keys"];
    let ecdh = key32(keys["ecdhKeyAHex"].as_str().unwrap());
    let legacy = key32(keys["legacyKeyHex"].as_str().unwrap());

    for case in fix["frames"].as_array().expect("frames array") {
        let key = if case["key"].as_str() == Some("legacy") {
            legacy
        } else {
            ecdh
        };
        let dir = direction(&case["dir"]);
        let frame = case["frame"].as_str().expect("frame");
        let expected = case["payload"].as_str().expect("payload");

        assert_eq!(
            decrypt_frame(&key, frame, dir, &aad_of(case, case["seq"].as_u64().unwrap(), case["clientId"].clone())).expect("decrypt"),
            expected,
            "frame {:?}/{:?}",
            case["dir"],
            case["seq"]
        );

        let rebuilt = encrypt_frame(&key, expected, dir, &aad_of(case, case["seq"].as_u64().unwrap(), case["clientId"].clone())).expect("encrypt");
        assert_eq!(
            decrypt_frame(&key, &rebuilt, dir, &aad_of(case, case["seq"].as_u64().unwrap(), case["clientId"].clone())).expect("decrypt own"),
            expected
        );

        let seq = case["seq"].as_u64().unwrap();
        let cid = case["clientId"].clone();
        assert!(
            decrypt_frame(&key, frame, dir, &aad_of(case, seq + 1, cid.clone())).is_err(),
            "seq must be part of the tag: {:?}",
            case["dir"]
        );
        assert!(
            decrypt_frame(
                &key,
                frame,
                dir,
                &aad_of(case, seq, serde_json::json!(cid.as_u64().unwrap() + 1))
            )
            .is_err(),
            "client id must be part of the tag"
        );
    }
}
