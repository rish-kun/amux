pub mod acp;
pub mod agents;
pub mod commands;
pub mod db;
pub mod mcp;
pub mod models;
pub mod notifications;
pub mod orchestrator;
pub mod usage;
pub mod voice;
pub mod websocket;

use tauri::Manager;
use tauri_plugin_sql::{Migration, MigrationKind};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Define SQLite migrations
    let migrations = vec![Migration {
        version: 1,
        description: "phase 2 full schema",
        sql: "-- Drop old tables from initial scaffold (pre-release, safe to drop)
            DROP TABLE IF EXISTS chat_history;
            DROP TABLE IF EXISTS api_keys;
            DROP TABLE IF EXISTS settings;
            DROP TABLE IF EXISTS projects;

            -- Application settings (key-value store)
            CREATE TABLE IF NOT EXISTS app_settings (
                key         TEXT PRIMARY KEY,
                value       TEXT NOT NULL,
                updated_at  TEXT DEFAULT (datetime('now'))
            );

            -- Registered agent harnesses
            CREATE TABLE IF NOT EXISTS agents (
                id              TEXT PRIMARY KEY,
                display_name    TEXT NOT NULL,
                cli_path        TEXT NOT NULL,
                acp_command     TEXT,
                config_path     TEXT,
                config_format   TEXT CHECK(config_format IN ('json', 'jsonc', 'toml', 'yaml')),
                is_available    INTEGER DEFAULT 0,
                version         TEXT,
                created_at      TEXT DEFAULT (datetime('now')),
                updated_at      TEXT DEFAULT (datetime('now'))
            );

            -- Projects
            CREATE TABLE IF NOT EXISTS projects (
                id              TEXT PRIMARY KEY,
                name            TEXT NOT NULL,
                path            TEXT NOT NULL UNIQUE,
                default_agent_id TEXT REFERENCES agents(id),
                last_opened_at  TEXT,
                created_at      TEXT DEFAULT (datetime('now')),
                updated_at      TEXT DEFAULT (datetime('now'))
            );

            -- Chat sessions
            CREATE TABLE IF NOT EXISTS chat_sessions (
                id              TEXT PRIMARY KEY,
                project_id      TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                agent_id        TEXT NOT NULL REFERENCES agents(id),
                title           TEXT,
                acp_session_id  TEXT,
                is_active       INTEGER DEFAULT 1,
                created_at      TEXT DEFAULT (datetime('now')),
                updated_at      TEXT DEFAULT (datetime('now'))
            );

            -- Chat messages
            CREATE TABLE IF NOT EXISTS chat_messages (
                id              TEXT PRIMARY KEY,
                session_id      TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
                role            TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system', 'tool')),
                content         TEXT NOT NULL,
                content_type    TEXT DEFAULT 'text',
                tool_call_id    TEXT,
                tool_name       TEXT,
                tool_kind       TEXT,
                stop_reason     TEXT,
                token_usage     TEXT,
                model           TEXT,
                created_at      TEXT DEFAULT (datetime('now'))
            );
            CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON chat_messages(session_id, created_at);

            -- Permission requests
            CREATE TABLE IF NOT EXISTS permission_requests (
                id              TEXT PRIMARY KEY,
                session_id      TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
                message_id      TEXT REFERENCES chat_messages(id),
                tool_name       TEXT NOT NULL,
                tool_kind       TEXT,
                description     TEXT,
                status          TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'denied', 'auto_approved')),
                auto_approve    INTEGER DEFAULT 0,
                responded_at    TEXT,
                created_at      TEXT DEFAULT (datetime('now'))
            );
            CREATE INDEX IF NOT EXISTS idx_permission_requests_status ON permission_requests(status, created_at);

            -- MCP server configurations
            CREATE TABLE IF NOT EXISTS mcp_servers (
                id              TEXT PRIMARY KEY,
                name            TEXT NOT NULL,
                agent_id        TEXT REFERENCES agents(id),
                transport       TEXT NOT NULL CHECK(transport IN ('stdio', 'sse', 'streamable_http')),
                command         TEXT,
                args            TEXT,
                env             TEXT,
                url             TEXT,
                is_enabled      INTEGER DEFAULT 1,
                created_at      TEXT DEFAULT (datetime('now')),
                updated_at      TEXT DEFAULT (datetime('now'))
            );

            -- Skills
            CREATE TABLE IF NOT EXISTS skills (
                id              TEXT PRIMARY KEY,
                name            TEXT NOT NULL,
                description     TEXT,
                content         TEXT NOT NULL,
                agent_id        TEXT REFERENCES agents(id),
                is_enabled      INTEGER DEFAULT 1,
                created_at      TEXT DEFAULT (datetime('now')),
                updated_at      TEXT DEFAULT (datetime('now'))
            );

            -- API keys
            CREATE TABLE IF NOT EXISTS api_keys (
                id              TEXT PRIMARY KEY,
                provider        TEXT NOT NULL UNIQUE,
                key_encrypted   TEXT NOT NULL,
                is_valid        INTEGER DEFAULT 1,
                created_at      TEXT DEFAULT (datetime('now')),
                updated_at      TEXT DEFAULT (datetime('now'))
            );

            -- Model definitions (pricing cache)
            CREATE TABLE IF NOT EXISTS models (
                id              TEXT PRIMARY KEY,
                provider        TEXT NOT NULL,
                display_name    TEXT NOT NULL,
                input_price     REAL,
                output_price    REAL,
                cache_read_price REAL,
                cache_write_price REAL,
                context_window  INTEGER,
                max_output      INTEGER,
                supports_vision INTEGER DEFAULT 0,
                supports_audio  INTEGER DEFAULT 0,
                updated_at      TEXT DEFAULT (datetime('now'))
            );

            -- Providers
            CREATE TABLE IF NOT EXISTS providers (
                id              TEXT PRIMARY KEY,
                display_name    TEXT NOT NULL,
                api_base_url    TEXT
            );

            -- Usage records
            CREATE TABLE IF NOT EXISTS usage_records (
                id              TEXT PRIMARY KEY,
                message_id      TEXT UNIQUE,
                session_id      TEXT REFERENCES chat_sessions(id),
                agent_id        TEXT REFERENCES agents(id),
                provider_id     TEXT REFERENCES providers(id),
                model           TEXT NOT NULL,
                input_tokens    INTEGER DEFAULT 0,
                output_tokens   INTEGER DEFAULT 0,
                cache_read_tokens INTEGER DEFAULT 0,
                cache_write_tokens INTEGER DEFAULT 0,
                estimated_cost  REAL,
                timestamp       TEXT NOT NULL,
                source          TEXT CHECK(source IN ('acp_live', 'log_import')),
                created_at      TEXT DEFAULT (datetime('now'))
            );
            CREATE INDEX IF NOT EXISTS idx_usage_records_timestamp ON usage_records(timestamp);
            CREATE INDEX IF NOT EXISTS idx_usage_records_agent ON usage_records(agent_id, timestamp);
            CREATE INDEX IF NOT EXISTS idx_usage_records_message ON usage_records(message_id);

            -- Daily usage aggregation
            CREATE TABLE IF NOT EXISTS daily_usage (
                id              TEXT PRIMARY KEY,
                date            TEXT NOT NULL,
                agent_id        TEXT REFERENCES agents(id),
                provider_id     TEXT REFERENCES providers(id),
                model           TEXT NOT NULL,
                total_input     INTEGER DEFAULT 0,
                total_output    INTEGER DEFAULT 0,
                total_cache_read INTEGER DEFAULT 0,
                total_cache_write INTEGER DEFAULT 0,
                total_cost      REAL DEFAULT 0,
                request_count   INTEGER DEFAULT 0,
                UNIQUE(date, agent_id, provider_id, model)
            );
            CREATE INDEX IF NOT EXISTS idx_daily_usage_date ON daily_usage(date);",
        kind: MigrationKind::Up,
    }];

    tauri::Builder::default()
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:cloudcode.db", migrations)
                .build(),
        )
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_os::init())
        .invoke_handler(tauri::generate_handler![
            commands::agents::list_agents,
            commands::agents::detect_agents,
            commands::agents::add_agent,
            commands::agents::remove_agent,
            commands::projects::list_projects,
            commands::projects::add_project,
            commands::projects::remove_project,
            commands::projects::get_project,
            commands::projects::open_project,
            commands::sessions::list_sessions,
            commands::sessions::create_session,
            commands::sessions::get_session_messages,
            commands::sessions::update_session_title,
            commands::sessions::delete_session,
            commands::sessions::search_messages,
            commands::chat::send_prompt,
            commands::chat::connect_agent,
            commands::chat::disconnect_agent,
            commands::chat::respond_to_permission,
            commands::chat::cancel_prompt,
            commands::chat::connected_agents,
            commands::chat::switch_agent,
            commands::settings::get_setting,
            commands::settings::set_setting,
            commands::settings::get_all_settings,
            commands::settings::list_api_keys,
            commands::settings::set_api_key,
            commands::settings::delete_api_key,
            commands::mcp::list_mcp_servers,
            commands::mcp::add_mcp_server,
            commands::mcp::remove_mcp_server,
            commands::mcp::toggle_mcp_server,
            commands::mcp::sync_mcp_to_agent,
            commands::mcp::read_agent_mcp_config,
            commands::skills::list_skills,
            commands::skills::add_skill,
            commands::skills::remove_skill,
            commands::skills::toggle_skill,
            commands::notifications::get_notification_settings,
            commands::notifications::set_notification_setting,
            commands::notifications::focus_window,
            commands::voice::start_voice_service,
            commands::voice::stop_voice_service,
            commands::voice::voice_service_status,
            commands::usage::get_usage_records,
            commands::usage::get_daily_usage,
            commands::usage::import_usage_logs,
            commands::usage::aggregate_daily,
            commands::usage::get_usage_summary,
            commands::usage::export_usage_csv,
            commands::websocket::start_ws_server,
            commands::websocket::stop_ws_server,
            commands::websocket::ws_server_status,
            commands::websocket::generate_ws_token,
            commands::websocket::revoke_ws_token,
            commands::diagnostics::get_log_dir,
            commands::diagnostics::export_debug_info,
        ])
        .setup(|app| {
            // ── Structured logging ───────────────────────────────────────
            // Always log; debug builds get Debug level, release builds get Info.
            let log_level = if cfg!(debug_assertions) {
                log::LevelFilter::Debug
            } else {
                log::LevelFilter::Info
            };
            app.handle().plugin(
                tauri_plugin_log::Builder::default()
                    .level(log_level)
                    .max_file_size(5_000_000) // 5 MB per log file
                    .rotation_strategy(tauri_plugin_log::RotationStrategy::KeepAll)
                    .build(),
            )?;

            // ── Managed state initialization ────────────────────────────

            // Database
            let app_data = app
                .path()
                .app_data_dir()
                .expect("Failed to get app data dir");
            std::fs::create_dir_all(&app_data).expect("Failed to create app data dir");
            let db_path = app_data.join("cloudcode.db");
            let db = crate::db::Database::new(db_path).expect("Failed to open database");
            app.manage(db);

            // Agent registry
            let registry = crate::agents::registry::AgentRegistry::new();
            registry.initialize();
            app.manage(registry);

            // ACP manager
            let acp_manager = crate::acp::client::AcpManager::new(app.handle().clone());
            app.manage(acp_manager);

            // MCP config manager
            let mcp_manager = crate::mcp::manager::McpConfigManager::new();
            app.manage(mcp_manager);

            // Voice transcription service
            let whisper_api_dir = app
                .path()
                .resource_dir()
                .unwrap_or_else(|_| std::path::PathBuf::from("."))
                .parent()
                .unwrap_or(std::path::Path::new("."))
                .parent()
                .unwrap_or(std::path::Path::new("."))
                .join("whisper-api")
                .to_string_lossy()
                .to_string();
            // In dev mode, use the project-local whisper-api directory
            let whisper_api_dir = if cfg!(debug_assertions) {
                std::env::current_dir()
                    .unwrap_or_default()
                    .parent()
                    .unwrap_or(std::path::Path::new("."))
                    .join("whisper-api")
                    .to_string_lossy()
                    .to_string()
            } else {
                whisper_api_dir
            };
            let voice_service = crate::voice::VoiceService::new(whisper_api_dir, 9876);
            app.manage(voice_service);

            // WebSocket server state (initially None — started on demand)
            app.manage(tokio::sync::Mutex::new(
                None::<crate::websocket::server::WsServer>,
            ));

            // ── Window vibrancy / transparency effects ──────────────────

            let window = app
                .get_webview_window("main")
                .expect("Failed to get main webview window");
            #[cfg(target_os = "macos")]
            {
                use window_vibrancy::{apply_vibrancy, NSVisualEffectMaterial};
                apply_vibrancy(&window, NSVisualEffectMaterial::HudWindow, None, None)
                    .expect("Failed to apply vibrancy");
            }
            #[cfg(target_os = "windows")]
            {
                use window_vibrancy::apply_mica;
                apply_mica(&window, None)
                    .or_else(|_| {
                        use window_vibrancy::apply_acrylic;
                        apply_acrylic(&window, None)
                    })
                    .expect("Failed to apply window effect");
            }
            #[cfg(target_os = "linux")]
            {
                // On Linux, transparency/vibrancy requires a compositing window manager.
                let _ = window; // suppress unused warning
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
