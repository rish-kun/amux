use tauri::State;

use crate::db::Database;
use crate::models::{CreateSkill, Skill};

use super::CommandError;

#[tauri::command]
pub fn list_skills(
    db: State<'_, Database>,
    agent_id: Option<String>,
) -> Result<Vec<Skill>, CommandError> {
    Ok(db.list_skills(agent_id.as_deref())?)
}

#[tauri::command]
pub fn add_skill(db: State<'_, Database>, input: CreateSkill) -> Result<Skill, CommandError> {
    Ok(db.create_skill(input)?)
}

#[tauri::command]
pub fn remove_skill(db: State<'_, Database>, id: String) -> Result<(), CommandError> {
    Ok(db.delete_skill(&id)?)
}

#[tauri::command]
pub fn toggle_skill(
    db: State<'_, Database>,
    id: String,
    enabled: bool,
) -> Result<Skill, CommandError> {
    Ok(db.update_skill_enabled(&id, enabled)?)
}
