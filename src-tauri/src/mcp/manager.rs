use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

use log::{info, warn};

use super::adapter::{ConfigAdapter, ConfigError, ConfigResult, McpServerConfig};
use super::json_adapter::JsonConfigAdapter;
use super::toml_adapter::TomlConfigAdapter;
use super::yaml_adapter::YamlConfigAdapter;

/// Expand a leading `~/` in a path to the user's home directory.
fn expand_tilde(path: &str) -> String {
    if path.starts_with("~/") {
        if let Some(home) = dirs::home_dir() {
            return path.replacen("~", &home.to_string_lossy(), 1);
        }
    }
    path.to_string()
}

/// Manages MCP configurations across all registered agents.
///
/// Each agent is registered with a config file path, format, and MCP key path.
/// The manager dispatches reads/writes to the appropriate format adapter.
pub struct McpConfigManager {
    /// Map of agent_id -> (config_path, adapter)
    adapters: Mutex<HashMap<String, (PathBuf, Box<dyn ConfigAdapter>)>>,
}

impl McpConfigManager {
    pub fn new() -> Self {
        Self {
            adapters: Mutex::new(HashMap::new()),
        }
    }

    /// Register an agent's config file and format.
    ///
    /// - `agent_id`: unique identifier for the agent (e.g. "claude-code")
    /// - `config_path`: path to the config file, may contain `~/`
    /// - `config_format`: one of "json", "jsonc", "toml", "yaml"
    /// - `mcp_key`: dot-separated key path to the MCP servers section
    pub fn register_agent(
        &self,
        agent_id: &str,
        config_path: &str,
        config_format: &str,
        mcp_key: &str,
    ) {
        let expanded_path = expand_tilde(config_path);
        let path = PathBuf::from(&expanded_path);

        let adapter: Box<dyn ConfigAdapter> = match config_format {
            "json" | "jsonc" => Box::new(JsonConfigAdapter::new(mcp_key)),
            "toml" => Box::new(TomlConfigAdapter::new(mcp_key)),
            "yaml" => Box::new(YamlConfigAdapter::new(mcp_key)),
            _ => {
                warn!(
                    "Unknown config format '{}' for agent '{}'",
                    config_format, agent_id
                );
                return;
            }
        };

        let mut adapters = self.adapters.lock().unwrap();
        adapters.insert(agent_id.to_string(), (path, adapter));
        info!(
            "Registered MCP config for agent '{}' at {}",
            agent_id, expanded_path
        );
    }

    /// Read MCP servers for a specific agent.
    pub fn read_servers(&self, agent_id: &str) -> ConfigResult<Vec<McpServerConfig>> {
        let adapters = self.adapters.lock().unwrap();
        let (path, adapter) = adapters.get(agent_id).ok_or_else(|| {
            ConfigError::InvalidFormat(format!("No config registered for agent '{}'", agent_id))
        })?;
        adapter.read_mcp_servers(path)
    }

    /// Write MCP servers for a specific agent.
    pub fn write_servers(&self, agent_id: &str, servers: &[McpServerConfig]) -> ConfigResult<()> {
        let adapters = self.adapters.lock().unwrap();
        let (path, adapter) = adapters.get(agent_id).ok_or_else(|| {
            ConfigError::InvalidFormat(format!("No config registered for agent '{}'", agent_id))
        })?;
        adapter.write_mcp_servers(path, servers)
    }

    /// Add a single server to a specific agent's config.
    pub fn add_server(&self, agent_id: &str, server: &McpServerConfig) -> ConfigResult<()> {
        let adapters = self.adapters.lock().unwrap();
        let (path, adapter) = adapters.get(agent_id).ok_or_else(|| {
            ConfigError::InvalidFormat(format!("No config registered for agent '{}'", agent_id))
        })?;
        adapter.add_mcp_server(path, server)
    }

    /// Remove a server from a specific agent's config by name.
    pub fn remove_server(&self, agent_id: &str, server_name: &str) -> ConfigResult<()> {
        let adapters = self.adapters.lock().unwrap();
        let (path, adapter) = adapters.get(agent_id).ok_or_else(|| {
            ConfigError::InvalidFormat(format!("No config registered for agent '{}'", agent_id))
        })?;
        adapter.remove_mcp_server(path, server_name)
    }

    /// Sync a server config to ALL registered agents.
    /// Returns a list of (agent_id, result) pairs.
    pub fn sync_server_to_all(&self, server: &McpServerConfig) -> Vec<(String, ConfigResult<()>)> {
        let adapters = self.adapters.lock().unwrap();
        adapters
            .iter()
            .map(|(agent_id, (path, adapter))| {
                let result = adapter.add_mcp_server(path, server);
                (agent_id.clone(), result)
            })
            .collect()
    }
}

impl Default for McpConfigManager {
    fn default() -> Self {
        Self::new()
    }
}
