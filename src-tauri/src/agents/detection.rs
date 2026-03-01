use log::{debug, info, warn};
use std::path::PathBuf;
use std::process::Command;

#[derive(Debug, Clone)]
pub struct DetectionResult {
    pub agent_id: String,
    pub binary_path: PathBuf,
    pub version: Option<String>,
    pub is_available: bool,
}

pub fn detect_agent(
    binary_name: &str,
    agent_id: &str,
    version_args: &[String],
) -> Option<DetectionResult> {
    let binary_path = match which::which(binary_name) {
        Ok(path) => path,
        Err(_) => {
            debug!(
                "Agent '{}' binary '{}' not found in PATH",
                agent_id, binary_name
            );
            return None;
        }
    };

    info!("Found agent '{}' at {:?}", agent_id, binary_path);

    let version = get_version(&binary_path, version_args);

    Some(DetectionResult {
        agent_id: agent_id.to_string(),
        binary_path,
        version,
        is_available: true,
    })
}

pub fn detect_all_agents(agents: &[super::harness::AgentHarness]) -> Vec<DetectionResult> {
    agents
        .iter()
        .filter_map(|agent| detect_agent(&agent.binary_name, &agent.id, &agent.version_args))
        .collect()
}

fn get_version(binary_path: &PathBuf, version_args: &[String]) -> Option<String> {
    if version_args.is_empty() {
        return None;
    }

    let output = Command::new(binary_path).args(version_args).output().ok()?;

    if output.status.success() {
        let stdout = String::from_utf8_lossy(&output.stdout);
        let stderr = String::from_utf8_lossy(&output.stderr);
        let version_str = if stdout.trim().is_empty() {
            stderr
        } else {
            stdout
        };
        let version = version_str.lines().next()?.trim().to_string();
        if !version.is_empty() {
            Some(version)
        } else {
            None
        }
    } else {
        warn!("Version detection failed for {:?}", binary_path);
        None
    }
}

pub fn expand_tilde(path: &str) -> String {
    if path.starts_with("~/") {
        if let Some(home) = dirs::home_dir() {
            return path.replacen("~", &home.to_string_lossy(), 1);
        }
    }
    path.to_string()
}

pub fn config_exists(config_path: &str) -> bool {
    let expanded = expand_tilde(config_path);
    std::path::Path::new(&expanded).exists()
}
