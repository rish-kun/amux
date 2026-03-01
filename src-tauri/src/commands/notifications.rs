use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

use crate::db::Database;
use crate::notifications::{self, settings};

use super::CommandError;

/// All notification preference settings in one struct for the frontend.
#[derive(Debug, Serialize, Deserialize)]
pub struct NotificationSettings {
    pub enabled: bool,
    pub prompt_complete: bool,
    pub permission_request: bool,
    pub error: bool,
    pub agent_switch: bool,
}

fn get_bool(db: &Database, key: &str, default: bool) -> bool {
    match db.get_setting(key) {
        Ok(s) => s.value == "true",
        Err(_) => default,
    }
}

/// Returns all notification preferences at once.
#[tauri::command]
pub fn get_notification_settings(
    db: State<'_, Database>,
) -> Result<NotificationSettings, CommandError> {
    Ok(NotificationSettings {
        enabled: get_bool(&db, settings::NOTIFICATIONS_ENABLED, true),
        prompt_complete: get_bool(&db, settings::NOTIFY_PROMPT_COMPLETE, true),
        permission_request: get_bool(&db, settings::NOTIFY_PERMISSION_REQUEST, true),
        error: get_bool(&db, settings::NOTIFY_ERROR, true),
        agent_switch: get_bool(&db, settings::NOTIFY_AGENT_SWITCH, false),
    })
}

/// Update a single notification preference.
#[tauri::command]
pub fn set_notification_setting(
    db: State<'_, Database>,
    key: String,
    value: bool,
) -> Result<(), CommandError> {
    // Validate the key is one of the known notification settings
    let valid_keys = [
        settings::NOTIFICATIONS_ENABLED,
        settings::NOTIFY_PROMPT_COMPLETE,
        settings::NOTIFY_PERMISSION_REQUEST,
        settings::NOTIFY_ERROR,
        settings::NOTIFY_AGENT_SWITCH,
    ];

    if !valid_keys.contains(&key.as_str()) {
        return Err(CommandError {
            message: format!("Unknown notification setting: {}", key),
            code: "INVALID_SETTING".to_string(),
        });
    }

    let value_str = if value { "true" } else { "false" };
    db.set_setting(&key, value_str)?;
    Ok(())
}

/// Focus the main window (called when user clicks a notification).
#[tauri::command]
pub fn focus_window(app_handle: AppHandle) -> Result<(), CommandError> {
    notifications::focus_main_window(&app_handle);
    Ok(())
}
