use tauri::State;

use crate::db::Database;
use crate::models::{CreateProject, Project};

use super::CommandError;

#[tauri::command]
pub fn list_projects(db: State<'_, Database>) -> Result<Vec<Project>, CommandError> {
    Ok(db.list_projects()?)
}

#[tauri::command]
pub fn add_project(
    db: State<'_, Database>,
    name: String,
    path: String,
    default_agent_id: Option<String>,
) -> Result<Project, CommandError> {
    Ok(db.create_project(CreateProject {
        name,
        path,
        default_agent_id,
    })?)
}

#[tauri::command]
pub fn remove_project(db: State<'_, Database>, id: String) -> Result<(), CommandError> {
    Ok(db.delete_project(&id)?)
}

#[tauri::command]
pub fn get_project(db: State<'_, Database>, id: String) -> Result<Project, CommandError> {
    Ok(db.get_project(&id)?)
}

#[tauri::command]
pub fn open_project(db: State<'_, Database>, id: String) -> Result<(), CommandError> {
    Ok(db.update_project_last_opened(&id)?)
}
