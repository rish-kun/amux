use tauri::State;

use crate::db::Database;
use crate::mcp::adapter::McpServerConfig;
use crate::mcp::manager::McpConfigManager;
use crate::models::{CreateMcpServer, McpServer};

use super::CommandError;

#[tauri::command]
pub fn list_mcp_servers(
    db: State<'_, Database>,
    agent_id: Option<String>,
) -> Result<Vec<McpServer>, CommandError> {
    Ok(db.list_mcp_servers(agent_id.as_deref())?)
}

#[tauri::command]
pub fn add_mcp_server(
    db: State<'_, Database>,
    input: CreateMcpServer,
) -> Result<McpServer, CommandError> {
    Ok(db.create_mcp_server(input)?)
}

#[tauri::command]
pub fn remove_mcp_server(db: State<'_, Database>, id: String) -> Result<(), CommandError> {
    Ok(db.delete_mcp_server(&id)?)
}

#[tauri::command]
pub fn toggle_mcp_server(
    db: State<'_, Database>,
    id: String,
    enabled: bool,
) -> Result<McpServer, CommandError> {
    Ok(db.update_mcp_server_enabled(&id, enabled)?)
}

/// Sync an MCP server to an agent's native config file.
#[tauri::command]
pub fn sync_mcp_to_agent(
    mcp_manager: State<'_, McpConfigManager>,
    agent_id: String,
    server: McpServerConfig,
) -> Result<(), CommandError> {
    mcp_manager.add_server(&agent_id, &server)?;
    Ok(())
}

/// Read MCP servers from an agent's native config file.
#[tauri::command]
pub fn read_agent_mcp_config(
    mcp_manager: State<'_, McpConfigManager>,
    agent_id: String,
) -> Result<Vec<McpServerConfig>, CommandError> {
    Ok(mcp_manager.read_servers(&agent_id)?)
}
