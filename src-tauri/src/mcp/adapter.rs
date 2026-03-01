use serde::{Deserialize, Serialize};
use std::path::Path;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum ConfigError {
    #[error("Config file not found: {0}")]
    FileNotFound(String),
    #[error("Failed to read config: {0}")]
    ReadError(String),
    #[error("Failed to write config: {0}")]
    WriteError(String),
    #[error("Failed to parse config: {0}")]
    ParseError(String),
    #[error("Invalid format: {0}")]
    InvalidFormat(String),
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
}

pub type ConfigResult<T> = Result<T, ConfigError>;

/// Represents an MCP server entry in any agent's config
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McpServerConfig {
    pub name: String,
    /// Transport type: "stdio", "sse", or "streamable_http"
    pub transport: String,
    /// Command to execute (for stdio transport)
    pub command: Option<String>,
    /// Arguments to the command
    pub args: Option<Vec<String>>,
    /// Environment variables
    pub env: Option<std::collections::HashMap<String, String>>,
    /// URL endpoint (for sse/streamable_http transport)
    pub url: Option<String>,
    /// Whether this server is enabled
    #[serde(default = "default_enabled")]
    pub enabled: bool,
}

fn default_enabled() -> bool {
    true
}

/// Trait for reading/writing MCP configs in different formats
pub trait ConfigAdapter: Send + Sync {
    /// Read all MCP server configs from the agent's config file
    fn read_mcp_servers(&self, config_path: &Path) -> ConfigResult<Vec<McpServerConfig>>;

    /// Write MCP server configs to the agent's config file.
    /// This should be additive — preserve other config keys.
    fn write_mcp_servers(
        &self,
        config_path: &Path,
        servers: &[McpServerConfig],
    ) -> ConfigResult<()>;

    /// Add a single MCP server to the config
    fn add_mcp_server(&self, config_path: &Path, server: &McpServerConfig) -> ConfigResult<()> {
        let mut servers = self.read_mcp_servers(config_path).unwrap_or_default();
        // Remove existing with same name
        servers.retain(|s| s.name != server.name);
        servers.push(server.clone());
        self.write_mcp_servers(config_path, &servers)
    }

    /// Remove an MCP server from the config by name
    fn remove_mcp_server(&self, config_path: &Path, server_name: &str) -> ConfigResult<()> {
        let mut servers = self.read_mcp_servers(config_path)?;
        servers.retain(|s| s.name != server_name);
        self.write_mcp_servers(config_path, &servers)
    }

    /// Validate the config file can be parsed
    fn validate(&self, config_path: &Path) -> ConfigResult<()>;
}
