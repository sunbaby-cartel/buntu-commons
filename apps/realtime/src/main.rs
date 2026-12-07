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
    let port: u16 = std::env::var("PORT")
        .or_else(|_| std::env::var("REALTIME_PORT"))
        .unwrap_or("3002".into())
        .parse()
        .expect("Valid realtime port required");
    assert!(port > 0, "Realtime port must be positive");
    let host: std::net::IpAddr = std::env::var("REALTIME_HOST")
        .unwrap_or("127.0.0.1".into())
        .parse()
        .expect("Valid realtime bind address required");
    let listener = tokio::net::TcpListener::bind((host, port))
        .await
        .expect("bind realtime port");
    axum::serve(listener, build_app(config))
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("serve realtime");
}
async fn shutdown_signal() {
    #[cfg(unix)]
    {
        let mut terminate =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
                .expect("SIGTERM handler");
        tokio::select! {_=tokio::signal::ctrl_c()=>{},_=terminate.recv()=>{}}
    }
    #[cfg(not(unix))]
    {
        let _ = tokio::signal::ctrl_c().await;
    }
}
