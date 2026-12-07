use axum::{
    Json, Router,
    extract::{
        DefaultBodyLimit, State,
        rejection::JsonRejection,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    http::{HeaderMap, StatusCode},
    response::IntoResponse,
    routing::{get, post},
};
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use std::{sync::Arc, time::Duration};
use subtle::ConstantTimeEq;
use tokio::sync::broadcast;
#[derive(Clone)]
pub struct Config {
    pub secret: String,
    pub api_url: String,
    pub origin: String,
}
#[derive(Clone)]
struct AppState {
    config: Arc<Config>,
    events: broadcast::Sender<ResourceEvent>,
    client: reqwest::Client,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ResourceEvent {
    pub event_id: String,
    pub schema_version: u8,
    pub resource_id: String,
    pub location_id: String,
    pub occurred_at: String,
    pub resource_version: u64,
}
impl ResourceEvent {
    fn valid(&self) -> bool {
        self.schema_version == 1
            && self.resource_version > 0
            && [&self.event_id, &self.resource_id, &self.location_id]
                .iter()
                .all(|x| uuid::Uuid::parse_str(x).is_ok())
            && chrono::DateTime::parse_from_rfc3339(&self.occurred_at).is_ok()
    }
}
pub fn build_app(config: Config) -> Router {
    let (events, _) = broadcast::channel(128);
    let state = AppState {
        config: Arc::new(config),
        events,
        client: reqwest::Client::builder()
            .timeout(Duration::from_secs(3))
            .build()
            .expect("HTTP client"),
    };
    Router::new()
        .route(
            "/health/live",
            get(|| async {
                Json(serde_json::json!({"status":"ok","service":"buntu-commons-realtime"}))
            }),
        )
        .route("/internal/events", post(intake))
        .route("/ws", get(upgrade))
        .layer(DefaultBodyLimit::max(16384))
        .with_state(state)
}
async fn intake(
    State(s): State<AppState>,
    headers: HeaderMap,
    payload: Result<Json<ResourceEvent>, JsonRejection>,
) -> StatusCode {
    let expected = format!("Bearer {}", s.config.secret);
    let supplied = headers
        .get("authorization")
        .map(|v| v.as_bytes())
        .unwrap_or_default();
    if !bool::from(supplied.ct_eq(expected.as_bytes())) {
        return StatusCode::UNAUTHORIZED;
    }
    let Ok(Json(event)) = payload else {
        return StatusCode::BAD_REQUEST;
    };
    if !event.valid() {
        return StatusCode::BAD_REQUEST;
    }
    let _ = s.events.send(event);
    StatusCode::OK
}
async fn upgrade(
    State(s): State<AppState>,
    headers: HeaderMap,
    uri: axum::http::Uri,
    ws: WebSocketUpgrade,
) -> axum::response::Response {
    if uri.query().is_some()
        || headers.get("origin").and_then(|v| v.to_str().ok()) != Some(s.config.origin.as_str())
    {
        return StatusCode::FORBIDDEN.into_response();
    }
    ws.max_message_size(16384)
        .on_upgrade(move |socket| connection(socket, s))
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Authenticate {
    #[serde(rename = "type")]
    kind: String,
    ticket: String,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Grant {
    connection_expires_at: String,
}
async fn connection(mut socket: WebSocket, s: AppState) {
    let Ok(Some(Ok(Message::Text(frame)))) =
        tokio::time::timeout(Duration::from_secs(5), socket.recv()).await
    else {
        return;
    };
    let Ok(auth) = serde_json::from_str::<Authenticate>(&frame) else {
        return;
    };
    if auth.kind != "authenticate" || auth.ticket.len() > 128 {
        return;
    }
    let Ok(response) = s
        .client
        .post(format!("{}/internal/ws-tickets/consume", s.config.api_url))
        .bearer_auth(&s.config.secret)
        .json(&serde_json::json!({"ticket":auth.ticket}))
        .send()
        .await
    else {
        return;
    };
    if !response.status().is_success() {
        return;
    }
    let Ok(grant) = response.json::<Grant>().await else {
        return;
    };
    let Ok(expiry) = chrono::DateTime::parse_from_rfc3339(&grant.connection_expires_at) else {
        return;
    };
    let millis =
        (expiry.timestamp_millis() - chrono::Utc::now().timestamp_millis()).clamp(0, 60000) as u64;
    if millis == 0 {
        return;
    }
    let mut events = s.events.subscribe();
    if socket
        .send(Message::Text("{\"type\":\"ready\"}".into()))
        .await
        .is_err()
    {
        return;
    }
    let (mut sender, mut receiver) = socket.split();
    let expires = tokio::time::sleep(Duration::from_millis(millis));
    tokio::pin!(expires);
    let mut ping = tokio::time::interval(Duration::from_secs(20));
    loop {
        tokio::select! {_= &mut expires=>{let _=sender.send(Message::Close(None)).await;break;},_=ping.tick()=>{if sender.send(Message::Ping(Vec::new().into())).await.is_err(){break;}},message=receiver.next()=>{match message{Some(Ok(Message::Pong(_)))=>{},Some(Ok(Message::Close(_)))|None=>break,_=>break}},event=events.recv()=>{match event{Ok(event)=>{let data=serde_json::json!({"type":"resource.changed","event":event}).to_string();if tokio::time::timeout(Duration::from_secs(3),sender.send(Message::Text(data.into()))).await.map_or(true,|r|r.is_err()){break;}},Err(_)=>break}}}
    }
}
