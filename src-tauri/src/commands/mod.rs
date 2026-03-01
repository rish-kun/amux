pub mod agents;
pub mod chat;
pub mod diagnostics;
pub mod mcp;
pub mod notifications;
pub mod projects;
pub mod sessions;
pub mod settings;
pub mod skills;
pub mod usage;
pub mod voice;
pub mod websocket;

use serde::Serialize;

/// Unified error type for all Tauri commands.
#[derive(Debug, Serialize)]
pub struct CommandError {
    pub message: String,
    pub code: String,
}

impl std::fmt::Display for CommandError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", self.code, self.message)
    }
}

impl From<crate::db::DbError> for CommandError {
    fn from(e: crate::db::DbError) -> Self {
        Self {
            message: e.to_string(),
            code: "DB_ERROR".to_string(),
        }
    }
}

impl From<crate::acp::client::AcpError> for CommandError {
    fn from(e: crate::acp::client::AcpError) -> Self {
        Self {
            message: e.to_string(),
            code: "ACP_ERROR".to_string(),
        }
    }
}

impl From<crate::mcp::adapter::ConfigError> for CommandError {
    fn from(e: crate::mcp::adapter::ConfigError) -> Self {
        Self {
            message: e.to_string(),
            code: "CONFIG_ERROR".to_string(),
        }
    }
}
