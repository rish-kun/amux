use tauri::State;

use crate::agents::harness::AgentHarness;
use crate::agents::registry::{AgentRegistry, RegisteredAgent};

use super::CommandError;

#[tauri::command]
pub fn list_agents(
    registry: State<'_, AgentRegistry>,
) -> Result<Vec<RegisteredAgent>, CommandError> {
    Ok(registry.list_agents())
}

#[tauri::command]
pub fn detect_agents(
    registry: State<'_, AgentRegistry>,
) -> Result<Vec<RegisteredAgent>, CommandError> {
    registry.rescan();
    Ok(registry.available_agents())
}

#[tauri::command]
pub fn add_agent(
    registry: State<'_, AgentRegistry>,
    id: String,
    display_name: String,
    binary_path: String,
    acp_args: Vec<String>,
) -> Result<(), CommandError> {
    let harness = AgentHarness {
        id,
        display_name,
        binary_name: String::new(),
        acp_args,
        config_path: None,
        config_format: None,
        version_args: vec!["--version".to_string()],
        supports_acp: true,
        mcp_config_key: None,
    };
    registry.add_manual_agent(harness, binary_path);
    Ok(())
}

#[tauri::command]
pub fn remove_agent(registry: State<'_, AgentRegistry>, id: String) -> Result<(), CommandError> {
    registry.remove_agent(&id);
    Ok(())
}
