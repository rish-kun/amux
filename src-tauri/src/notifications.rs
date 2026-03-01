//! Native OS notification service for CloudCode.
//!
//! Sends native desktop notifications for key events (prompt complete, permission
//! request, errors) when the app window is not focused. Respects user preferences
//! stored in the `app_settings` table.

use log::{debug, warn};
use tauri::{AppHandle, Manager, Runtime, WebviewWindow};
use tauri_plugin_notification::NotificationExt;

use crate::db::Database;

/// Setting keys for notification preferences (stored in `app_settings` table).
pub mod settings {
    pub const NOTIFICATIONS_ENABLED: &str = "notifications_enabled";
    pub const NOTIFY_PROMPT_COMPLETE: &str = "notify_prompt_complete";
    pub const NOTIFY_PERMISSION_REQUEST: &str = "notify_permission_request";
    pub const NOTIFY_ERROR: &str = "notify_error";
    pub const NOTIFY_AGENT_SWITCH: &str = "notify_agent_switch";
}

/// Checks whether the main window is currently focused.
fn is_window_focused<R: Runtime>(app: &AppHandle<R>) -> bool {
    app.get_webview_window("main")
        .and_then(|w: WebviewWindow<R>| w.is_focused().ok())
        .unwrap_or(false)
}

/// Reads a boolean setting from the database, defaulting to `default` if not found.
fn get_bool_setting(db: &Database, key: &str, default: bool) -> bool {
    match db.get_setting(key) {
        Ok(setting) => setting.value == "true",
        Err(_) => default,
    }
}

/// Send a native notification for prompt completion.
///
/// Only fires if the window is not focused and user preferences allow it.
pub fn notify_prompt_complete<R: Runtime>(app: &AppHandle<R>, session_title: Option<&str>) {
    let db = match app.try_state::<Database>() {
        Some(db) => db,
        None => return,
    };

    if !get_bool_setting(&db, settings::NOTIFICATIONS_ENABLED, true) {
        return;
    }
    if !get_bool_setting(&db, settings::NOTIFY_PROMPT_COMPLETE, true) {
        return;
    }
    if is_window_focused(app) {
        debug!("Window focused — skipping prompt_complete notification");
        return;
    }

    let body = match session_title {
        Some(title) => format!("Response ready in \"{}\"", title),
        None => "Agent has finished responding".to_string(),
    };

    if let Err(e) = app
        .notification()
        .builder()
        .title("Prompt Complete")
        .body(body)
        .show()
    {
        warn!("Failed to send prompt_complete notification: {}", e);
    }
}

/// Send a native notification for a permission request from the agent.
pub fn notify_permission_request<R: Runtime>(app: &AppHandle<R>, tool_name: &str) {
    let db = match app.try_state::<Database>() {
        Some(db) => db,
        None => return,
    };

    if !get_bool_setting(&db, settings::NOTIFICATIONS_ENABLED, true) {
        return;
    }
    if !get_bool_setting(&db, settings::NOTIFY_PERMISSION_REQUEST, true) {
        return;
    }
    if is_window_focused(app) {
        debug!("Window focused — skipping permission_request notification");
        return;
    }

    let body = format!("Agent wants to use: {}", tool_name);

    if let Err(e) = app
        .notification()
        .builder()
        .title("Permission Required")
        .body(body)
        .show()
    {
        warn!("Failed to send permission_request notification: {}", e);
    }
}

/// Send a native notification when a prompt encounters an error.
pub fn notify_error<R: Runtime>(app: &AppHandle<R>, error_msg: &str) {
    let db = match app.try_state::<Database>() {
        Some(db) => db,
        None => return,
    };

    if !get_bool_setting(&db, settings::NOTIFICATIONS_ENABLED, true) {
        return;
    }
    if !get_bool_setting(&db, settings::NOTIFY_ERROR, true) {
        return;
    }
    if is_window_focused(app) {
        debug!("Window focused — skipping error notification");
        return;
    }

    // Truncate long error messages for notification body
    let body = if error_msg.len() > 120 {
        format!("{}...", &error_msg[..117])
    } else {
        error_msg.to_string()
    };

    if let Err(e) = app
        .notification()
        .builder()
        .title("Agent Error")
        .body(body)
        .show()
    {
        warn!("Failed to send error notification: {}", e);
    }
}

/// Send a native notification when the agent is switched mid-conversation.
pub fn notify_agent_switch<R: Runtime>(app: &AppHandle<R>, old_agent: &str, new_agent: &str) {
    let db = match app.try_state::<Database>() {
        Some(db) => db,
        None => return,
    };

    if !get_bool_setting(&db, settings::NOTIFICATIONS_ENABLED, true) {
        return;
    }
    if !get_bool_setting(&db, settings::NOTIFY_AGENT_SWITCH, false) {
        return;
    }
    if is_window_focused(app) {
        debug!("Window focused — skipping agent_switch notification");
        return;
    }

    let body = format!("Switched from {} to {}", old_agent, new_agent);

    if let Err(e) = app
        .notification()
        .builder()
        .title("Agent Switched")
        .body(body)
        .show()
    {
        warn!("Failed to send agent_switch notification: {}", e);
    }
}

/// Focus the main application window. Called when a user clicks a notification
/// and the frontend requests focus.
pub fn focus_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_focus();
        let _ = window.unminimize();
    }
}
