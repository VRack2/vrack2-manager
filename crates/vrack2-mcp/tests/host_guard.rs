// @file tests/host_guard.rs — правила HostGuard: loopback, IP-литералы,
// настроенный host, чужие домены и origin'ы.
use vrack2_mcp::HostGuard;

#[test]
fn default_guard_admits_loopback_and_ip_literals_only() {
    let guard = HostGuard::new("127.0.0.1");
    assert!(guard.accepts(Some("127.0.0.1:4405"), None));
    assert!(guard.accepts(Some("localhost:4405"), None));
    assert!(guard.accepts(Some("localhost"), None));
    assert!(guard.accepts(Some("[::1]:4405"), None));
    assert!(guard.accepts(Some("192.168.0.10:4405"), None));
    assert!(!guard.accepts(Some("rebinding.test:4405"), None));
    assert!(!guard.accepts(Some("evil.example"), None));
    assert!(guard.accepts(None, None));
}

#[test]
fn configured_host_joins_the_allow_list() {
    let guard = HostGuard::new("vrack2.local");
    assert!(guard.accepts(Some("vrack2.local:4405"), None));
    assert!(guard.accepts(Some("VRACK2.local"), None));
    assert!(!guard.accepts(Some("other.local:4405"), None));
}

#[test]
fn empty_configured_host_admits_no_domain() {
    let guard = HostGuard::new("");
    assert!(!guard.accepts(Some("vrack2.local:4405"), None));
    assert!(guard.accepts(Some("10.0.0.5:4405"), None));
}

#[test]
fn origin_rules_match_host_rules() {
    let guard = HostGuard::new("127.0.0.1");
    assert!(guard.accepts(None, Some("http://127.0.0.1:1420")));
    assert!(guard.accepts(None, Some("http://localhost:3000")));
    assert!(guard.accepts(None, Some("http://[::1]:8080")));
    assert!(!guard.accepts(None, Some("http://evil.example")));
    assert!(!guard.accepts(None, Some("https://evil.test:8443")));
    assert!(!guard.accepts(None, Some("null")));
    assert!(guard.accepts(None, None));
}

#[test]
fn both_headers_must_pass() {
    let guard = HostGuard::new("127.0.0.1");
    assert!(!guard.accepts(Some("127.0.0.1:4405"), Some("http://evil.example")));
    assert!(!guard.accepts(Some("evil.example"), Some("http://127.0.0.1:1420")));
}
