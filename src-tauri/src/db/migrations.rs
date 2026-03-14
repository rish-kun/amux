use tauri_plugin_sql::{Migration, MigrationKind};

pub fn get_migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "create_projects_table",
            sql: "CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                path TEXT NOT NULL UNIQUE,
                last_opened_at TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "create_sessions_table",
            sql: "CREATE TABLE IF NOT EXISTS sessions (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                agent_harness TEXT NOT NULL,
                title TEXT,
                is_archived INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "create_messages_table",
            sql: "CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                agent_harness TEXT,
                model TEXT,
                metadata TEXT,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "create_agent_configs_table",
            sql: "CREATE TABLE IF NOT EXISTS agent_configs (
                id TEXT PRIMARY KEY,
                harness_name TEXT NOT NULL UNIQUE,
                display_name TEXT NOT NULL,
                binary_path TEXT,
                supported_models TEXT,
                supported_modes TEXT,
                is_available INTEGER NOT NULL DEFAULT 0,
                config_json TEXT
            );",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "create_api_keys_table",
            sql: "CREATE TABLE IF NOT EXISTS api_keys (
                id TEXT PRIMARY KEY,
                provider TEXT NOT NULL UNIQUE,
                key_encrypted TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "create_permission_policies_table",
            sql: "CREATE TABLE IF NOT EXISTS permission_policies (
                id TEXT PRIMARY KEY,
                agent_harness TEXT,
                category TEXT NOT NULL,
                auto_approve INTEGER NOT NULL DEFAULT 0,
                UNIQUE(agent_harness, category)
            );",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "create_mcp_servers_table",
            sql: "CREATE TABLE IF NOT EXISTS mcp_servers (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                command TEXT NOT NULL,
                args TEXT,
                env TEXT,
                enabled INTEGER NOT NULL DEFAULT 1
            );",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "add_message_type_column",
            sql: "ALTER TABLE messages ADD COLUMN message_type TEXT NOT NULL DEFAULT 'text';",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 9,
            description: "create_archived_models_table",
            sql: "CREATE TABLE IF NOT EXISTS archived_models (
                harness_name TEXT NOT NULL,
                model_id TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                PRIMARY KEY (harness_name, model_id)
            );",
            kind: MigrationKind::Up,
        },
    ]
}
