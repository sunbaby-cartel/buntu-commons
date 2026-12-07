use std::{
    net::TcpListener,
    process::{Child, Command, Stdio},
};
struct OwnedChild(Child);
impl Drop for OwnedChild {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}
#[tokio::test]
async fn provider_port_overrides_local_port_and_serves_health() {
    let a = TcpListener::bind("127.0.0.1:0").unwrap();
    let b = TcpListener::bind("127.0.0.1:0").unwrap();
    let provider = a.local_addr().unwrap().port();
    let local = b.local_addr().unwrap().port();
    drop(a);
    drop(b);
    let child = Command::new(env!("CARGO_BIN_EXE_buntu-commons-realtime"))
        .env("PORT", provider.to_string())
        .env("REALTIME_PORT", local.to_string())
        .env("REALTIME_HOST", "0.0.0.0")
        .env(
            "INTERNAL_SERVICE_SECRET",
            "fixture-service-secret-with-at-least-32-bytes",
        )
        .env("API_INTERNAL_URL", "http://127.0.0.1:1/api/v1")
        .env("WEB_ORIGIN", "http://127.0.0.1")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .unwrap();
    let _owned = OwnedChild(child);
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_millis(250))
        .build()
        .unwrap();
    let mut healthy = false;
    for _ in 0..60 {
        if let Ok(r) = client
            .get(format!("http://127.0.0.1:{provider}/health/live"))
            .send()
            .await
        {
            if r.status().is_success() {
                healthy = true;
                break;
            }
        }
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;
    }
    assert!(
        healthy,
        "Render-provided PORT must serve health instead of the local REALTIME_PORT"
    );
}
