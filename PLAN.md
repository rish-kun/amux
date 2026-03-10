# CloudCode — Implementation Plan

## Context

CloudCode is a cross-platform Tauri v2 desktop app providing a unified GUI for managing multiple CLI-based AI coding agents (Claude Code, Codex CLI, Copilot CLI, OpenCode, Goose, Aider) via the Agent Client Protocol (ACP). The previous codebase was removed for a fresh rebuild. This plan delivers the app incrementally across 7 phases, each producing a working/demoable product.

**Stack**: Tauri v2 (Rust + WebView), React + Vite + Tailwind CSS + shadcn/ui, SQLite (tauri-plugin-sql), bun
**Protocol**: ACP over stdio (JSON-RPC 2.0)
**Deferred to v2**: Voice input/transcription, WebSocket remote sessions

---

## Database Schema

7 tables — migrations defined in Rust via `tauri_plugin_sql::Builder`.

```sql
CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    path TEXT NOT NULL UNIQUE,
    last_opened_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    agent_harness TEXT NOT NULL,
    title TEXT,
    is_archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    agent_harness TEXT,
    model TEXT,
    metadata TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE agent_configs (
    id TEXT PRIMARY KEY,
    harness_name TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    binary_path TEXT,
    supported_models TEXT,
    supported_modes TEXT,
    is_available INTEGER NOT NULL DEFAULT 0,
    config_json TEXT
);

CREATE TABLE api_keys (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL UNIQUE,
    key_encrypted TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE permission_policies (
    id TEXT PRIMARY KEY,
    agent_harness TEXT,
    category TEXT NOT NULL,
    auto_approve INTEGER NOT NULL DEFAULT 0,
    UNIQUE(agent_harness, category)
);

CREATE TABLE mcp_servers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    command TEXT NOT NULL,
    args TEXT,
    env TEXT,
    enabled INTEGER NOT NULL DEFAULT 1
);
```

---

See full plan in `.claude/plans/declarative-dreaming-hamming.md`
