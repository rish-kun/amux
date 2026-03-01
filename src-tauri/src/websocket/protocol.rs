use serde::{Deserialize, Serialize};

/// Client -> Server request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WsRequest {
    pub id: String,
    pub method: String,
    pub params: serde_json::Value,
}

/// Server -> Client response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WsResponse {
    pub id: String,
    pub result: Option<serde_json::Value>,
    pub error: Option<WsError>,
}

/// Error type for WS responses
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WsError {
    pub code: i32,
    pub message: String,
}

/// Server -> Client event (pushed, not requested)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WsEvent {
    pub event: String,
    pub payload: serde_json::Value,
}

/// Known method names (mirrors Tauri commands)
pub mod methods {
    pub const LIST_AGENTS: &str = "list_agents";
    pub const LIST_PROJECTS: &str = "list_projects";
    pub const LIST_SESSIONS: &str = "list_sessions";
    pub const CREATE_SESSION: &str = "create_session";
    pub const SEND_PROMPT: &str = "send_prompt";
    pub const CANCEL_PROMPT: &str = "cancel_prompt";
    pub const CONNECT_AGENT: &str = "connect_agent";
    pub const DISCONNECT_AGENT: &str = "disconnect_agent";
    pub const RESPOND_TO_PERMISSION: &str = "respond_to_permission";
    pub const GET_USAGE_SUMMARY: &str = "get_usage_summary";
    pub const GET_DAILY_USAGE: &str = "get_daily_usage";
}

impl WsResponse {
    pub fn success(id: String, result: serde_json::Value) -> Self {
        Self {
            id,
            result: Some(result),
            error: None,
        }
    }

    pub fn error(id: String, code: i32, message: String) -> Self {
        Self {
            id,
            result: None,
            error: Some(WsError { code, message }),
        }
    }
}
