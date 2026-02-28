# CloudCode Implementation Plan

> **CloudCode** is a Tauri 2 desktop application — a universal UI and management layer for CLI-based AI coding agents (Claude Code, Codex CLI, OpenCode, GitHub Copilot CLI, Gemini CLI, Goose). It communicates with agents via ACP (Agent Client Protocol) — JSON-RPC 2.0 over stdio.

---

## Table of Contents

1. [Tech Stack](#tech-stack)
2. [Architecture Overview](#architecture-overview)
3. [ACP Integration Architecture](#acp-integration-architecture)
4. [SQLite Schema](#sqlite-schema)
5. [MCP Config Management](#mcp-config-management)
6. [Phase 1: Project Scaffolding & Foundation](#phase-1-project-scaffolding--foundation)
7. [Phase 2: Rust Backend Core](#phase-2-rust-backend-core)
8. [Phase 3: Frontend Core UI](#phase-3-frontend-core-ui)
9. [Phase 4: Integration & Advanced Features](#phase-4-integration--advanced-features)
10. [Phase 5: Polish & Future-Proofing](#phase-5-polish--future-proofing)
11. [Key Technical Risks & Mitigations](#key-technical-risks--mitigations)

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19 + TypeScript + Vite + Tailwind CSS v4 + shadcn/ui (bun) |
| Desktop Shell | Tauri 2 (Rust backend) |
| ACP Client | Rust — `agent-client-protocol` crate v0.9.4 |
| Database | SQLite via `tauri-plugin-sql` |
| Python Sidecar | uv + FastAPI — voice transcription (faster-whisper), future orchestrator |
| Voice | Python + faster-whisper local HTTP API |

---

## Architecture Overview

```
┌──────────────────────────────────────────────────────────────────────────┐
│                          CloudCode Desktop App                          │
│                                                                          │
│  ┌─────────────────────────────────┐  ┌───────────────────────────────┐  │
│  │        React Frontend           │  │       Tauri Rust Backend      │  │
│  │                                 │  │                               │  │
│  │  ┌───────────┐ ┌─────────────┐  │  │  ┌──────────┐ ┌───────────┐  │  │
│  │  │  Chat UI   │ │  Sidebar    │  │  │  │ ACP      │ │ Agent     │  │  │
│  │  │  (stream)  │ │  (nav/hist) │  │  │  │ Client   │ │ Harness   │  │  │
│  │  └─────┬──────┘ └──────┬──────┘  │  │  │ Manager  │ │ Registry  │  │  │
│  │        │               │         │  │  └────┬─────┘ └─────┬─────┘  │  │
│  │  ┌─────┴───────────────┴──────┐  │  │       │             │        │  │
│  │  │    State Management        │  │  │  ┌────┴─────────────┴─────┐  │  │
│  │  │    (zustand / context)     │  │  │  │   Tauri IPC Commands   │  │  │
│  │  └─────────────┬──────────────┘  │  │  └────────────┬───────────┘  │  │
│  │                │                 │  │               │              │  │
│  └────────────────┼─────────────────┘  └───────────────┼──────────────┘  │
│                   │    Tauri IPC (invoke/events)        │                 │
│                   └────────────────────────────────────-┘                 │
│                                                                          │
│  ┌──────────────────────┐  ┌──────────────────────────────────────────┐  │
│  │   SQLite Database    │  │         Python Sidecar (uv)             │  │
│  │   (tauri-plugin-sql) │  │   FastAPI: /transcribe, /health         │  │
│  │                      │  │   faster-whisper / lightning-whisper-mlx │  │
│  └──────────────────────┘  └──────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────┼───────────────┐
                    │               │               │
                    ▼               ▼               ▼
            ┌──────────────┐ ┌───────────┐ ┌──────────────┐
            │ Claude Code  │ │  OpenCode │ │  Codex CLI   │  ...
            │ (subprocess) │ │  (subproc)│ │  (subprocess) │
            └──────────────┘ └───────────┘ └──────────────┘
                    ▲               ▲               ▲
                    └───────────────┼───────────────┘
                         JSON-RPC 2.0 over stdio
                        (Agent Client Protocol)
```

**Data flow:**

1. User types in the React chat UI.
2. Frontend calls a Tauri IPC command (e.g., `send_prompt`).
3. Rust backend routes the message through the ACP client to the active agent subprocess.
4. Agent streams back `session/update` notifications (message chunks, tool calls, etc.).
5. Rust backend forwards these as Tauri events to the frontend.
6. Frontend renders streaming content in real time.
7. When the agent requests permissions or file/terminal operations, the Rust backend either handles them directly or forwards approval requests to the frontend.

---

## ACP Integration Architecture

### Protocol Overview

ACP uses JSON-RPC 2.0 over stdio. CloudCode acts as the **client**, launching each agent CLI as a child process and communicating bidirectionally through stdin/stdout.

### Connection Lifecycle

```
Client                              Agent (subprocess)
  │                                       │
  │──── initialize ──────────────────────>│
  │<─── initialize result ───────────────│
  │                                       │
  │──── authenticate (if needed) ────────>│
  │<─── authenticate result ─────────────│
  │                                       │
  │──── session/new ─────────────────────>│
  │<─── session/new result ──────────────│
  │                                       │
  │──── session/prompt ──────────────────>│
  │<─── session/update (streaming) ──────│  (multiple notifications)
  │<─── session/update (streaming) ──────│
  │                                       │
  │<─── session/request_permission ──────│  (agent calls client)
  │──── permission response ─────────────>│
  │                                       │
  │<─── session/update (end_turn) ───────│
  │                                       │
```

### Rust Implementation Constraints

The `agent-client-protocol` crate v0.9.4 produces **`!Send` futures**. This is a hard constraint that shapes the entire async architecture:

- All ACP operations must run on a `tokio::task::LocalSet` with `spawn_local`.
- Use `tokio-util` with the `compat` feature to bridge Tokio `AsyncRead`/`AsyncWrite` to `futures::io` traits.
- The `Client` trait requires implementing:
  - `request_permission()` — forward to frontend for user approval.
  - `session_notification()` — dispatch streaming updates to the frontend.
- `ClientSideConnection::new()` returns `(connection, io_future)`. The `io_future` must be spawned to drive the transport.
- `conn.subscribe()` provides a `StreamReceiver` for raw JSON-RPC messages.

### Client-Side RPC Methods (CloudCode Must Implement)

| Method | Purpose |
|--------|---------|
| `session/request_permission` | Agent asks user to approve an action |
| `fs/read_text_file` | Agent reads a file through the client |
| `fs/write_text_file` | Agent writes a file through the client |
| `terminal/create` | Agent requests a terminal session |
| `terminal/output` | Agent sends output to a terminal |
| `terminal/wait_for_exit` | Agent waits for a terminal process to exit |
| `terminal/kill` | Agent kills a terminal process |
| `terminal/release` | Agent releases a terminal session |

### Session Update Types

| Update Kind | Description |
|-------------|-------------|
| `agent_message_chunk` | Streaming text/content from the agent |
| `tool_call` | Agent invokes a tool |
| `tool_call_update` | Progress update for an in-flight tool call |
| `plan` | Agent shares its plan |
| `available_commands_update` | Agent's available slash commands changed |
| `current_mode_update` | Agent's mode changed |
| `config_options_update` | Agent's config options changed |

### Content Block Types

`text`, `image`, `audio`, `resource`, `resource_link`

### Tool Call Kinds

`read`, `edit`, `delete`, `move`, `search`, `execute`, `think`, `fetch`, `switch_mode`, `other`

### Config Options

The newer ACP spec uses **config options** (replacing session modes). Each option has a category: `mode`, `model`, `thought_level`, or custom `_xxx` prefixed categories. CloudCode surfaces these as the three inline dropdowns in the chat input bar.

### Stop Reasons

`end_turn`, `max_tokens`, `max_turn_requests`, `refusal`, `cancelled`

---

## SQLite Schema

### Core Tables

```sql
-- Application settings (key-value store)
CREATE TABLE app_settings (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Registered agent harnesses
CREATE TABLE agents (
    id              TEXT PRIMARY KEY,           -- e.g., "claude-code"
    display_name    TEXT NOT NULL,              -- e.g., "Claude Code"
    cli_path        TEXT NOT NULL,              -- /usr/local/bin/claude
    acp_command     TEXT,                       -- e.g., "mcp serve" or "acp"
    config_path     TEXT,                       -- path to agent's config file
    config_format   TEXT CHECK(config_format IN ('json', 'jsonc', 'toml', 'yaml')),
    is_available    BOOLEAN DEFAULT 0,          -- detected on PATH?
    version         TEXT,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Projects
CREATE TABLE projects (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    path            TEXT NOT NULL UNIQUE,
    default_agent_id TEXT REFERENCES agents(id),
    last_opened_at  DATETIME,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Chat sessions (one per project + agent conversation)
CREATE TABLE chat_sessions (
    id              TEXT PRIMARY KEY,
    project_id      TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    agent_id        TEXT NOT NULL REFERENCES agents(id),
    title           TEXT,                       -- auto-generated or user-set
    acp_session_id  TEXT,                       -- ACP session ID from agent
    is_active       BOOLEAN DEFAULT 1,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Chat messages
CREATE TABLE chat_messages (
    id              TEXT PRIMARY KEY,
    session_id      TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role            TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system', 'tool')),
    content         TEXT NOT NULL,              -- JSON: array of content blocks
    content_type    TEXT DEFAULT 'text',        -- primary content type for quick filtering
    tool_call_id    TEXT,                       -- if role='tool', the tool call this responds to
    tool_name       TEXT,                       -- if this is a tool call/result
    tool_kind       TEXT,                       -- read, edit, execute, etc.
    stop_reason     TEXT,                       -- end_turn, max_tokens, etc.
    token_usage     TEXT,                       -- JSON: {input, output, cache_read, cache_write}
    model           TEXT,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_chat_messages_session ON chat_messages(session_id, created_at);

-- Permission requests and responses
CREATE TABLE permission_requests (
    id              TEXT PRIMARY KEY,
    session_id      TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    message_id      TEXT REFERENCES chat_messages(id),
    tool_name       TEXT NOT NULL,
    tool_kind       TEXT,
    description     TEXT,
    status          TEXT NOT NULL DEFAULT 'pending'
                    CHECK(status IN ('pending', 'approved', 'denied', 'auto_approved')),
    auto_approve    BOOLEAN DEFAULT 0,         -- user set "always approve" for this type
    responded_at    DATETIME,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_permission_requests_status ON permission_requests(status, created_at);

-- MCP server configurations (managed per agent)
CREATE TABLE mcp_servers (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    agent_id        TEXT REFERENCES agents(id), -- NULL = global
    transport       TEXT NOT NULL CHECK(transport IN ('stdio', 'sse', 'streamable_http')),
    command         TEXT,                       -- for stdio transport
    args            TEXT,                       -- JSON array
    env             TEXT,                       -- JSON object
    url             TEXT,                       -- for SSE/HTTP transport
    is_enabled      BOOLEAN DEFAULT 1,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Skills (reusable prompt templates / custom instructions)
CREATE TABLE skills (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    description     TEXT,
    content         TEXT NOT NULL,              -- the skill prompt/instructions
    agent_id        TEXT REFERENCES agents(id), -- NULL = global
    is_enabled      BOOLEAN DEFAULT 1,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- API keys for various providers
CREATE TABLE api_keys (
    id              TEXT PRIMARY KEY,
    provider        TEXT NOT NULL UNIQUE,       -- anthropic, openai, google, github
    key_encrypted   BLOB NOT NULL,             -- encrypted via OS keychain or Tauri secure store
    is_valid        BOOLEAN DEFAULT 1,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Model definitions (pricing cache)
CREATE TABLE models (
    id              TEXT PRIMARY KEY,
    provider        TEXT NOT NULL,
    display_name    TEXT NOT NULL,
    input_price     REAL,                       -- per million tokens
    output_price    REAL,                       -- per million tokens
    cache_read_price REAL,
    cache_write_price REAL,
    context_window  INTEGER,
    max_output      INTEGER,
    supports_vision BOOLEAN DEFAULT 0,
    supports_audio  BOOLEAN DEFAULT 0,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### Usage Tracking Tables

```sql
-- Provider definitions for usage tracking
CREATE TABLE providers (
    id              TEXT PRIMARY KEY,           -- anthropic, openai, google
    display_name    TEXT NOT NULL,
    api_base_url    TEXT
);

-- Raw usage records (deduplicated from agent logs)
CREATE TABLE usage_records (
    id              TEXT PRIMARY KEY,
    message_id      TEXT UNIQUE,               -- for deduplication from log files
    session_id      TEXT REFERENCES chat_sessions(id),
    agent_id        TEXT REFERENCES agents(id),
    provider_id     TEXT REFERENCES providers(id),
    model           TEXT NOT NULL,
    input_tokens    INTEGER DEFAULT 0,
    output_tokens   INTEGER DEFAULT 0,
    cache_read_tokens INTEGER DEFAULT 0,
    cache_write_tokens INTEGER DEFAULT 0,
    estimated_cost  REAL,                       -- calculated from model pricing
    timestamp       DATETIME NOT NULL,
    source          TEXT CHECK(source IN ('acp_live', 'log_import')),
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_usage_records_timestamp ON usage_records(timestamp);
CREATE INDEX idx_usage_records_agent ON usage_records(agent_id, timestamp);
CREATE INDEX idx_usage_records_message ON usage_records(message_id);

-- Pre-aggregated daily usage for dashboard performance
CREATE TABLE daily_usage (
    id              TEXT PRIMARY KEY,
    date            DATE NOT NULL,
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
CREATE INDEX idx_daily_usage_date ON daily_usage(date);
```

### Usage Log Sources

| Agent | Log Location | Format |
|-------|-------------|--------|
| Claude Code | `~/.claude/projects/*/*.jsonl` | JSONL with `input_tokens`, `output_tokens`, `cache_read_tokens`, `cache_write_tokens`, `model`, `timestamp` |
| Codex CLI | `~/.codex/sessions/*/*.jsonl` | JSONL with similar fields |

Deduplication is performed by `message_id` from the log entries.

---

## MCP Config Management

CloudCode manages MCP server configurations for each agent by reading and writing the agent's native config files. This avoids forking or wrapping agents — CloudCode acts as a config editor.

### Per-Agent Config Locations and Formats

| Agent | Config File(s) | MCP Config Key | Format |
|-------|---------------|----------------|--------|
| **Claude Code** | `.mcp.json` (project) or `~/.claude.json` (global) | Top-level `"mcpServers"` | JSON |
| **OpenCode** | `~/.config/opencode/opencode.json` or `opencode.json` | `"mcp"` key | JSON/JSONC |
| **Codex CLI** | `~/.codex/config.toml` | `[mcp_servers]` section | TOML |
| **GitHub Copilot** | Agent-managed | Supported via ACP | — |
| **Gemini CLI** | `~/.gemini/settings.json` | In settings | JSON |
| **Goose** | `~/.config/goose/config.yaml` | `"extensions"` key | YAML |

### Management Strategy

1. **Read**: Parse the agent's native config file, extract the MCP section, and present it in CloudCode's UI.
2. **Edit**: When the user adds/removes/modifies an MCP server, CloudCode updates only the MCP section of the agent's config file, preserving all other settings.
3. **Sync**: CloudCode maintains its own `mcp_servers` table as the source of truth. On save, it serializes the relevant entries into each agent's native format and writes the config file.
4. **Global vs. Project**: Some agents support project-level MCP configs (e.g., Claude Code's `.mcp.json`). CloudCode respects this hierarchy.

### Implementation Approach

- A Rust `ConfigAdapter` trait with implementations for each format (JSON, TOML, YAML, JSONC).
- Each agent harness registers its config adapter.
- File writes use atomic operations (write to temp file, then rename) to avoid corruption.
- File watching (optional) to detect external changes to config files.

---

## Phase 1: Project Scaffolding & Foundation

### WP 1.1: Fix Existing Scaffold

**Description:** Audit and fix the existing Tauri 2 + React + TypeScript project scaffold. Resolve any tsconfig issues, Vite build configuration problems, and ensure `bun dev` / `bun build` / `cargo tauri dev` all work cleanly.

**Key Deliverables:**
- Working `tsconfig.json` with correct paths and module resolution
- Vite config aligned with Tauri 2 expectations
- Clean `bun install` with no peer dependency conflicts
- `cargo tauri dev` launches the app without errors
- `.gitignore` updated for Tauri, bun, Rust artifacts

**Dependencies:** None

**Complexity:** S

---

### WP 1.2: Tailwind CSS v4 + shadcn/ui Setup

**Description:** Install and configure Tailwind CSS v4 with the new CSS-first configuration approach. Set up shadcn/ui component library with the `new-york` style variant and configure it to work with Tailwind v4.

**Key Deliverables:**
- Tailwind CSS v4 installed and configured (CSS-based config, not `tailwind.config.js`)
- shadcn/ui initialized with `new-york` style
- Base components scaffolded: Button, Input, Card, Dialog, Dropdown, Tabs, ScrollArea, Tooltip
- Font stack configured (Inter or system fonts)
- Verified dark mode toggle works

**Dependencies:** WP 1.1

**Complexity:** M

---

### WP 1.3: Core Frontend Dependencies

**Description:** Install and configure essential frontend libraries: routing (React Router or TanStack Router), state management (Zustand), query management (TanStack Query for Tauri IPC), markdown rendering, and syntax highlighting.

**Key Deliverables:**
- Router configured with route definitions for all major pages
- Zustand stores scaffolded (app state, chat state, settings state)
- TanStack Query configured for Tauri command integration
- Markdown renderer installed (`react-markdown` + `remark-gfm`)
- Syntax highlighter installed (`shiki` or `prism-react-renderer`)
- Date utility library installed (`date-fns`)

**Dependencies:** WP 1.1

**Complexity:** M

---

### WP 1.4: Theme System with CSS Variables

**Description:** Implement a CSS custom properties (variables) based theme system that supports light/dark mode and is extensible for future themes (including liquid glass). The system should integrate with both Tailwind and shadcn/ui.

**Key Deliverables:**
- CSS variables defined for all semantic colors (background, foreground, primary, secondary, muted, accent, destructive, card, popover, border, ring)
- Light and dark theme variable sets
- Theme context provider with system preference detection
- Theme persistence in `app_settings` table
- All shadcn/ui components respecting theme variables
- CSS variable structure documented for future theme creation

**Dependencies:** WP 1.2

**Complexity:** M

---

### WP 1.5: SQLite Schema

**Description:** Define and implement the complete SQLite database schema using `tauri-plugin-sql`. Create migration files and a migration runner that applies schema changes on app startup. Seed the database with default provider and model data.

**Key Deliverables:**
- Full schema as defined in the [SQLite Schema](#sqlite-schema) section
- Migration system (version-tracked, forward-only)
- Initial migration with all tables, indexes, and constraints
- Seed data: providers (Anthropic, OpenAI, Google), common models with pricing
- Rust helper functions for running migrations on startup
- Schema version tracking table

**Dependencies:** WP 1.1

**Complexity:** L

---

### WP 1.6: Python Sidecar Project Structure

**Description:** Set up the Python sidecar project using `uv` for dependency management. Create the FastAPI application structure with health check endpoint. Configure Tauri to manage the sidecar lifecycle (start on demand, stop on app quit).

**Key Deliverables:**
- `sidecar/` directory with `pyproject.toml` (uv-managed)
- FastAPI app skeleton with `/health` endpoint
- Tauri sidecar configuration in `tauri.conf.json`
- Rust code to start/stop the Python process
- Cross-platform Python/uv detection
- Startup health check with retry logic

**Dependencies:** WP 1.1

**Complexity:** M

---

## Phase 2: Rust Backend Core

### WP 2.1: ACP Client Implementation

**Description:** Implement the ACP client in Rust using the `agent-client-protocol` crate v0.9.4. This is the most critical and complex backend work package. Must handle the `!Send` futures constraint, subprocess lifecycle, bidirectional JSON-RPC streaming, and all client-side RPC method implementations.

**Key Deliverables:**
- `AcpClient` struct wrapping `ClientSideConnection`
- `tokio::task::LocalSet` runtime setup with `spawn_local`
- `tokio-util` compat layer for IO bridging
- `Client` trait implementation:
  - `request_permission()` — queues permission requests, notifies frontend
  - `session_notification()` — dispatches streaming updates via Tauri events
- Subprocess management: spawn agent CLI, connect stdio, handle exit
- Connection lifecycle: `initialize` → `authenticate` → `session/new` → `session/prompt`
- Client-side RPC handlers: `fs/read_text_file`, `fs/write_text_file`, `terminal/create`, `terminal/output`, `terminal/wait_for_exit`, `terminal/kill`, `terminal/release`
- Graceful shutdown and reconnection logic
- Error handling for agent crashes, protocol violations, timeouts

**Dependencies:** WP 1.1, WP 1.5

**Complexity:** XL

---

### WP 2.2: Agent Harness Registry

**Description:** Build a registry that detects installed AI coding agents by scanning PATH, validates their ACP capabilities, and manages their configurations. Each agent is represented by a harness that knows how to launch, configure, and communicate with that specific CLI.

**Key Deliverables:**
- `AgentHarness` trait with per-agent implementations
- PATH scanning for known CLI binaries: `claude`, `opencode`, `codex`, `copilot`, `gemini`, `goose`
- Version detection (`--version` flag parsing)
- ACP command resolution per agent (see [Agent CLI Configurations](#agent-cli-configurations))
- Manual agent registration (custom path, custom args)
- Agent availability status tracking
- Harness registry stored in `agents` table

**Dependencies:** WP 1.5, WP 2.1

**Complexity:** L

---

### WP 2.3: Tauri IPC Commands Layer

**Description:** Define and implement all Tauri IPC commands that bridge the frontend to the Rust backend. Commands cover chat operations, agent management, project management, settings, and MCP configuration. Use Tauri's event system for streaming data from backend to frontend.

**Key Deliverables:**
- Chat commands: `send_prompt`, `cancel_prompt`, `new_session`, `list_sessions`, `get_session_messages`
- Agent commands: `list_agents`, `detect_agents`, `add_agent`, `remove_agent`, `get_agent_config_options`
- Project commands: `add_project`, `remove_project`, `list_projects`, `set_active_project`
- Settings commands: `get_settings`, `set_setting`, `get_api_keys`, `set_api_key`
- MCP commands: `list_mcp_servers`, `add_mcp_server`, `remove_mcp_server`, `sync_mcp_config`
- Tauri events: `chat:message_chunk`, `chat:tool_call`, `chat:permission_request`, `chat:session_end`, `agent:status_change`
- Typed request/response structs with serde serialization
- Error types with user-friendly messages

**Dependencies:** WP 2.1, WP 2.2, WP 2.4

**Complexity:** L

---

### WP 2.4: Database Access Layer

**Description:** Implement a data access layer in Rust providing CRUD operations for all SQLite tables. Use `tauri-plugin-sql` for query execution. Provide typed Rust structs for all entities and conversion functions.

**Key Deliverables:**
- Rust structs mirroring all DB tables (with serde Serialize/Deserialize)
- Repository modules: `agents_repo`, `projects_repo`, `sessions_repo`, `messages_repo`, `permissions_repo`, `mcp_repo`, `skills_repo`, `settings_repo`, `usage_repo`
- Each repo: `create`, `get_by_id`, `list` (with filtering/pagination), `update`, `delete`
- Transaction support for multi-table operations
- Full-text search on `chat_messages.content` for chat history search
- Connection pooling / shared state management

**Dependencies:** WP 1.5

**Complexity:** L

---

### WP 2.5: MCP/Skills Config Management

**Description:** Implement the config adapter system that reads and writes each agent's native MCP configuration files. Support JSON, JSONC, TOML, and YAML formats. Ensure atomic writes to prevent config corruption.

**Key Deliverables:**
- `ConfigAdapter` trait: `read_mcp_config()`, `write_mcp_config()`, `validate()`
- Implementations: `JsonConfigAdapter`, `TomlConfigAdapter`, `YamlConfigAdapter`, `JsoncConfigAdapter`
- Per-agent config mapping (which file, which key, which format)
- Atomic file writes (write temp, rename)
- Config backup before modification
- Skills config writing (for agents that support custom instructions files, e.g., Claude Code's `CLAUDE.md`)
- Conflict detection when config file was modified externally

**Dependencies:** WP 2.2, WP 2.4

**Complexity:** L

---

### WP 2.6: Usage Log Parser & Aggregator

**Description:** Build a log parser that reads Claude Code and Codex CLI session logs, extracts usage metrics, deduplicates by message ID, and stores them in the usage tracking tables. Include an aggregation job that computes daily summaries.

**Key Deliverables:**
- JSONL parser for Claude Code logs (`~/.claude/projects/*/*.jsonl`)
- JSONL parser for Codex CLI logs (`~/.codex/sessions/*/*.jsonl`)
- Deduplication by `message_id` against `usage_records` table
- Cost estimation using model pricing from `models` table
- Daily aggregation job: compute `daily_usage` from `usage_records`
- Incremental parsing (track last-read position per log file)
- Background import on app startup + periodic refresh

**Dependencies:** WP 2.4

**Complexity:** M

---

## Phase 3: Frontend Core UI

### WP 3.1: App Shell + Routing + Layout

**Description:** Build the main application shell with the two-panel (sidebar + chat) and three-panel (sidebar + file tree + chat) layout toggle. Implement the routing structure and global layout components.

**Key Deliverables:**
- App shell component with resizable panels (sidebar, optional file tree, main content)
- Layout toggle between two-panel and three-panel modes
- Route definitions: `/`, `/chat/:sessionId`, `/settings`, `/models`, `/mcps`, `/skills`, `/setup`
- Persistent layout state (panel sizes, active mode)
- Keyboard shortcuts: `Cmd+B` toggle sidebar, `Cmd+E` toggle file tree
- Window drag region for Tauri custom titlebar (if used)
- Loading states and suspense boundaries

**Dependencies:** WP 1.2, WP 1.3, WP 1.4

**Complexity:** L

---

### WP 3.2: Welcome / Setup Wizard

**Description:** Implement the first-time user experience: a multi-step setup wizard that guides users through API key configuration, agent detection/selection, and initial project selection. Shows on first launch or when no agents are configured.

**Key Deliverables:**
- Logo / splash screen step
- Welcome step with app introduction
- API keys step: input fields for Anthropic, OpenAI, Google, GitHub tokens with validation
- Agent detection step: auto-scan results + manual add option
- Project selection step: folder picker for initial project
- Wizard state management (progress, back/next navigation)
- Skip option for experienced users
- Wizard completion flag stored in `app_settings`

**Dependencies:** WP 3.1, WP 2.3

**Complexity:** M

---

### WP 3.3: Chat Interface with Streaming + Markdown

**Description:** Build the core chat interface supporting real-time message streaming, rich markdown rendering with syntax highlighting, tool call visualization, and content block rendering for text, images, and code.

**Key Deliverables:**
- Message list with virtual scrolling for performance
- Streaming message rendering (character-by-character or chunk-by-chunk)
- Markdown rendering with GFM support (tables, task lists, footnotes)
- Syntax-highlighted code blocks with copy button and language label
- Tool call cards: collapsible, showing tool name, kind icon, input/output
- Image content block rendering
- User message input: multiline textarea with `Shift+Enter` for newlines, `Enter` to send
- Message timestamps and token usage display (optional, toggle)
- Auto-scroll to bottom with "scroll to latest" button
- Loading indicator while agent is processing
- Stop button to cancel active generation

**Dependencies:** WP 3.1, WP 1.3

**Complexity:** XL

---

### WP 3.4: Agent / Model / Mode Inline Selectors

**Description:** Implement the three inline dropdown selectors within the chat input bar: agent harness selector, model selector, and reasoning mode selector. These map to ACP config options and allow switching without leaving the chat.

**Key Deliverables:**
- Agent harness dropdown: lists available agents with status indicators
- Model dropdown: populated from agent's `config_options_update` (category: `model`)
- Reasoning mode dropdown: populated from config options (category: `thought_level`)
- Dropdowns positioned inline with the chat input area
- Visual indicators for current selections
- Disabled states when agent doesn't support a category
- Config option changes sent to agent via ACP

**Dependencies:** WP 3.3, WP 2.3

**Complexity:** M

---

### WP 3.5: Sidebar

**Description:** Build the sidebar with icon navigation (Chat, Settings, Models, MCPs, Skills), a projects list with add/remove, and per-project chat session history. Support collapsible sections and search.

**Key Deliverables:**
- Icon navigation rail (top section): Chat, Settings, Models, MCPs, Skills
- Projects section: list of projects with folder icon, add project button (folder picker)
- Chat history section (per selected project): list of sessions with title, date, agent icon
- Search input for filtering chat history
- Session actions: rename, delete, pin
- Active indicators for current page and session
- Collapsible sidebar (icon-only mode)
- Drag-to-reorder projects (optional, stretch goal)

**Dependencies:** WP 3.1, WP 2.3

**Complexity:** M

---

### WP 3.6: Settings Page

**Description:** Implement the settings page with sections for API keys, general preferences (theme, layout defaults), agent defaults, and voice configuration.

**Key Deliverables:**
- API Keys section: per-provider key input with show/hide toggle, validation status
- Appearance section: theme toggle (light/dark/system), font size, layout default
- Agents section: default agent selection, auto-detect toggle
- Voice section: enable/disable, model selection, language
- Data section: clear chat history, export data, DB location
- About section: version, links, licenses
- Settings persistence via `app_settings` table
- Unsaved changes warning

**Dependencies:** WP 3.1, WP 2.3

**Complexity:** M

---

### WP 3.7: Models Management Page

**Description:** Build a page for viewing and managing AI model definitions. Display model cards with pricing, capabilities, and context window info. Allow users to add custom model entries for cost tracking.

**Key Deliverables:**
- Model list grouped by provider
- Model card: name, provider, pricing (input/output/cache), context window, capabilities (vision, audio)
- Add custom model form
- Edit pricing for existing models
- Refresh from built-in defaults button
- Cost calculator: input token count → estimated cost

**Dependencies:** WP 3.1, WP 2.3

**Complexity:** S

---

### WP 3.8: MCPs Management Page

**Description:** Build the MCP (Model Context Protocol) servers management page. List configured MCP servers per agent, allow adding/removing/editing servers, and sync changes to the agent's native config files.

**Key Deliverables:**
- MCP server list, filterable by agent
- Server card: name, transport type, command/URL, enabled toggle
- Add MCP server form: name, transport (stdio/SSE/HTTP), command+args or URL, env vars
- Edit server dialog
- Delete with confirmation
- "Sync to agent config" button (writes to native config files)
- Status indicator (if server is reachable, for SSE/HTTP)
- Import from agent config button (reads existing config)

**Dependencies:** WP 3.1, WP 2.3, WP 2.5

**Complexity:** M

---

### WP 3.9: Skills Management Page

**Description:** Build the skills management page for creating and managing reusable prompt templates and custom instructions. Skills can be global or agent-specific.

**Key Deliverables:**
- Skills list with search and filter (by agent, enabled status)
- Skill card: name, description preview, agent badge, enabled toggle
- Create/edit skill form: name, description, content (markdown editor), agent scope
- Delete with confirmation
- Skill content preview with markdown rendering
- Import/export skills as JSON

**Dependencies:** WP 3.1, WP 2.3

**Complexity:** S

---

### WP 3.10: Project Browser / File Tree

**Description:** Implement the file tree panel for the three-panel layout. Display the project directory structure, support expand/collapse, and provide basic file operations context menu.

**Key Deliverables:**
- File tree component with lazy-loaded directory expansion
- File/folder icons by extension
- Expand/collapse directories with memory of state
- Context menu: open in default editor, copy path, reveal in finder/explorer
- File tree search/filter
- Git status indicators (modified, untracked, ignored) — stretch goal
- Ignore patterns (respect `.gitignore`)
- Performance: virtualized tree for large projects

**Dependencies:** WP 3.1, WP 2.3

**Complexity:** L

---

## Phase 4: Integration & Advanced Features

### WP 4.1: End-to-End Chat Flow

**Description:** Wire up the complete chat flow from user input in the frontend, through Tauri IPC, to the Rust ACP client, to the agent subprocess, and back. This is the primary integration work package that makes the app functional.

**Key Deliverables:**
- Frontend dispatches `send_prompt` IPC command with message content and config options
- Rust backend routes to correct agent's ACP session
- Streaming updates flow back as Tauri events and render in real time
- Tool calls rendered as collapsible cards with real-time progress
- Session state synchronized between frontend and backend
- Error states: agent crash, timeout, protocol error — all handled gracefully
- Multi-turn conversation support (context maintained by agent)
- New session creation flow
- Session restoration on app restart

**Dependencies:** WP 2.1, WP 2.2, WP 2.3, WP 3.3, WP 3.4

**Complexity:** XL

---

### WP 4.2: Agent Switching Mid-Conversation

**Description:** Allow users to switch the active agent within a conversation. The previous agent's context is preserved in chat history, and the new agent starts with awareness of the conversation through prompt history or context injection.

**Key Deliverables:**
- Agent switch action in the agent selector dropdown
- Confirmation dialog warning about context limitations
- Clean shutdown of the current agent's ACP session
- Launch and initialize new agent
- Visual divider in chat: "Switched from Claude Code to OpenCode"
- Session metadata updated with agent change log
- Option to start fresh session vs. continue context

**Dependencies:** WP 4.1

**Complexity:** M

---

### WP 4.3: Permission System

**Description:** Implement the dual permission system: inline approval cards within the chat stream AND a notification queue panel. Users can approve/deny agent actions from either location. Support "always allow" rules per tool type.

**Key Deliverables:**
- **Inline approval cards**: rendered in the chat stream when agent requests permission
  - Show tool name, kind, description, affected files/commands
  - Approve / Deny buttons
  - "Always approve this type" checkbox
- **Notification queue panel**: slide-out panel showing pending permission requests
  - Badge count on the panel trigger
  - Bulk approve/deny actions
  - History of past decisions
- Permission rules engine: check auto-approve rules before prompting user
- Rules management in settings: view/edit/delete auto-approve rules
- Timeout handling: auto-deny after configurable period with notification
- `permission_requests` table integration

**Dependencies:** WP 4.1, WP 3.3

**Complexity:** L

---

### WP 4.4: Native OS Notifications

**Description:** Implement native operating system notifications for key events: agent completion, permission requests requiring attention, errors, and long-running task completions (when app is in background).

**Key Deliverables:**
- Tauri notification plugin integration
- Notification triggers: session complete, permission request pending, agent error, agent disconnected
- Notification preferences in settings (per event type toggle)
- Click-to-focus: clicking notification brings app to foreground and navigates to relevant context
- Sound preferences (system default, custom, none)
- Do-not-disturb respect (OS-level)
- Badge count on dock/taskbar icon (macOS, Windows)

**Dependencies:** WP 4.1

**Complexity:** S

---

### WP 4.5: Python Whisper Voice Service

**Description:** Implement the FastAPI voice transcription service using `faster-whisper`. Support automatic hardware detection (CUDA, MPS, CPU) and model auto-selection based on available resources. For Apple Silicon, fall back to `lightning-whisper-mlx`.

**Key Deliverables:**
- Hardware detection: CUDA GPU → float16, Apple MPS → float16, CPU → int8
- Model auto-selection:
  - ≤4GB RAM: `tiny`
  - 4–8GB: `base`
  - 8GB: `small`
  - 16GB+: `medium`
  - 16GB+ with GPU: `large-v3`
- FastAPI endpoints:
  - `POST /transcribe` — file upload, returns text
  - `GET /transcribe/stream` — SSE streaming transcription
  - `GET /health` — service health + loaded model info
  - `GET /model-info` — current model, device, compute type
- Apple Silicon path: detect MPS, use `lightning-whisper-mlx` instead of `faster-whisper`
- Model download management (first-run download with progress)
- Configurable language and task (transcribe vs. translate)
- Audio preprocessing: format conversion, noise gate

**Dependencies:** WP 1.6

**Complexity:** L

---

### WP 4.6: Voice Input UI Integration

**Description:** Add voice input capability to the chat interface. A microphone button in the input bar triggers recording, sends audio to the local Whisper service, and inserts the transcribed text into the message input.

**Key Deliverables:**
- Microphone button in chat input bar
- Browser MediaRecorder API integration for audio capture
- Real-time audio level visualization during recording
- Audio sent to Python sidecar `/transcribe` endpoint
- Streaming transcription display (SSE from `/transcribe/stream`)
- Transcribed text inserted into message input (editable before sending)
- Voice service status indicator (connected, loading model, unavailable)
- Settings: push-to-talk vs. toggle, voice language selection
- Keyboard shortcut for voice input (e.g., `Cmd+Shift+V`)

**Dependencies:** WP 4.5, WP 3.3

**Complexity:** M

---

## Phase 5: Polish & Future-Proofing

### WP 5.1: Usage Tracking Dashboard

**Description:** Build a visual dashboard for AI usage metrics: daily/weekly/monthly token usage, cost breakdowns by agent and model, trend charts, and budget alerts.

**Key Deliverables:**
- Dashboard page accessible from sidebar
- Charts: daily token usage (bar chart), cost over time (line chart), usage by agent (pie chart)
- Breakdown table: model, tokens in/out, cache hits, estimated cost
- Time range selector: today, 7d, 30d, 90d, all time
- Export usage data as CSV
- Budget alert configuration: set monthly budget, show warning at threshold
- Chart library: `recharts` or `visx`
- Data sourced from `daily_usage` table + real-time from `usage_records`

**Dependencies:** WP 2.6, WP 3.1

**Complexity:** L

---

### WP 5.2: WebSocket Server Scaffold

**Description:** Scaffold a WebSocket server in the Rust backend to enable future remote session capabilities (e.g., connecting from a browser on another device, or from a mobile companion app).

**Key Deliverables:**
- WebSocket server using `tokio-tungstenite` (disabled by default)
- Configuration option to enable with port selection
- Authentication token system for remote connections
- Message protocol: mirror of Tauri IPC commands over WebSocket
- Connection management: max connections, heartbeat, timeout
- TLS support placeholder
- Documentation of the WebSocket API for future client implementations

**Dependencies:** WP 2.3

**Complexity:** M

---

### WP 5.3: Orchestrator Mode Placeholder

**Description:** Create the scaffolding for an "orchestrator" mode (OpenClaw/NanoClaw) where CloudCode can coordinate multiple agents on subtasks of a larger project. This is a future feature — only the architecture and UI placeholders are implemented now.

**Key Deliverables:**
- Orchestrator module in Rust backend (interfaces only, minimal implementation)
- Task graph data model: tasks with dependencies, assigned agents, status
- UI placeholder: "Orchestrator" tab in sidebar with "Coming Soon" state
- Design document for multi-agent coordination protocol
- Python sidecar placeholder endpoint for orchestration logic
- Feature flag to show/hide orchestrator UI

**Dependencies:** WP 2.1, WP 4.1

**Complexity:** M

---

### WP 5.4: Liquid Glass / Transparency Theme

**Description:** Implement the premium visual theme with liquid glass/transparency effects. Use platform-specific APIs (vibrancy on macOS, Mica on Windows 11, blur on Linux) combined with CSS backdrop-filter and glassmorphism styles.

**Key Deliverables:**
- Tauri window vibrancy/transparency configuration per platform
- CSS glassmorphism classes: frosted glass panels, translucent cards
- `backdrop-filter: blur()` effects on key surfaces
- Animated gradient backgrounds
- Theme variant: "Glass" alongside Light and Dark
- Performance profiling: ensure transparency effects don't degrade performance
- Graceful fallback on unsupported platforms (solid colors)
- CSS variable overrides for glass theme colors and opacities

**Dependencies:** WP 1.4, WP 3.1

**Complexity:** M

---

### WP 5.5: Responsive Design + Accessibility

**Description:** Ensure the application is usable across different window sizes (though not mobile — it's a desktop app) and meets accessibility standards (WCAG 2.1 AA). Support keyboard navigation, screen readers, and high contrast.

**Key Deliverables:**
- Minimum window size handling with graceful layout collapse
- Keyboard navigation for all interactive elements (tab order, focus rings)
- ARIA labels on all interactive components
- Screen reader testing with VoiceOver (macOS), NVDA (Windows)
- High contrast mode support
- Focus trap in modals and dialogs
- Reduced motion support (`prefers-reduced-motion`)
- Color contrast verification for all theme variants
- Semantic HTML throughout

**Dependencies:** WP 3.1 through WP 3.10

**Complexity:** L

---

### WP 5.6: Error Handling, Logging, Crash Recovery

**Description:** Implement comprehensive error handling, structured logging, and crash recovery mechanisms. Ensure the app degrades gracefully on failures and can recover state after unexpected shutdowns.

**Key Deliverables:**
- Rust: `thiserror`-based error types for all modules
- Rust: structured logging with `tracing` crate (file + console output)
- Frontend: global error boundary with recovery UI
- Frontend: error toast notifications for non-fatal errors
- Agent crash recovery: detect subprocess exit, offer reconnect
- Session recovery: persist enough state to resume after app crash
- Log rotation and cleanup (keep last N days)
- Debug info export: collect logs + system info for bug reports
- Sentry or similar crash reporting integration (optional, user opt-in)
- Health monitoring: periodic checks on agent processes, DB, Python sidecar

**Dependencies:** All previous WPs

**Complexity:** L

---

## Key Technical Risks & Mitigations

### 1. ACP `!Send` Futures Constraint

**Risk:** The `agent-client-protocol` crate produces `!Send` futures, which cannot be used with the standard `tokio::spawn`. This fundamentally constrains how the async runtime is structured and can lead to subtle bugs or deadlocks.

**Mitigation:**
- Dedicate a thread with `tokio::task::LocalSet` for all ACP operations.
- Use `mpsc` channels to bridge between the `LocalSet` thread and Tauri's regular async context.
- Write integration tests specifically for the threading model.
- Document the architecture clearly so future contributors understand the constraint.

### 2. Agent CLI Compatibility and ACP Support

**Risk:** Not all agents have stable ACP support. Claude Code requires running as an MCP server (`claude mcp serve`) rather than native ACP. Gemini CLI's ACP support is undocumented. Agent CLIs may change their interfaces between versions.

**Mitigation:**
- Abstract agent differences behind the `AgentHarness` trait — each agent gets its own implementation.
- Version-pin agent CLI compatibility and test against specific versions.
- Graceful degradation: if ACP fails, show clear error with troubleshooting steps.
- Community-maintained compatibility matrix.

### 3. Cross-Platform Python Sidecar

**Risk:** Python environment detection and `uv` availability vary across macOS, Windows, and Linux. GPU detection for whisper model selection is platform-specific. Users may not have Python installed.

**Mitigation:**
- Bundle `uv` binary with the app (it's a single static binary).
- Voice features are opt-in — the app works fully without the Python sidecar.
- Fall back gracefully: no GPU → CPU model, no Python → voice disabled with clear message.
- Provide a "Download Python" helper in settings.

### 4. Config File Corruption

**Risk:** Writing to agent config files (JSON, TOML, YAML) risks corruption if the write is interrupted, or if the file format has been changed by a newer version of the agent CLI.

**Mitigation:**
- Atomic writes (write to temp file, then rename).
- Backup before modification (`.bak` file).
- Config validation before write.
- Read-before-write to merge changes rather than overwrite.
- External change detection (file modified timestamp check).

### 5. Performance with Large Chat Histories

**Risk:** Chat sessions with thousands of messages (common in long coding sessions) could degrade UI performance and SQLite query speed.

**Mitigation:**
- Virtual scrolling for the message list (only render visible messages).
- Paginated message loading from SQLite (load 50 at a time, load more on scroll up).
- SQLite indexes on all query-critical columns.
- Background cleanup of old sessions (configurable retention).
- Debounced search with SQLite FTS (full-text search) for chat history.

### 6. Multiple Simultaneous Agent Sessions

**Risk:** Running multiple agent subprocesses simultaneously (e.g., tabbed multi-project with different agents) increases memory usage and complexity in the connection manager.

**Mitigation:**
- Connection pooling with configurable max concurrent agents.
- Lazy session initialization — only start agent when tab is focused.
- Session suspension — pause inactive sessions, resume on focus.
- Memory monitoring with warnings when approaching limits.

### 7. Tauri 2 Ecosystem Maturity

**Risk:** Tauri 2 is relatively new. Some plugins may have bugs, documentation gaps, or breaking changes in minor versions.

**Mitigation:**
- Pin all Tauri plugin versions.
- Contribute upstream fixes for bugs encountered.
- Maintain a thin abstraction layer over Tauri-specific APIs for future portability.
- Monitor Tauri Discord and GitHub for known issues.

### 8. Streaming Rendering Performance

**Risk:** Rendering streaming markdown with syntax highlighting for every character/chunk can cause jank, especially with large code blocks or rapid streaming.

**Mitigation:**
- Debounce markdown parsing (parse every 50-100ms, not every character).
- Use incremental parsing where possible.
- Lazy syntax highlighting (highlight only visible code blocks).
- Web Worker for markdown parsing if needed.
- Profile and benchmark with realistic streaming rates.
