use tauri::{AppHandle, Emitter, State};

use crate::acp::client::AcpManager;
use crate::agents::registry::AgentRegistry;
use crate::db::Database;
use crate::models::CreateChatMessage;
use crate::notifications;

use super::CommandError;

#[tauri::command]
pub async fn send_prompt(
    app_handle: AppHandle,
    acp: State<'_, AcpManager>,
    db: State<'_, Database>,
    agent_id: String,
    session_id: String,
    content: String,
) -> Result<(), CommandError> {
    // Store user message in DB
    let user_msg = db.create_message(CreateChatMessage {
        session_id: session_id.clone(),
        role: "user".to_string(),
        content: content.clone(),
        content_type: Some("text".to_string()),
        tool_call_id: None,
        tool_name: None,
        tool_kind: None,
        stop_reason: None,
        token_usage: None,
        model: None,
    })?;

    // Emit user message to frontend so it appears immediately
    let _ = app_handle.emit("agent:user_message_stored", &user_msg);

    // Send to agent via ACP (this blocks until the agent finishes responding)
    let result = acp.send_prompt(&agent_id, &content).await;

    // Collect accumulated content and store assistant message
    let accumulated = acp.take_accumulated_content(&agent_id).await;

    match result {
        Ok(()) => {
            if let Some(assistant_content) = accumulated {
                if !assistant_content.is_empty() {
                    // Store assistant message in DB
                    let assistant_msg = db.create_message(CreateChatMessage {
                        session_id: session_id.clone(),
                        role: "assistant".to_string(),
                        content: assistant_content,
                        content_type: Some("text".to_string()),
                        tool_call_id: None,
                        tool_name: None,
                        tool_kind: None,
                        stop_reason: Some("end_turn".to_string()),
                        token_usage: None,
                        model: None,
                    })?;

                    // Emit message complete event
                    let _ = app_handle.emit("agent:message_complete", &serde_json::json!({
                        "session_id": session_id,
                        "message": assistant_msg,
                    }));
                }
            }

            // Emit session end
            let _ = app_handle.emit("agent:prompt_complete", &serde_json::json!({
                "session_id": session_id,
                "status": "complete",
            }));

            // Send native OS notification (only when window is not focused)
            notifications::notify_prompt_complete(&app_handle, None);

            Ok(())
        }
        Err(e) => {
            let error_str = e.to_string();

            // Emit error event
            let _ = app_handle.emit("agent:prompt_error", &serde_json::json!({
                "session_id": session_id,
                "error": error_str,
            }));

            // Send native OS notification for errors
            notifications::notify_error(&app_handle, &error_str);

            Err(e.into())
        }
    }
}

#[tauri::command]
pub async fn connect_agent(
    acp: State<'_, AcpManager>,
    registry: State<'_, AgentRegistry>,
    agent_id: String,
    working_dir: String,
) -> Result<String, CommandError> {
    let cli_path = registry.get_cli_path(&agent_id).ok_or(CommandError {
        message: format!("Agent '{}' not found or not available", agent_id),
        code: "AGENT_NOT_FOUND".to_string(),
    })?;
    let acp_args = registry.get_acp_args(&agent_id).unwrap_or_default();
    let acp_args_refs: Vec<&str> = acp_args.iter().map(|s| s.as_str()).collect();

    acp.connect_agent(&agent_id, &cli_path, &acp_args_refs, &working_dir)
        .await?;

    // Return the ACP session ID
    let session_id = acp.get_session_id(&agent_id).await.unwrap_or_default();
    Ok(session_id)
}

#[tauri::command]
pub async fn disconnect_agent(
    acp: State<'_, AcpManager>,
    agent_id: String,
) -> Result<(), CommandError> {
    acp.disconnect_agent(&agent_id).await?;
    Ok(())
}

#[tauri::command]
pub async fn cancel_prompt(
    app_handle: AppHandle,
    acp: State<'_, AcpManager>,
    agent_id: String,
    session_id: String,
) -> Result<(), CommandError> {
    acp.cancel_prompt(&agent_id).await?;

    let _ = app_handle.emit("agent:prompt_complete", &serde_json::json!({
        "session_id": session_id,
        "status": "cancelled",
    }));

    Ok(())
}

#[tauri::command]
pub async fn respond_to_permission(
    acp: State<'_, AcpManager>,
    agent_id: String,
    request_id: String,
    approved: bool,
) -> Result<(), CommandError> {
    acp.respond_to_permission(&agent_id, &request_id, approved)
        .await?;
    Ok(())
}

#[tauri::command]
pub async fn connected_agents(acp: State<'_, AcpManager>) -> Result<Vec<String>, CommandError> {
    Ok(acp.connected_agents().await)
}

#[tauri::command]
pub async fn switch_agent(
    app_handle: AppHandle,
    acp: State<'_, AcpManager>,
    registry: State<'_, AgentRegistry>,
    db: State<'_, Database>,
    session_id: String,
    old_agent_id: String,
    new_agent_id: String,
    working_dir: String,
) -> Result<(), CommandError> {
    // Disconnect old agent (ignore errors if not connected)
    let _ = acp.disconnect_agent(&old_agent_id).await;

    // Connect new agent
    let cli_path = registry.get_cli_path(&new_agent_id).ok_or(CommandError {
        message: format!("Agent '{}' not found or not available", new_agent_id),
        code: "AGENT_NOT_FOUND".to_string(),
    })?;
    let acp_args = registry.get_acp_args(&new_agent_id).unwrap_or_default();
    let acp_args_refs: Vec<&str> = acp_args.iter().map(|s| s.as_str()).collect();

    acp.connect_agent(&new_agent_id, &cli_path, &acp_args_refs, &working_dir)
        .await?;

    // Get display names for the system message
    let old_name = registry
        .get_agent(&old_agent_id)
        .map(|a| a.harness.display_name.clone())
        .unwrap_or_else(|| old_agent_id.clone());
    let new_name = registry
        .get_agent(&new_agent_id)
        .map(|a| a.harness.display_name.clone())
        .unwrap_or_else(|| new_agent_id.clone());

    // Store system message
    let system_msg = db.create_message(CreateChatMessage {
        session_id: session_id.clone(),
        role: "system".to_string(),
        content: format!("Switched from {} to {}", old_name, new_name),
        content_type: Some("agent_switch".to_string()),
        tool_call_id: None,
        tool_name: None,
        tool_kind: None,
        stop_reason: None,
        token_usage: None,
        model: None,
    })?;

    // Update session agent_id
    db.update_session_agent(&session_id, &new_agent_id)?;

    // Emit event
    let _ = app_handle.emit(
        "agent:switched",
        &serde_json::json!({
            "session_id": session_id,
            "old_agent_id": old_agent_id,
            "new_agent_id": new_agent_id,
            "message": system_msg,
        }),
    );

    // Send native OS notification for agent switch
    notifications::notify_agent_switch(&app_handle, &old_name, &new_name);

    Ok(())
}
