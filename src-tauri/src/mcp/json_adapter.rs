use std::fs;
use std::path::Path;

use log::info;
use serde_json::Value;

use super::adapter::{ConfigAdapter, ConfigError, ConfigResult, McpServerConfig};

/// JSON config adapter for agents that store MCP config in JSON files
/// (Claude Code, OpenCode, Gemini CLI).
pub struct JsonConfigAdapter {
    /// Dot-separated key path to MCP servers in the JSON
    /// e.g. "mcpServers" or "mcp.servers"
    mcp_key_path: String,
}

impl JsonConfigAdapter {
    pub fn new(mcp_key_path: &str) -> Self {
        Self {
            mcp_key_path: mcp_key_path.to_string(),
        }
    }

    /// Navigate to a nested key in a JSON value using the dot-separated key path.
    fn get_nested_value<'a>(&self, root: &'a Value) -> Option<&'a Value> {
        let keys: Vec<&str> = self.mcp_key_path.split('.').collect();
        let mut current = root;
        for key in keys {
            current = current.get(key)?;
        }
        Some(current)
    }

    /// Set a nested key in a JSON value, creating intermediate objects as needed.
    fn set_nested_value(&self, root: &mut Value, value: Value) {
        let keys: Vec<&str> = self.mcp_key_path.split('.').collect();
        let mut current = root;
        for (i, key) in keys.iter().enumerate() {
            if i == keys.len() - 1 {
                current[*key] = value;
                return;
            }
            if !current[*key].is_object() {
                current[*key] = Value::Object(serde_json::Map::new());
            }
            current = &mut current[*key];
        }
    }

    /// Atomic write: write to a temp file then rename to the target path.
    fn atomic_write(&self, path: &Path, content: &str) -> ConfigResult<()> {
        let temp_path = path.with_extension("tmp");
        fs::write(&temp_path, content).map_err(|e| ConfigError::WriteError(e.to_string()))?;
        fs::rename(&temp_path, path).map_err(|e| ConfigError::WriteError(e.to_string()))?;
        Ok(())
    }
}

impl ConfigAdapter for JsonConfigAdapter {
    fn read_mcp_servers(&self, config_path: &Path) -> ConfigResult<Vec<McpServerConfig>> {
        if !config_path.exists() {
            return Ok(vec![]);
        }

        let content =
            fs::read_to_string(config_path).map_err(|e| ConfigError::ReadError(e.to_string()))?;
        let root: Value =
            serde_json::from_str(&content).map_err(|e| ConfigError::ParseError(e.to_string()))?;

        let mcp_value = match self.get_nested_value(&root) {
            Some(v) => v,
            None => return Ok(vec![]),
        };

        // MCP servers are stored as an object: { "server-name": { config } }
        let servers_obj = match mcp_value.as_object() {
            Some(obj) => obj,
            None => return Ok(vec![]),
        };

        let mut servers = Vec::new();
        for (name, config) in servers_obj {
            let command = config
                .get("command")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            let args = config.get("args").and_then(|v| v.as_array()).map(|arr| {
                arr.iter()
                    .filter_map(|v| v.as_str().map(|s| s.to_string()))
                    .collect()
            });
            let env = config.get("env").and_then(|v| v.as_object()).map(|obj| {
                obj.iter()
                    .filter_map(|(k, v)| v.as_str().map(|s| (k.clone(), s.to_string())))
                    .collect()
            });
            let url = config
                .get("url")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());

            let transport = if command.is_some() {
                "stdio".to_string()
            } else if url.is_some() {
                "sse".to_string()
            } else {
                "stdio".to_string()
            };

            let enabled = !config
                .get("disabled")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);

            servers.push(McpServerConfig {
                name: name.clone(),
                transport,
                command,
                args,
                env,
                url,
                enabled,
            });
        }

        Ok(servers)
    }

    fn write_mcp_servers(
        &self,
        config_path: &Path,
        servers: &[McpServerConfig],
    ) -> ConfigResult<()> {
        // Read existing config or create a new empty object
        let mut root: Value = if config_path.exists() {
            let content = fs::read_to_string(config_path)
                .map_err(|e| ConfigError::ReadError(e.to_string()))?;
            serde_json::from_str(&content).map_err(|e| ConfigError::ParseError(e.to_string()))?
        } else {
            Value::Object(serde_json::Map::new())
        };

        // Build the MCP servers object
        let mut servers_obj = serde_json::Map::new();
        for server in servers {
            let mut config = serde_json::Map::new();
            if let Some(ref cmd) = server.command {
                config.insert("command".into(), Value::String(cmd.clone()));
            }
            if let Some(ref args) = server.args {
                config.insert(
                    "args".into(),
                    Value::Array(args.iter().map(|a| Value::String(a.clone())).collect()),
                );
            }
            if let Some(ref env) = server.env {
                config.insert(
                    "env".into(),
                    Value::Object(
                        env.iter()
                            .map(|(k, v)| (k.clone(), Value::String(v.clone())))
                            .collect(),
                    ),
                );
            }
            if let Some(ref url) = server.url {
                config.insert("url".into(), Value::String(url.clone()));
            }
            if !server.enabled {
                config.insert("disabled".into(), Value::Bool(true));
            }
            servers_obj.insert(server.name.clone(), Value::Object(config));
        }

        self.set_nested_value(&mut root, Value::Object(servers_obj));

        // Backup existing file
        if config_path.exists() {
            let backup_path = config_path.with_extension("bak");
            let _ = fs::copy(config_path, &backup_path);
        }

        // Create parent directories if needed
        if let Some(parent) = config_path.parent() {
            fs::create_dir_all(parent).map_err(|e| ConfigError::WriteError(e.to_string()))?;
        }

        let content = serde_json::to_string_pretty(&root)
            .map_err(|e| ConfigError::WriteError(e.to_string()))?;
        self.atomic_write(config_path, &content)?;

        info!("Wrote MCP config to {:?}", config_path);
        Ok(())
    }

    fn validate(&self, config_path: &Path) -> ConfigResult<()> {
        if !config_path.exists() {
            return Err(ConfigError::FileNotFound(config_path.display().to_string()));
        }
        let content =
            fs::read_to_string(config_path).map_err(|e| ConfigError::ReadError(e.to_string()))?;
        let _: Value =
            serde_json::from_str(&content).map_err(|e| ConfigError::ParseError(e.to_string()))?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::NamedTempFile;

    fn make_temp_json(content: &str) -> NamedTempFile {
        let mut f = NamedTempFile::new().unwrap();
        f.write_all(content.as_bytes()).unwrap();
        f.flush().unwrap();
        f
    }

    #[test]
    fn test_read_claude_code_config() {
        let json = r#"{
            "mcpServers": {
                "my-server": {
                    "command": "npx",
                    "args": ["-y", "my-mcp-server"],
                    "env": { "API_KEY": "abc123" }
                }
            }
        }"#;
        let f = make_temp_json(json);
        let adapter = JsonConfigAdapter::new("mcpServers");
        let servers = adapter.read_mcp_servers(f.path()).unwrap();
        assert_eq!(servers.len(), 1);
        assert_eq!(servers[0].name, "my-server");
        assert_eq!(servers[0].transport, "stdio");
        assert_eq!(servers[0].command.as_deref(), Some("npx"));
        assert_eq!(
            servers[0].args.as_deref(),
            Some(["-y".to_string(), "my-mcp-server".to_string()].as_slice())
        );
        assert!(servers[0].enabled);
    }

    #[test]
    fn test_read_nested_key_path() {
        let json = r#"{
            "mcp": {
                "servers": {
                    "remote": {
                        "url": "https://example.com/mcp"
                    }
                }
            }
        }"#;
        let f = make_temp_json(json);
        let adapter = JsonConfigAdapter::new("mcp.servers");
        let servers = adapter.read_mcp_servers(f.path()).unwrap();
        assert_eq!(servers.len(), 1);
        assert_eq!(servers[0].name, "remote");
        assert_eq!(servers[0].transport, "sse");
        assert_eq!(servers[0].url.as_deref(), Some("https://example.com/mcp"));
    }

    #[test]
    fn test_read_missing_file_returns_empty() {
        let adapter = JsonConfigAdapter::new("mcpServers");
        let servers = adapter
            .read_mcp_servers(Path::new("/tmp/nonexistent_cloudcode_test.json"))
            .unwrap();
        assert!(servers.is_empty());
    }

    #[test]
    fn test_write_preserves_other_keys() {
        let json = r#"{"version": 1, "mcpServers": {}}"#;
        let f = make_temp_json(json);
        let adapter = JsonConfigAdapter::new("mcpServers");
        let server = McpServerConfig {
            name: "test".into(),
            transport: "stdio".into(),
            command: Some("echo".into()),
            args: Some(vec!["hello".into()]),
            env: None,
            url: None,
            enabled: true,
        };
        adapter.write_mcp_servers(f.path(), &[server]).unwrap();

        let content = fs::read_to_string(f.path()).unwrap();
        let root: Value = serde_json::from_str(&content).unwrap();
        // "version" key should still be present
        assert_eq!(root.get("version").and_then(|v| v.as_i64()), Some(1));
        // MCP server should be present
        assert!(root["mcpServers"]["test"]["command"].is_string());
    }
}
