mod acp;
mod agents;
mod commands;
mod db;
mod mcp;
mod permissions;

use db::migrations::get_migrations;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:cloudcode.db", get_migrations())
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            commands::greet::greet,
            agents::detector::detect_agents,
            agents::detector::discover_agent_models,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
