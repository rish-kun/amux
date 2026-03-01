use tauri::State;

use crate::db::{Database, DbError};
use crate::models::{ApiKey, AppSetting};

use super::CommandError;

#[tauri::command]
pub fn get_setting(
    db: State<'_, Database>,
    key: String,
) -> Result<Option<AppSetting>, CommandError> {
    match db.get_setting(&key) {
        Ok(setting) => Ok(Some(setting)),
        Err(DbError::NotFound(_)) => Ok(None),
        Err(e) => Err(e.into()),
    }
}

#[tauri::command]
pub fn set_setting(
    db: State<'_, Database>,
    key: String,
    value: String,
) -> Result<AppSetting, CommandError> {
    Ok(db.set_setting(&key, &value)?)
}

#[tauri::command]
pub fn get_all_settings(db: State<'_, Database>) -> Result<Vec<AppSetting>, CommandError> {
    Ok(db.get_all_settings()?)
}

#[tauri::command]
pub fn list_api_keys(db: State<'_, Database>) -> Result<Vec<ApiKey>, CommandError> {
    Ok(db.list_api_keys()?)
}

#[tauri::command]
pub fn set_api_key(
    db: State<'_, Database>,
    provider: String,
    key_encrypted: String,
) -> Result<ApiKey, CommandError> {
    Ok(db.set_api_key(&provider, &key_encrypted)?)
}

#[tauri::command]
pub fn delete_api_key(db: State<'_, Database>, provider: String) -> Result<(), CommandError> {
    Ok(db.delete_api_key(&provider)?)
}
