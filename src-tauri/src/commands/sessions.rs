use tauri::State;

use crate::db::Database;
use crate::models::{ChatMessage, ChatSession, CreateChatSession};

use super::CommandError;

#[tauri::command]
pub fn list_sessions(
    db: State<'_, Database>,
    project_id: String,
) -> Result<Vec<ChatSession>, CommandError> {
    Ok(db.list_sessions_for_project(&project_id)?)
}

#[tauri::command]
pub fn create_session(
    db: State<'_, Database>,
    project_id: String,
    agent_id: String,
    title: Option<String>,
) -> Result<ChatSession, CommandError> {
    Ok(db.create_session(CreateChatSession {
        project_id,
        agent_id,
        title,
    })?)
}

#[tauri::command]
pub fn get_session_messages(
    db: State<'_, Database>,
    session_id: String,
) -> Result<Vec<ChatMessage>, CommandError> {
    Ok(db.list_messages_for_session(&session_id)?)
}

#[tauri::command]
pub fn update_session_title(
    db: State<'_, Database>,
    id: String,
    title: String,
) -> Result<ChatSession, CommandError> {
    Ok(db.update_session_title(&id, &title)?)
}

#[tauri::command]
pub fn delete_session(db: State<'_, Database>, id: String) -> Result<(), CommandError> {
    Ok(db.delete_session(&id)?)
}

#[tauri::command]
pub fn search_messages(
    db: State<'_, Database>,
    query: String,
) -> Result<Vec<ChatMessage>, CommandError> {
    Ok(db.search_messages(&query)?)
}
