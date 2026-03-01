use serde::{Deserialize, Serialize};

// ─── App Settings ───────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSetting {
    pub key: String,
    pub value: String,
    pub updated_at: Option<String>,
}

// ─── Agents ─────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Agent {
    pub id: String,
    pub display_name: String,
    pub cli_path: String,
    pub acp_command: Option<String>,
    pub config_path: Option<String>,
    pub config_format: Option<String>,
    pub is_available: bool,
    pub version: Option<String>,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateAgent {
    pub id: String,
    pub display_name: String,
    pub cli_path: String,
    pub acp_command: Option<String>,
    pub config_path: Option<String>,
    pub config_format: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateAgent {
    pub display_name: Option<String>,
    pub cli_path: Option<String>,
    pub acp_command: Option<String>,
    pub config_path: Option<String>,
    pub config_format: Option<String>,
    pub is_available: Option<bool>,
    pub version: Option<String>,
}

// ─── Projects ───────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Project {
    pub id: String,
    pub name: String,
    pub path: String,
    pub default_agent_id: Option<String>,
    pub last_opened_at: Option<String>,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateProject {
    pub name: String,
    pub path: String,
    pub default_agent_id: Option<String>,
}

// ─── Chat Sessions ──────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatSession {
    pub id: String,
    pub project_id: String,
    pub agent_id: String,
    pub title: Option<String>,
    pub acp_session_id: Option<String>,
    pub is_active: bool,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateChatSession {
    pub project_id: String,
    pub agent_id: String,
    pub title: Option<String>,
}

// ─── Chat Messages ──────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub id: String,
    pub session_id: String,
    pub role: String,
    pub content: String,
    pub content_type: Option<String>,
    pub tool_call_id: Option<String>,
    pub tool_name: Option<String>,
    pub tool_kind: Option<String>,
    pub stop_reason: Option<String>,
    pub token_usage: Option<String>,
    pub model: Option<String>,
    pub created_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateChatMessage {
    pub session_id: String,
    pub role: String,
    pub content: String,
    pub content_type: Option<String>,
    pub tool_call_id: Option<String>,
    pub tool_name: Option<String>,
    pub tool_kind: Option<String>,
    pub stop_reason: Option<String>,
    pub token_usage: Option<String>,
    pub model: Option<String>,
}

// ─── Permission Requests ────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PermissionRequest {
    pub id: String,
    pub session_id: String,
    pub message_id: Option<String>,
    pub tool_name: String,
    pub tool_kind: Option<String>,
    pub description: Option<String>,
    pub status: String,
    pub auto_approve: bool,
    pub responded_at: Option<String>,
    pub created_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreatePermissionRequest {
    pub session_id: String,
    pub message_id: Option<String>,
    pub tool_name: String,
    pub tool_kind: Option<String>,
    pub description: Option<String>,
}

// ─── MCP Servers ────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McpServer {
    pub id: String,
    pub name: String,
    pub agent_id: Option<String>,
    pub transport: String,
    pub command: Option<String>,
    pub args: Option<String>,
    pub env: Option<String>,
    pub url: Option<String>,
    pub is_enabled: bool,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateMcpServer {
    pub name: String,
    pub agent_id: Option<String>,
    pub transport: String,
    pub command: Option<String>,
    pub args: Option<String>,
    pub env: Option<String>,
    pub url: Option<String>,
}

// ─── Skills ─────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Skill {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub content: String,
    pub agent_id: Option<String>,
    pub is_enabled: bool,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateSkill {
    pub name: String,
    pub description: Option<String>,
    pub content: String,
    pub agent_id: Option<String>,
}

// ─── API Keys ───────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiKey {
    pub id: String,
    pub provider: String,
    pub key_encrypted: String,
    pub is_valid: bool,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
}

// ─── Models ─────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Model {
    pub id: String,
    pub provider: String,
    pub display_name: String,
    pub input_price: Option<f64>,
    pub output_price: Option<f64>,
    pub cache_read_price: Option<f64>,
    pub cache_write_price: Option<f64>,
    pub context_window: Option<i64>,
    pub max_output: Option<i64>,
    pub supports_vision: bool,
    pub supports_audio: bool,
    pub updated_at: Option<String>,
}

// ─── Providers ──────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Provider {
    pub id: String,
    pub display_name: String,
    pub api_base_url: Option<String>,
}

// ─── Usage Records ──────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UsageRecord {
    pub id: String,
    pub message_id: Option<String>,
    pub session_id: Option<String>,
    pub agent_id: Option<String>,
    pub provider_id: Option<String>,
    pub model: String,
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub cache_read_tokens: i64,
    pub cache_write_tokens: i64,
    pub estimated_cost: Option<f64>,
    pub timestamp: String,
    pub source: Option<String>,
    pub created_at: Option<String>,
}

// ─── Daily Usage ────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DailyUsage {
    pub id: String,
    pub date: String,
    pub agent_id: Option<String>,
    pub provider_id: Option<String>,
    pub model: String,
    pub total_input: i64,
    pub total_output: i64,
    pub total_cache_read: i64,
    pub total_cache_write: i64,
    pub total_cost: f64,
    pub request_count: i64,
}
