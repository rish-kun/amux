use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use futures::stream::SplitSink;
use futures::{SinkExt, StreamExt};
use log::{error, info, warn};
use serde::{Deserialize, Serialize};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{broadcast, Mutex, RwLock};
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::WebSocketStream;

use super::auth::TokenManager;
use super::protocol::{WsEvent, WsRequest, WsResponse};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WsServerConfig {
    pub port: u16,
    pub max_connections: usize,
    pub heartbeat_interval_secs: u64,
    pub heartbeat_timeout_secs: u64,
}

impl Default for WsServerConfig {
    fn default() -> Self {
        Self {
            port: 9877,
            max_connections: 5,
            heartbeat_interval_secs: 30,
            heartbeat_timeout_secs: 60,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WsServerStatus {
    pub running: bool,
    pub port: u16,
    pub connected_clients: usize,
    pub auth_tokens: usize,
}

#[derive(Debug, thiserror::Error)]
pub enum WsServerError {
    #[error("Server already running")]
    AlreadyRunning,
    #[error("Server not running")]
    NotRunning,
    #[error("Bind failed: {0}")]
    BindFailed(String),
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
}

// ---------------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------------

type WsSink = SplitSink<WebSocketStream<TcpStream>, Message>;

struct ClientInfo {
    addr: SocketAddr,
    authenticated: bool,
    sink: WsSink,
}

pub struct WsServer {
    config: WsServerConfig,
    token_manager: Arc<TokenManager>,
    clients: Arc<RwLock<HashMap<SocketAddr, Arc<Mutex<ClientInfo>>>>>,
    shutdown_tx: Mutex<Option<broadcast::Sender<()>>>,
    running: Mutex<bool>,
}

impl WsServer {
    pub fn new(config: WsServerConfig) -> Self {
        Self {
            config,
            token_manager: Arc::new(TokenManager::new()),
            clients: Arc::new(RwLock::new(HashMap::new())),
            shutdown_tx: Mutex::new(None),
            running: Mutex::new(false),
        }
    }

    pub fn token_manager(&self) -> &TokenManager {
        &self.token_manager
    }

    pub async fn start(&self) -> Result<(), WsServerError> {
        let mut running = self.running.lock().await;
        if *running {
            return Err(WsServerError::AlreadyRunning);
        }

        let addr = format!("127.0.0.1:{}", self.config.port);
        let listener = TcpListener::bind(&addr).await.map_err(|e| {
            WsServerError::BindFailed(format!("Failed to bind to {}: {}", addr, e))
        })?;

        info!("WebSocket server listening on {}", addr);

        let (shutdown_tx, _) = broadcast::channel::<()>(1);
        *self.shutdown_tx.lock().await = Some(shutdown_tx.clone());
        *running = true;
        drop(running);

        let clients = self.clients.clone();
        let token_manager = self.token_manager.clone();
        let max_connections = self.config.max_connections;
        let heartbeat_interval = Duration::from_secs(self.config.heartbeat_interval_secs);
        let _heartbeat_timeout = Duration::from_secs(self.config.heartbeat_timeout_secs);

        tokio::spawn(async move {
            let mut shutdown_rx = shutdown_tx.subscribe();

            loop {
                tokio::select! {
                    result = listener.accept() => {
                        match result {
                            Ok((stream, addr)) => {
                                let client_count = clients.read().await.len();
                                if client_count >= max_connections {
                                    warn!("Max connections ({}) reached, rejecting {}", max_connections, addr);
                                    continue;
                                }

                                let clients = clients.clone();
                                let token_manager = token_manager.clone();
                                let heartbeat_interval = heartbeat_interval;

                                tokio::spawn(async move {
                                    if let Err(e) = handle_connection(stream, addr, clients, token_manager, heartbeat_interval).await {
                                        error!("Connection error from {}: {}", addr, e);
                                    }
                                });
                            }
                            Err(e) => {
                                error!("Accept error: {}", e);
                            }
                        }
                    }
                    _ = shutdown_rx.recv() => {
                        info!("WebSocket server shutting down");
                        break;
                    }
                }
            }
        });

        Ok(())
    }

    pub async fn stop(&self) -> Result<(), WsServerError> {
        let mut running = self.running.lock().await;
        if !*running {
            return Err(WsServerError::NotRunning);
        }

        if let Some(tx) = self.shutdown_tx.lock().await.take() {
            let _ = tx.send(());
        }

        // Close all client connections
        let mut clients = self.clients.write().await;
        for (addr, client) in clients.drain() {
            let mut client = client.lock().await;
            let _ = client.sink.close().await;
            info!("Closed connection to {}", addr);
        }

        *running = false;
        info!("WebSocket server stopped");
        Ok(())
    }

    pub async fn status(&self) -> WsServerStatus {
        WsServerStatus {
            running: *self.running.lock().await,
            port: self.config.port,
            connected_clients: self.clients.read().await.len(),
            auth_tokens: self.token_manager.token_count(),
        }
    }

    /// Broadcast an event to all authenticated clients.
    pub async fn broadcast_event(&self, event: WsEvent) {
        let msg = match serde_json::to_string(&event) {
            Ok(m) => m,
            Err(e) => {
                error!("Failed to serialize event: {}", e);
                return;
            }
        };

        let clients = self.clients.read().await;
        for (addr, client) in clients.iter() {
            let mut client = client.lock().await;
            if client.authenticated {
                if let Err(e) = client.sink.send(Message::Text(msg.clone().into())).await {
                    warn!("Failed to send event to {}: {}", addr, e);
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------
// Connection handler
// ---------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
struct AuthMessage {
    token: String,
}

async fn handle_connection(
    stream: TcpStream,
    addr: SocketAddr,
    clients: Arc<RwLock<HashMap<SocketAddr, Arc<Mutex<ClientInfo>>>>>,
    token_manager: Arc<TokenManager>,
    heartbeat_interval: Duration,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    info!("New WebSocket connection from {}", addr);

    let ws_stream = tokio_tungstenite::accept_async(stream).await?;
    let (sink, mut stream_rx) = ws_stream.split();

    let client = Arc::new(Mutex::new(ClientInfo {
        addr,
        authenticated: false,
        sink,
    }));

    clients.write().await.insert(addr, client.clone());

    // Authentication: first message must contain a valid token
    let auth_timeout = tokio::time::timeout(Duration::from_secs(10), stream_rx.next()).await;

    match auth_timeout {
        Ok(Some(Ok(Message::Text(text)))) => {
            match serde_json::from_str::<AuthMessage>(&text) {
                Ok(auth) if token_manager.validate(&auth.token) => {
                    client.lock().await.authenticated = true;
                    let resp = WsResponse::success(
                        "auth".to_string(),
                        serde_json::json!({"authenticated": true}),
                    );
                    let msg = serde_json::to_string(&resp)?;
                    client.lock().await.sink.send(Message::Text(msg.into())).await?;
                    info!("Client {} authenticated", addr);
                }
                _ => {
                    let resp = WsResponse::error(
                        "auth".to_string(),
                        401,
                        "Invalid or missing token".to_string(),
                    );
                    let msg = serde_json::to_string(&resp)?;
                    client.lock().await.sink.send(Message::Text(msg.into())).await?;
                    clients.write().await.remove(&addr);
                    warn!("Client {} failed authentication", addr);
                    return Ok(());
                }
            }
        }
        _ => {
            clients.write().await.remove(&addr);
            warn!("Client {} auth timeout or invalid first message", addr);
            return Ok(());
        }
    }

    // Main message loop with heartbeat
    let mut heartbeat = tokio::time::interval(heartbeat_interval);

    loop {
        tokio::select! {
            msg = stream_rx.next() => {
                match msg {
                    Some(Ok(Message::Text(text))) => {
                        // Try to parse as a WsRequest
                        match serde_json::from_str::<WsRequest>(&text) {
                            Ok(req) => {
                                info!("Received request from {}: method={}", addr, req.method);
                                // For now, just acknowledge -- actual command dispatch is future work
                                let resp = WsResponse::error(
                                    req.id,
                                    501,
                                    "Command dispatch not yet implemented".to_string(),
                                );
                                let msg = serde_json::to_string(&resp)?;
                                client.lock().await.sink.send(Message::Text(msg.into())).await?;
                            }
                            Err(_) => {
                                warn!("Invalid request from {}: {}", addr, text);
                            }
                        }
                    }
                    Some(Ok(Message::Ping(data))) => {
                        client.lock().await.sink.send(Message::Pong(data)).await?;
                    }
                    Some(Ok(Message::Close(_))) | None => {
                        info!("Client {} disconnected", addr);
                        break;
                    }
                    Some(Err(e)) => {
                        error!("Error from {}: {}", addr, e);
                        break;
                    }
                    _ => {}
                }
            }
            _ = heartbeat.tick() => {
                let ping_data = b"ping".to_vec();
                if let Err(e) = client.lock().await.sink.send(Message::Ping(ping_data.into())).await {
                    warn!("Heartbeat failed for {}: {}", addr, e);
                    break;
                }
            }
        }
    }

    clients.write().await.remove(&addr);
    info!("Cleaned up client {}", addr);
    Ok(())
}
