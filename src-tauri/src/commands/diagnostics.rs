use tauri::Manager;
use super::CommandError;

/// Get the path to the application log directory.
#[tauri::command]
pub async fn get_log_dir(app: tauri::AppHandle) -> Result<String, CommandError> {
    let log_dir = app
        .path()
        .app_log_dir()
        .map_err(|e| CommandError {
            message: e.to_string(),
            code: "PATH_ERROR".to_string(),
        })?;
    Ok(log_dir.to_string_lossy().to_string())
}

/// Collect all log files into a single string for export / debug support.
#[tauri::command]
pub async fn export_debug_info(app: tauri::AppHandle) -> Result<String, CommandError> {
    let log_dir = app
        .path()
        .app_log_dir()
        .map_err(|e| CommandError {
            message: e.to_string(),
            code: "PATH_ERROR".to_string(),
        })?;

    let mut output = String::new();
    output.push_str("=== CloudCode Debug Info ===\n\n");
    output.push_str(&format!("Version: {}\n", env!("CARGO_PKG_VERSION")));
    output.push_str(&format!("OS: {} {}\n", std::env::consts::OS, std::env::consts::ARCH));
    output.push_str(&format!("Log directory: {}\n\n", log_dir.display()));

    // Collect log files
    if log_dir.exists() {
        let mut entries: Vec<_> = std::fs::read_dir(&log_dir)
            .map_err(|e| CommandError {
                message: e.to_string(),
                code: "IO_ERROR".to_string(),
            })?
            .filter_map(|e| e.ok())
            .filter(|e| {
                e.path()
                    .extension()
                    .map(|ext| ext == "log")
                    .unwrap_or(false)
            })
            .collect();

        // Sort by modified time (most recent first)
        entries.sort_by(|a, b| {
            let a_time = a.metadata().and_then(|m| m.modified()).ok();
            let b_time = b.metadata().and_then(|m| m.modified()).ok();
            b_time.cmp(&a_time)
        });

        // Include the most recent log file (up to 500KB to avoid huge exports)
        if let Some(entry) = entries.first() {
            output.push_str(&format!("=== Log: {} ===\n", entry.file_name().to_string_lossy()));
            match std::fs::read_to_string(entry.path()) {
                Ok(content) => {
                    if content.len() > 512_000 {
                        // Tail the last 500KB
                        let start = content.len() - 512_000;
                        output.push_str("... (truncated) ...\n");
                        output.push_str(&content[start..]);
                    } else {
                        output.push_str(&content);
                    }
                }
                Err(e) => {
                    output.push_str(&format!("Error reading log: {}\n", e));
                }
            }
        } else {
            output.push_str("No log files found.\n");
        }
    } else {
        output.push_str("Log directory does not exist.\n");
    }

    Ok(output)
}
