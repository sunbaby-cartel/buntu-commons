use buntu_commons_realtime::{Config, build_app};
#[tokio::test]
async fn event_intake_requires_secret_and_validates_payload() {
    let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = l.local_addr().unwrap();
    let server = tokio::spawn(
        axum::serve(
            l,
            build_app(Config {
                secret: "s".repeat(32),
                api_url: "http://127.0.0.1:1/api/v1".into(),
                origin: "http://localhost:5173".into(),
            }),
        )
        .into_future(),
    );
    let client = reqwest::Client::new();
    let body = serde_json::json!({"eventId":"00000000-0000-4000-8000-000000000001","schemaVersion":1,"resourceId":"00000000-0000-4000-8000-000000000002","locationId":"00000000-0000-4000-8000-000000000003","occurredAt":"2026-12-01T10:00:00Z","resourceVersion":1});
    let r = client
        .post(format!("http://{addr}/internal/events"))
        .json(&body)
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 401);
    let r = client
        .post(format!("http://{addr}/internal/events"))
        .bearer_auth("s".repeat(32))
        .json(&body)
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 200);
    let r = client
        .post(format!("http://{addr}/internal/events"))
        .bearer_auth("s".repeat(32))
        .json(&serde_json::json!({"userEmail":"private@example.test"}))
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 400);
    server.abort();
}

#[test]
fn shared_contract_fixtures_reject_personal_fields() {
    let valid = include_str!("../../../packages/contracts/fixtures/resource-event.valid.json");
    let invalid = include_str!("../../../packages/contracts/fixtures/resource-event.invalid.json");
    assert!(serde_json::from_str::<buntu_commons_realtime::ResourceEvent>(valid).is_ok());
    assert!(serde_json::from_str::<buntu_commons_realtime::ResourceEvent>(invalid).is_err());
}
#[tokio::test]
async fn websocket_rejects_origin_and_expires_ticket_authorization() {
    use futures_util::{SinkExt, StreamExt};
    use tokio_tungstenite::{
        connect_async,
        tungstenite::{Message, client::IntoClientRequest},
    };
    let api_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let api_addr = api_listener.local_addr().unwrap();
    let api=axum::Router::new().route("/internal/ws-tickets/consume",axum::routing::post(||async{axum::Json(serde_json::json!({"connectionExpiresAt":(chrono::Utc::now()+chrono::Duration::seconds(1)).to_rfc3339()}))}));
    let api_task = tokio::spawn(axum::serve(api_listener, api).into_future());
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let service = tokio::spawn(
        axum::serve(
            listener,
            build_app(Config {
                secret: "s".repeat(32),
                api_url: format!("http://{api_addr}"),
                origin: "http://localhost:5173".into(),
            }),
        )
        .into_future(),
    );
    let bad = connect_async(format!("ws://{addr}/ws")).await;
    assert!(bad.is_err());
    let mut request = format!("ws://{addr}/ws").into_client_request().unwrap();
    request
        .headers_mut()
        .insert("Origin", "http://localhost:5173".parse().unwrap());
    let (mut ws, _) = connect_async(request).await.unwrap();
    ws.send(Message::Text(
        "{\"type\":\"authenticate\",\"ticket\":\"boundary-fixture-not-a-real-ticket\"}".into(),
    ))
    .await
    .unwrap();
    let ready = ws.next().await.unwrap().unwrap();
    assert!(ready.to_text().unwrap().contains("ready"));
    let closed = tokio::time::timeout(std::time::Duration::from_secs(3), async {
        loop {
            match ws.next().await {
                Some(Ok(Message::Close(_))) | None => break true,
                Some(Err(_)) => break true,
                _ => {}
            }
        }
    })
    .await
    .unwrap();
    assert!(closed);
    service.abort();
    api_task.abort();
}
#[tokio::test]
async fn websocket_without_first_auth_frame_cannot_remain_connected() {
    use futures_util::StreamExt;
    use tokio_tungstenite::{connect_async, tungstenite::client::IntoClientRequest};
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let service = tokio::spawn(
        axum::serve(
            listener,
            build_app(Config {
                secret: "s".repeat(32),
                api_url: "http://127.0.0.1:1".into(),
                origin: "http://localhost:5173".into(),
            }),
        )
        .into_future(),
    );
    let mut req = format!("ws://{addr}/ws").into_client_request().unwrap();
    req.headers_mut()
        .insert("Origin", "http://localhost:5173".parse().unwrap());
    let (mut ws, _) = connect_async(req).await.unwrap();
    let message = tokio::time::timeout(std::time::Duration::from_secs(7), ws.next())
        .await
        .unwrap();
    assert!(!matches!(
        message,
        Some(Ok(tokio_tungstenite::tungstenite::Message::Text(_)))
    ));
    service.abort();
}
