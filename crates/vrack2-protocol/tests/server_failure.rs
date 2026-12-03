//! Правила `errorify`: порядок полей для сообщения и отдельный `code`.

use serde_json::{json, Value};
use vrack2_protocol::ServerFailure;

#[test]
fn message_follows_the_reference_field_order() {
    let cases = [
        (json!({ "message": "first", "errorId": "second" }), "first"),
        (json!({ "errorId": "second", "error": "third" }), "second"),
        (json!({ "error": "third", "code": "FOURTH" }), "third"),
        (json!({ "code": "FOURTH" }), "FOURTH"),
        // JS `||` считает пробельную строку истинной — поле остаётся сообщением
        (json!({ "message": "   ", "errorId": "used" }), "   "),
        (json!("just a string"), "VRack2 error"),
        (Value::Null, "VRack2 error"),
    ];
    for (data, expected) in cases {
        assert_eq!(
            ServerFailure::from_result_data(&data).message,
            expected,
            "данные: {data}"
        );
    }
}

#[test]
fn code_prefers_vshort_then_errorid() {
    assert_eq!(
        ServerFailure::from_result_data(&json!({ "message": "m", "vShort": "A", "errorId": "B" }))
            .code
            .as_deref(),
        Some("A")
    );
    assert_eq!(
        ServerFailure::from_result_data(&json!({ "message": "m", "errorId": "B" }))
            .code
            .as_deref(),
        Some("B")
    );
    assert_eq!(
        ServerFailure::from_result_data(&json!({ "message": "m" })).code,
        None
    );
}

#[test]
fn display_prints_only_the_message() {
    let failure = ServerFailure::from_result_data(&json!({ "message": "Порт не найден", "vShort": "X" }));
    assert_eq!(failure.to_string(), "Порт не найден");
}
