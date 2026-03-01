use std::fs;
use std::path::Path;

use log::info;
use toml::Value;

use super::adapter::{ConfigAdapter, ConfigError, ConfigResult, McpServerConfig};

/// TOML config adapter for agents that store MCP config in TOML files
/// (Codex CLI).
pub struct TomlConfigAdapter {
    /// Dot-separated key path to MCP servers in the TOML
    /// e.g. "mcp_servers"
    mcp_key_path: String,
}

impl TomlConfigAdapter {
    pub fn new(mcp_key_path: &str) -> Self {
        Self {
            mcp_key_path: mcp_key_path.to_string(),
        }
    }

    /// Navigate to a nested key in a TOML value using the dot-separated key path.
    fn get_nested_value<'a>(&self, root: &'a Value) -> Option<&'a Value> {
        let keys: Vec<&str> = self.mcp_key_path.split('.').collect();
        let mut current = root;
        for key in keys {
            current = current.get(key)?;
        }
        Some(current)
    }

    /// Set a nested key in a TOML value, creating intermediate tables as needed.
    fn set_nested_value(&self, root: &mut Value, value: Value) {
        let keys: Vec<&str> = self.mcp_key_path.split('.').collect();
        let mut current = root;
        for (i, key) in keys.iter().enumerate() {
            if i == keys.len() - 1 {
                if let Value::Table(table) = current {
                    table.insert(key.to_string(), value);
                }
                return;
            }
            // Ensure intermediate tables exist
            if let Value::Table(table) = current {
                if !table.contains_key(*key) || !table[*key].is_table() {
                    table.insert(key.to_string(), Value::Table(toml::map::Map::new()));
                }
                current = table.get_mut(*key).unwrap();
            }
        }
    }

    /// Atomic write: write to a temp file then rename.
    fn atomic_write(&self, path: &Path, content: &str) -> ConfigResult<()> {
        let temp_path = path.with_extension("tmp");
        fs::write(&temp_path, content).map_err(|e| ConfigError::WriteError(e.to_string()))?;
        fs::rename(&temp_path, path).map_err(|e| ConfigError::WriteError(e.to_string()))?;
        Ok(())
    }

    /// Parse a TOML table entry into an McpServerConfig.
    fn parse_server_entry(
        &self,
        name: &str,
        config: &toml::map::Map<String, Value>,
    ) -> McpServerConfig {
        let command = config
            .get("command")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        let args = config.get("args").and_then(|v| v.as_array()).map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(|s| s.to_string()))
                .collect()
        });
        let env = config.get("env").and_then(|v| v.as_table()).map(|tbl| {
            tbl.iter()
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

        McpServerConfig {
            name: name.to_string(),
            transport,
            command,
            args,
            env,
            url,
            enabled,
        }
    }

    /// Convert an McpServerConfig into a TOML table.
    fn server_to_toml_table(&self, server: &McpServerConfig) -> toml::map::Map<String, Value> {
        let mut table = toml::map::Map::new();
        if let Some(ref cmd) = server.command {
            table.insert("command".into(), Value::String(cmd.clone()));
        }
        if let Some(ref args) = server.args {
            table.insert(
                "args".into(),
                Value::Array(args.iter().map(|a| Value::String(a.clone())).collect()),
            );
        }
        if let Some(ref env) = server.env {
            let env_table: toml::map::Map<String, Value> = env
                .iter()
                .map(|(k, v)| (k.clone(), Value::String(v.clone())))
                .collect();
            table.insert("env".into(), Value::Table(env_table));
        }
        if let Some(ref url) = server.url {
            table.insert("url".into(), Value::String(url.clone()));
        }
        if !server.enabled {
            table.insert("disabled".into(), Value::Boolean(true));
        }
        table
    }
}

impl ConfigAdapter for TomlConfigAdapter {
    fn read_mcp_servers(&self, config_path: &Path) -> ConfigResult<Vec<McpServerConfig>> {
        if !config_path.exists() {
            return Ok(vec![]);
        }

        let content =
            fs::read_to_string(config_path).map_err(|e| ConfigError::ReadError(e.to_string()))?;
        let root: Value = content
            .parse::<Value>()
            .map_err(|e| ConfigError::ParseError(e.to_string()))?;

        let mcp_value = match self.get_nested_value(&root) {
            Some(v) => v,
            None => return Ok(vec![]),
        };

        // MCP servers are stored as a table: [mcp_servers.server-name]
        let servers_table = match mcp_value.as_table() {
            Some(tbl) => tbl,
            None => return Ok(vec![]),
        };

        let mut servers = Vec::new();
        for (name, config) in servers_table {
            if let Some(config_table) = config.as_table() {
                servers.push(self.parse_server_entry(name, config_table));
            }
        }

        Ok(servers)
    }

    fn write_mcp_servers(
        &self,
        config_path: &Path,
        servers: &[McpServerConfig],
    ) -> ConfigResult<()> {
        // Read existing config or create a new empty table
        let mut root: Value = if config_path.exists() {
            let content = fs::read_to_string(config_path)
                .map_err(|e| ConfigError::ReadError(e.to_string()))?;
            content
                .parse::<Value>()
                .map_err(|e| ConfigError::ParseError(e.to_string()))?
        } else {
            Value::Table(toml::map::Map::new())
        };

        // Build the MCP servers table
        let mut servers_table = toml::map::Map::new();
        for server in servers {
            servers_table.insert(
                server.name.clone(),
                Value::Table(self.server_to_toml_table(server)),
            );
        }

        self.set_nested_value(&mut root, Value::Table(servers_table));

        // Backup existing file
        if config_path.exists() {
            let backup_path = config_path.with_extension("bak");
            let _ = fs::copy(config_path, &backup_path);
        }

        // Create parent directories if needed
        if let Some(parent) = config_path.parent() {
            fs::create_dir_all(parent).map_err(|e| ConfigError::WriteError(e.to_string()))?;
        }

        let content =
            toml::to_string_pretty(&root).map_err(|e| ConfigError::WriteError(e.to_string()))?;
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
        let _: Value = content
            .parse::<Value>()
            .map_err(|e| ConfigError::ParseError(e.to_string()))?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::NamedTempFile;

    fn make_temp_toml(content: &str) -> NamedTempFile {
        let mut f = NamedTempFile::new().unwrap();
        f.write_all(content.as_bytes()).unwrap();
        f.flush().unwrap();
        f
    }

    #[test]
    fn test_read_codex_config() {
        let toml_str = r#"
[mcp_servers.my-server]
command = "npx"
args = ["-y", "my-mcp-server"]

[mcp_servers.my-server.env]
API_KEY = "abc123"
"#;
        let f = make_temp_toml(toml_str);
        let adapter = TomlConfigAdapter::new("mcp_servers");
        let servers = adapter.read_mcp_servers(f.path()).unwrap();
        assert_eq!(servers.len(), 1);
        assert_eq!(servers[0].name, "my-server");
        assert_eq!(servers[0].transport, "stdio");
        assert_eq!(servers[0].command.as_deref(), Some("npx"));
        assert!(servers[0].enabled);
    }

    #[test]
    fn test_read_missing_file_returns_empty() {
        let adapter = TomlConfigAdapter::new("mcp_servers");
        let servers = adapter
            .read_mcp_servers(Path::new("/tmp/nonexistent_cloudcode_test.toml"))
            .unwrap();
        assert!(servers.is_empty());
    }

    #[test]
    fn test_write_preserves_other_keys() {
        let toml_str = r#"
model = "gpt-4"

[mcp_servers]
"#;
        let f = make_temp_toml(toml_str);
        let adapter = TomlConfigAdapter::new("mcp_servers");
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
        let root: Value = content.parse().unwrap();
        // "model" key should still be present
        assert_eq!(root.get("model").and_then(|v| v.as_str()), Some("gpt-4"));
        // MCP server should be present
        assert!(root["mcp_servers"]["test"]["command"].is_str());
    }
}
