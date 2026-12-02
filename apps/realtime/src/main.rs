use buntu_commons_realtime::{Config, build_app};
#[tokio::main]
async fn main() {
    let env_path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../.env");
    let _ = dotenvy::from_path(env_path);
    let secret =
        std::env::var("INTERNAL_SERVICE_SECRET").expect("INTERNAL_SERVICE_SECRET required");
    assert!(secret.len() >= 32, "Strong internal secret required");
    let config = Config {
        secret,
        api_url: std::env::var("API_INTERNAL_URL").unwrap_or("http://127.0.0.1:3001/api/v1".into()),
        origin: std::env::var("WEB_ORIGIN").unwrap_or("http://localhost:5173".into()),
    };
    let port = std::env::var("REALTIME_PORT").unwrap_or("3002".into());
    let listener = tokio::net::TcpListener::bind(format!("127.0.0.1:{port}"))
        .await
        .expect("bind local realtime port");
    axum::serve(listener, build_app(config))
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await
        .expect("serve realtime");
}