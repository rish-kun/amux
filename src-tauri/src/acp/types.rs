use serde::{Deserialize, Serialize};

/// Represents an ACP session state for the frontend.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AcpSessionInfo {
    pub session_id: String,
    pub agent_id: String,
    pub is_active: bool,
}

/// Permission request from agent to user.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AcpPermissionRequest {
    pub id: String,
    pub tool_name: String,
    pub tool_kind: Option<String>,
    pub description: String,
    pub session_id: String,
}

/// Permission response from user.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AcpPermissionResponse {
    pub id: String,
    pub approved: bool,
}

/// Chat message chunk for streaming to frontend.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessageChunk {
    pub session_id: String,
    pub content: String,
    pub is_complete: bool,
}

/// Tool call notification for frontend.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolCallInfo {
    pub session_id: String,
    pub tool_name: String,
    pub tool_kind: Option<String>,
    pub tool_call_id: String,
    /// One of: "started", "running", "completed", "failed"
    pub status: String,
    pub input: Option<String>,
    pub output: Option<String>,
}

/// Config option from agent.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfigOption {
    pub name: String,
    /// Category: "mode", "model", "thought_level", or custom.
    pub category: String,
    pub value: String,
    pub options: Vec<ConfigOptionValue>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfigOptionValue {
    pub value: String,
    pub label: String,
}

/// Session end event.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionEndInfo {
    pub session_id: String,
    pub stop_reason: String,
    pub token_usage: Option<TokenUsage>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TokenUsage {
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub cache_read_tokens: Option<i64>,
    pub cache_write_tokens: Option<i64>,
}
