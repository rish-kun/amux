use tauri::State;
use tokio::sync::Mutex;

use crate::websocket::server::{WsServer, WsServerConfig, WsServerError, WsServerStatus};

use super::CommandError;

type WsState = Mutex<Option<WsServer>>;

impl From<WsServerError> for CommandError {
    fn from(e: WsServerError) -> Self {
        let code = match &e {
            WsServerError::AlreadyRunning => "WS_ALREADY_RUNNING",
            WsServerError::NotRunning => "WS_NOT_RUNNING",
            WsServerError::BindFailed(_) => "WS_BIND_FAILED",
            WsServerError::Io(_) => "WS_IO_ERROR",
        };
        Self {
            message: e.to_string(),
            code: code.to_string(),
        }
    }
}

#[tauri::command]
pub async fn start_ws_server(
    state: State<'_, WsState>,
    port: Option<u16>,
) -> Result<(), CommandError> {
    let mut guard = state.lock().await;

    let config = match port {
        Some(p) => WsServerConfig {
            port: p,
            ..Default::default()
        },
        None => WsServerConfig::default(),
    };

    let server = WsServer::new(config);
    server.start().await?;
    *guard = Some(server);
    Ok(())
}

#[tauri::command]
pub async fn stop_ws_server(state: State<'_, WsState>) -> Result<(), CommandError> {
    let guard = state.lock().await;
    let server = guard.as_ref().ok_or_else(|| CommandError {
        message: "Server not running".to_string(),
        code: "WS_NOT_RUNNING".to_string(),
    })?;
    server.stop().await?;
    Ok(())
}

#[tauri::command]
pub async fn ws_server_status(state: State<'_, WsState>) -> Result<WsServerStatus, CommandError> {
    let guard = state.lock().await;
    match guard.as_ref() {
        Some(server) => Ok(server.status().await),
        None => Ok(WsServerStatus {
            running: false,
            port: 0,
            connected_clients: 0,
            auth_tokens: 0,
        }),
    }
}

#[tauri::command]
pub async fn generate_ws_token(state: State<'_, WsState>) -> Result<String, CommandError> {
    let guard = state.lock().await;
    let server = guard.as_ref().ok_or_else(|| CommandError {
        message: "Server not running".to_string(),
        code: "WS_NOT_RUNNING".to_string(),
    })?;
    Ok(server.token_manager().generate_token())
}

#[tauri::command]
pub async fn revoke_ws_token(
    state: State<'_, WsState>,
    token: String,
) -> Result<(), CommandError> {
    let guard = state.lock().await;
    let server = guard.as_ref().ok_or_else(|| CommandError {
        message: "Server not running".to_string(),
        code: "WS_NOT_RUNNING".to_string(),
    })?;
    server.token_manager().revoke(&token);
    Ok(())
}
