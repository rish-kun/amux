use std::collections::HashMap;
use std::fs;
use std::path::Path;

use log::info;
use serde_yaml::Value;

use super::adapter::{ConfigAdapter, ConfigError, ConfigResult, McpServerConfig};

/// YAML config adapter for agents that store MCP config in YAML files
/// (Goose).
pub struct YamlConfigAdapter {
    /// Dot-separated key path to MCP servers in the YAML
    /// e.g. "extensions"
    mcp_key_path: String,
}

impl YamlConfigAdapter {
    pub fn new(mcp_key_path: &str) -> Self {
        Self {
            mcp_key_path: mcp_key_path.to_string(),
        }
    }

    /// Navigate to a nested key in a YAML value using the dot-separated key path.
    fn get_nested_value<'a>(&self, root: &'a Value) -> Option<&'a Value> {
        let keys: Vec<&str> = self.mcp_key_path.split('.').collect();
        let mut current = root;
        for key in keys {
            current = current.get(key)?;
        }
        Some(current)
    }

    /// Set a nested key in a YAML value, creating intermediate mappings as needed.
    fn set_nested_value(&self, root: &mut Value, value: Value) {
        let keys: Vec<&str> = self.mcp_key_path.split('.').collect();
        let mut current = root;
        for (i, key) in keys.iter().enumerate() {
            if i == keys.len() - 1 {
                if let Value::Mapping(map) = current {
                    map.insert(Value::String(key.to_string()), value);
                }
                return;
            }
            // Ensure intermediate mappings exist
            if let Value::Mapping(map) = current {
                let yaml_key = Value::String(key.to_string());
                if !map.contains_key(&yaml_key)
                    || !map.get(&yaml_key).map_or(false, |v| v.is_mapping())
                {
                    map.insert(yaml_key.clone(), Value::Mapping(serde_yaml::Mapping::new()));
                }
                current = map.get_mut(&yaml_key).unwrap();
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

    /// Parse a YAML mapping entry into an McpServerConfig.
    fn parse_server_entry(&self, name: &str, config: &serde_yaml::Mapping) -> McpServerConfig {
        let command = config
            .get("command")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        let args = config.get("args").and_then(|v| v.as_sequence()).map(|seq| {
            seq.iter()
                .filter_map(|v| v.as_str().map(|s| s.to_string()))
                .collect()
        });
        let env = config.get("env").and_then(|v| v.as_mapping()).map(|m| {
            m.iter()
                .filter_map(|(k, v)| {
                    let key = k.as_str()?.to_string();
                    let val = v.as_str()?.to_string();
                    Some((key, val))
                })
                .collect::<HashMap<String, String>>()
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

    /// Convert an McpServerConfig into a YAML mapping.
    fn server_to_yaml_mapping(&self, server: &McpServerConfig) -> serde_yaml::Mapping {
        let mut map = serde_yaml::Mapping::new();
        if let Some(ref cmd) = server.command {
            map.insert(Value::String("command".into()), Value::String(cmd.clone()));
        }
        if let Some(ref args) = server.args {
            map.insert(
                Value::String("args".into()),
                Value::Sequence(args.iter().map(|a| Value::String(a.clone())).collect()),
            );
        }
        if let Some(ref env) = server.env {
            let mut env_map = serde_yaml::Mapping::new();
            for (k, v) in env {
                env_map.insert(Value::String(k.clone()), Value::String(v.clone()));
            }
            map.insert(Value::String("env".into()), Value::Mapping(env_map));
        }
        if let Some(ref url) = server.url {
            map.insert(Value::String("url".into()), Value::String(url.clone()));
        }
        if !server.enabled {
            map.insert(Value::String("disabled".into()), Value::Bool(true));
        }
        map
    }
}

impl ConfigAdapter for YamlConfigAdapter {
    fn read_mcp_servers(&self, config_path: &Path) -> ConfigResult<Vec<McpServerConfig>> {
        if !config_path.exists() {
            return Ok(vec![]);
        }

        let content =
            fs::read_to_string(config_path).map_err(|e| ConfigError::ReadError(e.to_string()))?;

        // Handle empty files
        if content.trim().is_empty() {
            return Ok(vec![]);
        }

        let root: Value =
            serde_yaml::from_str(&content).map_err(|e| ConfigError::ParseError(e.to_string()))?;

        let mcp_value = match self.get_nested_value(&root) {
            Some(v) => v,
            None => return Ok(vec![]),
        };

        // MCP servers are stored as a mapping: { server-name: { config } }
        let servers_mapping = match mcp_value.as_mapping() {
            Some(m) => m,
            None => return Ok(vec![]),
        };

        let mut servers = Vec::new();
        for (name_val, config_val) in servers_mapping {
            let name = match name_val.as_str() {
                Some(n) => n,
                None => continue,
            };
            if let Some(config_map) = config_val.as_mapping() {
                servers.push(self.parse_server_entry(name, config_map));
            }
        }

        Ok(servers)
    }

    fn write_mcp_servers(
        &self,
        config_path: &Path,
        servers: &[McpServerConfig],
    ) -> ConfigResult<()> {
        // Read existing config or create a new empty mapping
        let mut root: Value = if config_path.exists() {
            let content = fs::read_to_string(config_path)
                .map_err(|e| ConfigError::ReadError(e.to_string()))?;
            if content.trim().is_empty() {
                Value::Mapping(serde_yaml::Mapping::new())
            } else {
                serde_yaml::from_str(&content)
                    .map_err(|e| ConfigError::ParseError(e.to_string()))?
            }
        } else {
            Value::Mapping(serde_yaml::Mapping::new())
        };

        // Build the MCP servers mapping
        let mut servers_mapping = serde_yaml::Mapping::new();
        for server in servers {
            servers_mapping.insert(
                Value::String(server.name.clone()),
                Value::Mapping(self.server_to_yaml_mapping(server)),
            );
        }

        self.set_nested_value(&mut root, Value::Mapping(servers_mapping));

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
            serde_yaml::to_string(&root).map_err(|e| ConfigError::WriteError(e.to_string()))?;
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
            serde_yaml::from_str(&content).map_err(|e| ConfigError::ParseError(e.to_string()))?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::NamedTempFile;

    fn make_temp_yaml(content: &str) -> NamedTempFile {
        let mut f = NamedTempFile::new().unwrap();
        f.write_all(content.as_bytes()).unwrap();
        f.flush().unwrap();
        f
    }

    #[test]
    fn test_read_goose_config() {
        let yaml = r#"
extensions:
  my-server:
    command: npx
    args:
      - "-y"
      - my-mcp-server
    env:
      API_KEY: abc123
"#;
        let f = make_temp_yaml(yaml);
        let adapter = YamlConfigAdapter::new("extensions");
        let servers = adapter.read_mcp_servers(f.path()).unwrap();
        assert_eq!(servers.len(), 1);
        assert_eq!(servers[0].name, "my-server");
        assert_eq!(servers[0].transport, "stdio");
        assert_eq!(servers[0].command.as_deref(), Some("npx"));
        assert!(servers[0].enabled);
    }

    #[test]
    fn test_read_missing_file_returns_empty() {
        let adapter = YamlConfigAdapter::new("extensions");
        let servers = adapter
            .read_mcp_servers(Path::new("/tmp/nonexistent_cloudcode_test.yaml"))
            .unwrap();
        assert!(servers.is_empty());
    }

    #[test]
    fn test_write_preserves_other_keys() {
        let yaml = "version: 1\nextensions: {}\n";
        let f = make_temp_yaml(yaml);
        let adapter = YamlConfigAdapter::new("extensions");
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
        let root: Value = serde_yaml::from_str(&content).unwrap();
        // "version" key should still be present
        assert_eq!(root.get("version").and_then(|v| v.as_u64()), Some(1));
        // MCP server should be present
        assert!(root["extensions"]["test"]["command"].as_str().is_some());
    }
}
