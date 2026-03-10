# CloudCode — Technical Architecture Document

**Version:** 1.0
**Date:** March 9, 2026
**Status:** Draft

---

## 1. System Architecture Overview

```
┌──────────────────────────────────────────────────────────────────┐
│                     CloudCode Desktop App                        │
│                          (Tauri v2)                               │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │              Frontend (SolidJS + Tailwind)                 │  │
│  │  ┌──────────┐ ┌──────────┐ ┌────────┐ ┌───────────────┐  │  │
│  │  │  Chat UI │ │ Settings │ │ Models │ │ Project View  │  │  │
│  │  └──────────┘ └──────────┘ └────────┘ └───────────────┘  │  │
│  │  ┌──────────┐ ┌──────────┐ ┌────────────────────────┐    │  │
│  │  │   MCPs   │ │  Skills  │ │  Permission Manager    │    │  │
│  │  └──────────┘ └──────────┘ └────────────────────────┘    │  │
│  └───────────────────────┬────────────────────────────────────┘  │
│                          │ Tauri IPC (Commands + Events)         │
│  ┌───────────────────────┴────────────────────────────────────┐  │
│  │                Rust Backend (tauri-core)                    │  │
│  │                                                            │  │
│  │  ┌──────────────────┐  ┌──────────────────────────────┐   │  │
│  │  │  ACP Client      │  │  Config Manager               │   │  │
│  │  │  (JSON-RPC 2.0)  │  │  (TOML/JSON read/write)       │   │  │
│  │  └────────┬─────────┘  └──────────────────────────────┘   │  │
│  │           │                                                │  │
│  │  ┌────────┴─────────┐  ┌──────────────────────────────┐   │  │
│  │  │  Process Manager │  │  MCP Propagator               │   │  │
│  │  │  (spawn/kill/    │  │  (writes MCP configs per      │   │  │
│  │  │   stdio pipes)   │  │   agent format)                │   │  │
│  │  └──────────────────┘  └──────────────────────────────┘   │  │
│  │                                                            │  │
│  │  ┌──────────────────┐  ┌──────────────────────────────┐   │  │
│  │  │  STT Engine      │  │  Notification Service         │   │  │
│  │  │  (whisper-rs)    │  │  (tauri-plugin-notification)   │   │  │
│  │  └──────────────────┘  └──────────────────────────────┘   │  │
│  │                                                            │  │
│  │  ┌──────────────────┐  ┌──────────────────────────────┐   │  │
│  │  │  SQLite DB       │  │  WebSocket Bridge (Phase 3)   │   │  │
│  │  │  (sessions,      │  │  (remote session control)     │   │  │
│  │  │   messages, etc) │  │                                │   │  │
│  │  └──────────────────┘  └──────────────────────────────┘   │  │
│  └────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────┘
                              │
              ┌───────────────┼───────────────┐
              │               │               │
         ┌────┴────┐    ┌────┴────┐    ┌─────┴─────┐
         │ Claude  │    │ Codex   │    │ Copilot   │  ... (any ACP agent)
         │ Code    │    │ CLI     │    │ CLI       │
         │ --acp   │    │ --acp   │    │ --acp     │
         └─────────┘    └─────────┘    └───────────┘
              ▲               ▲               ▲
              │               │               │
              └───── stdio (JSON-RPC 2.0, newline-delimited) ─────┘
```

---

## 2. Technology Stack

| Layer | Technology | Justification |
|-------|-----------|---------------|
| Desktop Shell | **Tauri v2** (Rust) | 40% faster startup than Electron, 30-40MB idle RAM vs 200MB+, capability-based security, native process spawning |
| Frontend | **SolidJS** | 6x smaller bundle than React, 50-70% faster rendering via signals (no VDOM), ideal for real-time streaming chat |
| Styling | **Tailwind CSS** | Utility-first, works well with glass-morphism custom classes, tree-shakes unused styles |
| UI Components | **Kobalte** (headless) + custom glass theme | Accessible primitives, full styling control for liquid glass aesthetic |
| Routing | **@solidjs/router** | SolidJS-native, lazy loading, data fetching integration |
| Protocol | **ACP** (Agent Client Protocol) | JSON-RPC 2.0 over stdio, adopted by 19+ agents, official Rust SDK available |
| Database | **SQLite** via `tauri-plugin-sql` | Embedded, zero-config, handles sessions/messages/usage efficiently |
| Config | **TOML** (app settings) + **JSON** (MCP configs) | TOML for human-readable settings; JSON for MCP because agents expect JSON |
| STT | **whisper-rs** (Whisper.cpp Rust bindings) | Fully offline, cross-platform, supports 20+ languages |
| Notifications | **tauri-plugin-notification** | Native system notifications on all platforms |
| File Dialogs | **tauri-plugin-dialog** | Native file/folder picker |
| Window Effects | **window-vibrancy** crate | macOS vibrancy + Windows acrylic blur |

---

## 3. Agent Client Protocol (ACP) Implementation

### 3.1 Protocol Overview

ACP is a JSON-RPC 2.0-based protocol for bidirectional communication between a client (CloudCode) and AI coding agents. Built by JetBrains and Zed Industries, it is the emerging standard for editor-agent integration.

**Transport:** Newline-delimited JSON over stdio (local) or HTTP+SSE (remote)
**Specification:** [agentclientprotocol.com/protocol/schema](https://agentclientprotocol.com/protocol/schema)
**Official SDKs:** TypeScript, Python, Rust (`agent-client-protocol` crate on crates.io)

### 3.2 Supported Agents

| Agent | Invocation Command | ACP Status |
|-------|--------------------|------------|
| Claude Code | `claude-code --acp` | Stable |
| Codex CLI | `codex-acp` | Stable |
| Gemini CLI | `gemini --experimental-acp` | Stable |
| GitHub Copilot CLI | `copilot --acp` | Public Preview |
| OpenCode | `opencode acp` | Registry |
| Goose | Via ACP registry | Stable |
| Kiro CLI | `kiro-cli acp` | Stable |
| Cline | Configurable | Registry |
| Cursor | Via JetBrains registry | Registry (March 2026) |
| Aider | Subprocess fallback | No native ACP |

### 3.3 Message Lifecycle

```
Client (CloudCode)                    Agent (e.g., Claude Code)
       │                                      │
       │──── initialize ─────────────────────>│
       │<─── initialize response ─────────────│  (capability negotiation)
       │                                      │
       │──── session/new ────────────────────>│
       │<─── session/new response ────────────│  (returns sessionId)
       │                                      │
       │──── session/prompt ─────────────────>│
       │<─── session/update (chunk) ──────────│  (streaming text)
       │<─── session/update (chunk) ──────────│
       │<─── session/update (tool_call) ──────│  (agent wants to use a tool)
       │<─── session/request_permission ──────│  (asks user to approve)
       │──── permission response ────────────>│  (user approves/rejects)
       │<─── session/update (tool_result) ────│  (tool execution result)
       │<─── session/update (message) ────────│  (final response)
       │                                      │
       │──── session/cancel ─────────────────>│  (optional: abort mid-turn)
       │                                      │
       │──── session/load ───────────────────>│  (resume previous session)
       │<─── session/load response ───────────│
```

### 3.4 JSON-RPC Message Examples

**Initialize (Client -> Agent):**
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocolVersion": 1,
    "clientCapabilities": {
      "fs": { "readTextFile": true, "writeTextFile": true },
      "terminal": true
    },
    "clientInfo": { "name": "cloudcode", "version": "1.0.0" }
  }
}
```

**Initialize Response (Agent -> Client):**
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "protocolVersion": 1,
    "agentCapabilities": {
      "loadSession": true,
      "promptCapabilities": { "text": true, "image": true, "resource": true },
      "mcp": true,
      "supportsStreaming": true,
      "toolApproval": true
    },
    "agentInfo": { "name": "claude-code", "version": "1.0.0" }
  }
}
```

**Create Session (Client -> Agent):**
```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "session/new",
  "params": {
    "cwd": "/home/user/my-project",
    "mcpServers": [
      {
        "name": "github-mcp",
        "command": "mcp-github",
        "arguments": ["--token", "${GITHUB_TOKEN}"],
        "env": { "GITHUB_TOKEN": "ghp_..." }
      }
    ]
  }
}
```

**Send Prompt (Client -> Agent):**
```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "session/prompt",
  "params": {
    "sessionId": "sess_abc123",
    "content": [
      { "type": "text", "text": "Refactor the auth module to use JWT" },
      {
        "type": "resource",
        "uri": "file:///home/user/my-project/src/auth.ts",
        "mimeType": "text/typescript"
      }
    ]
  }
}
```

**Streaming Response Chunks (Agent -> Client, notifications):**
```json
{"jsonrpc":"2.0","method":"session/update","params":{"sessionId":"sess_abc123","update":{"kind":"chunk","type":"agent_message","content":"I'll refactor"}}}
{"jsonrpc":"2.0","method":"session/update","params":{"sessionId":"sess_abc123","update":{"kind":"chunk","type":"agent_message","content":" the auth module"}}}
```

**Tool Call (Agent -> Client, notification):**
```json
{
  "jsonrpc": "2.0",
  "method": "session/update",
  "params": {
    "sessionId": "sess_abc123",
    "update": {
      "kind": "tool_call",
      "toolCallId": "call_xyz",
      "toolName": "write_file",
      "toolInput": {
        "path": "/home/user/my-project/src/auth.ts",
        "content": "// refactored JWT auth code..."
      }
    }
  }
}
```

**Permission Request (Agent -> Client, request):**
```json
{
  "jsonrpc": "2.0",
  "id": 4,
  "method": "session/request_permission",
  "params": {
    "sessionId": "sess_abc123",
    "request": {
      "kind": "tool_call_permission",
      "toolCallId": "call_xyz",
      "toolName": "write_file",
      "toolInput": { "path": "/home/user/my-project/src/auth.ts" },
      "options": [
        { "id": "allow_once", "label": "Allow Once" },
        { "id": "allow_always", "label": "Allow Always" },
        { "id": "reject", "label": "Reject" }
      ]
    }
  }
}
```

**Permission Response (Client -> Agent):**
```json
{
  "jsonrpc": "2.0",
  "id": 4,
  "result": { "outcome": "selected", "selectedOptionId": "allow_once" }
}
```

### 3.5 Rust ACP Client Implementation

```rust
use std::process::Stdio;
use tokio::process::{Command, Child};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use serde::{Serialize, Deserialize};
use serde_json::Value;

/// Represents an active ACP agent process
pub struct AcpAgent {
    child: Child,
    stdin: tokio::process::ChildStdin,
    stdout_reader: BufReader<tokio::process::ChildStdout>,
    next_id: u64,
}

impl AcpAgent {
    /// Spawn an agent with ACP mode
    pub async fn spawn(binary: &str, args: &[&str], cwd: &str) -> Result<Self, String> {
        let mut child = Command::new(binary)
            .args(args)
            .current_dir(cwd)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true)
            .spawn()
            .map_err(|e| format!("Failed to spawn agent: {}", e))?;

        let stdin = child.stdin.take().unwrap();
        let stdout = child.stdout.take().unwrap();
        let stdout_reader = BufReader::new(stdout);

        Ok(Self {
            child,
            stdin,
            stdout_reader,
            next_id: 1,
        })
    }

    /// Send a JSON-RPC request and return the response
    pub async fn send_request(&mut self, method: &str, params: Value) -> Result<Value, String> {
        let id = self.next_id;
        self.next_id += 1;

        let request = serde_json::json!({
            "jsonrpc": "2.0",
            "id": id,
            "method": method,
            "params": params
        });

        let mut msg = serde_json::to_string(&request).unwrap();
        msg.push('\n');

        self.stdin
            .write_all(msg.as_bytes())
            .await
            .map_err(|e| format!("Failed to write to agent stdin: {}", e))?;
        self.stdin.flush().await.map_err(|e| e.to_string())?;

        // Read response (blocking until we get one with matching id)
        loop {
            let mut line = String::new();
            self.stdout_reader
                .read_line(&mut line)
                .await
                .map_err(|e| format!("Failed to read from agent stdout: {}", e))?;

            let parsed: Value = serde_json::from_str(&line.trim())
                .map_err(|e| format!("Invalid JSON from agent: {}", e))?;

            if parsed.get("id") == Some(&serde_json::json!(id)) {
                return Ok(parsed);
            }

            // If it's a notification (no id), handle it separately
            if parsed.get("id").is_none() {
                // Queue notification for event handler
                self.handle_notification(parsed).await;
            }
        }
    }

    /// Initialize the ACP connection
    pub async fn initialize(&mut self) -> Result<Value, String> {
        self.send_request("initialize", serde_json::json!({
            "protocolVersion": 1,
            "clientCapabilities": {
                "fs": { "readTextFile": true, "writeTextFile": true },
                "terminal": true
            },
            "clientInfo": { "name": "cloudcode", "version": "1.0.0" }
        })).await
    }

    /// Create a new session
    pub async fn new_session(
        &mut self,
        cwd: &str,
        mcp_servers: Vec<Value>
    ) -> Result<String, String> {
        let response = self.send_request("session/new", serde_json::json!({
            "cwd": cwd,
            "mcpServers": mcp_servers
        })).await?;

        response["result"]["sessionId"]
            .as_str()
            .map(String::from)
            .ok_or("No sessionId in response".to_string())
    }

    /// Send a prompt
    pub async fn prompt(
        &mut self,
        session_id: &str,
        content: Vec<Value>
    ) -> Result<Value, String> {
        self.send_request("session/prompt", serde_json::json!({
            "sessionId": session_id,
            "content": content
        })).await
    }

    /// Handle incoming notification (session/update, etc.)
    async fn handle_notification(&self, notification: Value) {
        // Emit to frontend via Tauri event system
        // This is called from the read loop
    }

    /// Kill the agent process
    pub async fn kill(&mut self) -> Result<(), String> {
        self.child.kill().await.map_err(|e| e.to_string())
    }
}
```

### 3.6 Non-ACP Agent Fallback (Subprocess Mode)

For agents that don't support ACP (e.g., Aider), CloudCode falls back to subprocess mode:

```rust
/// Fallback for agents without ACP support
pub struct SubprocessAgent {
    child: Child,
    stdin: tokio::process::ChildStdin,
    stdout_reader: BufReader<tokio::process::ChildStdout>,
}

impl SubprocessAgent {
    pub async fn spawn(binary: &str, args: &[&str], cwd: &str) -> Result<Self, String> {
        let mut child = Command::new(binary)
            .args(args)
            .arg("-p") // non-interactive/prompt mode flag (varies per agent)
            .current_dir(cwd)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true)
            .spawn()
            .map_err(|e| format!("Failed to spawn agent: {}", e))?;

        let stdin = child.stdin.take().unwrap();
        let stdout = child.stdout.take().unwrap();

        Ok(Self {
            child,
            stdin,
            stdout_reader: BufReader::new(stdout),
        })
    }

    /// Send a prompt as raw text and read raw text response
    pub async fn send_prompt(&mut self, prompt: &str) -> Result<String, String> {
        let mut msg = prompt.to_string();
        msg.push('\n');
        self.stdin.write_all(msg.as_bytes()).await.map_err(|e| e.to_string())?;

        let mut output = String::new();
        loop {
            let mut line = String::new();
            let bytes = self.stdout_reader.read_line(&mut line).await.map_err(|e| e.to_string())?;
            if bytes == 0 { break; }
            output.push_str(&line);
        }
        Ok(output)
    }
}
```

---

## 4. Tauri IPC Architecture

### 4.1 Command Layer (Frontend -> Backend)

Commands handle request-response patterns. Each is a Rust function exposed to the frontend:

```rust
// src-tauri/src/commands/chat.rs

#[tauri::command]
async fn send_prompt(
    state: State<'_, AppState>,
    session_id: String,
    content: String,
    agent_harness_id: String,
) -> Result<String, String> {
    let agents = state.agents.lock().await;
    let agent = agents.get(&agent_harness_id)
        .ok_or("Agent not found")?;

    agent.prompt(&session_id, vec![
        serde_json::json!({ "type": "text", "text": content })
    ]).await
}

#[tauri::command]
async fn switch_agent(
    state: State<'_, AppState>,
    session_id: String,
    new_harness_id: String,
    project_path: String,
) -> Result<String, String> {
    // 1. Get conversation history from current session
    let history = state.db.get_session_messages(&session_id).await?;

    // 2. Spawn new agent
    let harness = state.config.get_harness(&new_harness_id)?;
    let mut new_agent = AcpAgent::spawn(&harness.binary, &harness.flags, &project_path).await?;
    new_agent.initialize().await?;

    // 3. Create new session with context transfer (placeholder)
    let new_session_id = new_agent.new_session(&project_path, vec![]).await?;

    // 4. Placeholder: transfer context
    transfer_context(&new_agent, &new_session_id, &history).await?;

    // 5. Store in state
    state.agents.lock().await.insert(new_harness_id, new_agent);

    Ok(new_session_id)
}

/// Placeholder method for context transfer between agents
async fn transfer_context(
    agent: &AcpAgent,
    session_id: &str,
    history: &[Message],
) -> Result<(), String> {
    // Phase 1: No-op placeholder
    // Phase 2: Summarize conversation and send as system prompt
    // Phase 3: Full session/load with conversation history
    Ok(())
}
```

### 4.2 Event Layer (Backend -> Frontend)

Events handle streaming data and notifications:

```rust
// src-tauri/src/events.rs

use tauri::Emitter;

#[derive(Clone, serde::Serialize)]
pub struct ChatChunkEvent {
    pub session_id: String,
    pub chunk_type: String, // "agent_message", "agent_thought"
    pub content: String,
}

#[derive(Clone, serde::Serialize)]
pub struct ToolCallEvent {
    pub session_id: String,
    pub tool_call_id: String,
    pub tool_name: String,
    pub tool_input: serde_json::Value,
}

#[derive(Clone, serde::Serialize)]
pub struct PermissionRequestEvent {
    pub session_id: String,
    pub request_id: u64,
    pub tool_name: String,
    pub tool_input: serde_json::Value,
    pub options: Vec<PermissionOption>,
}

/// Background task that reads agent stdout and emits events
pub async fn agent_event_loop(
    app: tauri::AppHandle,
    agent: &mut AcpAgent,
) {
    loop {
        let mut line = String::new();
        match agent.stdout_reader.read_line(&mut line).await {
            Ok(0) => break, // EOF — agent process ended
            Ok(_) => {
                if let Ok(msg) = serde_json::from_str::<Value>(&line.trim()) {
                    match msg.get("method").and_then(|m| m.as_str()) {
                        Some("session/update") => {
                            let update = &msg["params"]["update"];
                            match update["kind"].as_str() {
                                Some("chunk") => {
                                    let _ = app.emit("chat-chunk", ChatChunkEvent {
                                        session_id: msg["params"]["sessionId"]
                                            .as_str().unwrap_or("").to_string(),
                                        chunk_type: update["type"]
                                            .as_str().unwrap_or("agent_message").to_string(),
                                        content: update["content"]
                                            .as_str().unwrap_or("").to_string(),
                                    });
                                },
                                Some("tool_call") => {
                                    let _ = app.emit("tool-call", ToolCallEvent {
                                        session_id: msg["params"]["sessionId"]
                                            .as_str().unwrap_or("").to_string(),
                                        tool_call_id: update["toolCallId"]
                                            .as_str().unwrap_or("").to_string(),
                                        tool_name: update["toolName"]
                                            .as_str().unwrap_or("").to_string(),
                                        tool_input: update["toolInput"].clone(),
                                    });
                                },
                                _ => {}
                            }
                        },
                        Some("session/request_permission") => {
                            let _ = app.emit("permission-request", PermissionRequestEvent {
                                session_id: msg["params"]["sessionId"]
                                    .as_str().unwrap_or("").to_string(),
                                request_id: msg["id"].as_u64().unwrap_or(0),
                                tool_name: msg["params"]["request"]["toolName"]
                                    .as_str().unwrap_or("").to_string(),
                                tool_input: msg["params"]["request"]["toolInput"].clone(),
                                options: vec![], // parse from msg
                            });
                        },
                        _ => {}
                    }
                }
            },
            Err(_) => break,
        }
    }
}
```

### 4.3 Frontend Event Listeners (SolidJS)

```typescript
// src/hooks/useAgentStream.ts
import { createSignal, createEffect, onCleanup } from "solid-js";
import { listen } from "@tauri-apps/api/event";

export function useAgentStream(sessionId: () => string) {
    const [streamingContent, setStreamingContent] = createSignal("");
    const [isStreaming, setIsStreaming] = createSignal(false);
    const [toolCalls, setToolCalls] = createSignal<ToolCall[]>([]);
    const [permissionRequest, setPermissionRequest] = createSignal<PermissionRequest | null>(null);

    createEffect(() => {
        const unlisteners: (() => void)[] = [];

        // Listen for streaming text chunks
        listen("chat-chunk", (event: any) => {
            if (event.payload.session_id === sessionId()) {
                setIsStreaming(true);
                setStreamingContent(prev => prev + event.payload.content);
            }
        }).then(fn => unlisteners.push(fn));

        // Listen for tool calls
        listen("tool-call", (event: any) => {
            if (event.payload.session_id === sessionId()) {
                setToolCalls(prev => [...prev, event.payload]);
            }
        }).then(fn => unlisteners.push(fn));

        // Listen for permission requests
        listen("permission-request", (event: any) => {
            if (event.payload.session_id === sessionId()) {
                setPermissionRequest(event.payload);
            }
        }).then(fn => unlisteners.push(fn));

        // Listen for message completion
        listen("chat-complete", (event: any) => {
            if (event.payload.session_id === sessionId()) {
                setIsStreaming(false);
            }
        }).then(fn => unlisteners.push(fn));

        onCleanup(() => unlisteners.forEach(fn => fn()));
    });

    return { streamingContent, isStreaming, toolCalls, permissionRequest };
}
```

---

## 5. Frontend Architecture (SolidJS)

### 5.1 Project Structure

```
src/
├── App.tsx                    # Root component + router
├── index.tsx                  # Entry point
├── index.css                  # Global styles + Tailwind + glass theme
│
├── routes/
│   ├── Home.tsx               # Home / Agent Manager page
│   ├── Settings.tsx           # Settings page
│   ├── Models.tsx             # Models & usage page
│   ├── Mcps.tsx               # MCP management page
│   ├── Skills.tsx             # Skills management page
│   └── Project.tsx            # Project view (file tree + chat)
│
├── components/
│   ├── chat/
│   │   ├── ChatInterface.tsx  # Main chat container
│   │   ├── MessageBubble.tsx  # Individual message
│   │   ├── StreamingMessage.tsx # Currently streaming response
│   │   ├── InputBar.tsx       # Text input + send + voice
│   │   ├── AgentSelector.tsx  # Agent/model/mode dropdowns
│   │   ├── ToolCallCard.tsx   # Visual tool call display
│   │   └── PermissionModal.tsx # Permission approval modal
│   │
│   ├── layout/
│   │   ├── Sidebar.tsx        # Project sidebar
│   │   ├── TopBar.tsx         # Window controls + navigation
│   │   └── GlassPanel.tsx     # Reusable frosted glass container
│   │
│   ├── settings/
│   │   ├── ApiKeyForm.tsx     # API key entry with validation
│   │   ├── HarnessConfig.tsx  # Agent harness configuration
│   │   └── NotificationPrefs.tsx
│   │
│   ├── models/
│   │   ├── UsageChart.tsx     # Token usage visualization
│   │   ├── ModelList.tsx      # Model management list
│   │   └── CostTracker.tsx    # Cost estimation display
│   │
│   ├── files/
│   │   ├── FileTree.tsx       # Directory tree navigator
│   │   ├── FilePreview.tsx    # Read-only file viewer
│   │   └── DiffView.tsx       # File diff display
│   │
│   └── shared/
│       ├── Dropdown.tsx       # Glass-styled dropdown
│       ├── Toggle.tsx         # On/off toggle switch
│       ├── Button.tsx         # Glass button variants
│       └── Badge.tsx          # Status badge
│
├── stores/
│   ├── chatStore.ts           # Chat messages + sessions (createStore)
│   ├── agentStore.ts          # Agent harnesses + active agents
│   ├── settingsStore.ts       # App settings + API keys
│   ├── mcpStore.ts            # MCP server configs
│   └── projectStore.ts        # Projects + file tree state
│
├── hooks/
│   ├── useAgentStream.ts      # ACP streaming listener
│   ├── useTauriCommand.ts     # Generic Tauri command wrapper
│   ├── useVoiceInput.ts       # Voice recording + STT
│   └── useNotification.ts     # Notification trigger
│
└── lib/
    ├── tauri.ts               # Tauri API wrappers
    ├── markdown.ts            # Markdown rendering config
    └── constants.ts           # App constants
```

### 5.2 State Management Pattern

```typescript
// stores/chatStore.ts
import { createStore } from "solid-js/store";

interface Message {
    id: string;
    sessionId: string;
    role: "user" | "agent" | "system";
    content: string;
    agentHarnessId: string;
    model: string;
    timestamp: number;
    tokenCountInput?: number;
    tokenCountOutput?: number;
    toolCalls?: ToolCall[];
}

interface ChatState {
    sessions: Record<string, {
        id: string;
        projectId: string;
        agentHarnessId: string;
        messages: Message[];
        status: "active" | "archived";
    }>;
    activeSessionId: string | null;
    streamingContent: string;
    isStreaming: boolean;
}

const [chatState, setChatState] = createStore<ChatState>({
    sessions: {},
    activeSessionId: null,
    streamingContent: "",
    isStreaming: false,
});

// Append a message to the active session
export function addMessage(message: Message) {
    const sid = chatState.activeSessionId;
    if (!sid) return;
    setChatState("sessions", sid, "messages", (msgs) => [...msgs, message]);
}

// Append streaming chunk
export function appendStreamChunk(chunk: string) {
    setChatState("streamingContent", (prev) => prev + chunk);
}

// Finalize streaming into a message
export function finalizeStream(agentHarnessId: string, model: string) {
    const content = chatState.streamingContent;
    if (!content) return;

    addMessage({
        id: crypto.randomUUID(),
        sessionId: chatState.activeSessionId!,
        role: "agent",
        content,
        agentHarnessId,
        model,
        timestamp: Date.now(),
    });

    setChatState("streamingContent", "");
    setChatState("isStreaming", false);
}
```

### 5.3 Liquid Glass CSS Theme

```css
/* index.css — Glass morphism utilities */

:root {
    --glass-bg: rgba(255, 255, 255, 0.05);
    --glass-border: rgba(255, 255, 255, 0.1);
    --glass-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
    --glass-blur: 20px;
    --glass-bg-dark: rgba(0, 0, 0, 0.3);
    --glass-border-dark: rgba(255, 255, 255, 0.08);
    --radius: 16px;
    --transition: 300ms cubic-bezier(0.4, 0, 0.2, 1);
}

.glass-panel {
    background: var(--glass-bg-dark);
    backdrop-filter: blur(var(--glass-blur));
    -webkit-backdrop-filter: blur(var(--glass-blur));
    border: 1px solid var(--glass-border-dark);
    border-radius: var(--radius);
    box-shadow: var(--glass-shadow);
    transition: all var(--transition);
}

.glass-panel:hover {
    background: rgba(255, 255, 255, 0.08);
    border-color: rgba(255, 255, 255, 0.15);
}

.glass-sidebar {
    background: rgba(0, 0, 0, 0.5);
    backdrop-filter: blur(30px);
    border-right: 1px solid var(--glass-border-dark);
}

.glass-input {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    color: white;
    transition: all var(--transition);
}

.glass-input:focus {
    background: rgba(255, 255, 255, 0.08);
    border-color: rgba(100, 149, 237, 0.5);
    box-shadow: 0 0 20px rgba(100, 149, 237, 0.1);
    outline: none;
}

.glass-button {
    background: rgba(100, 149, 237, 0.2);
    border: 1px solid rgba(100, 149, 237, 0.3);
    border-radius: 10px;
    color: white;
    cursor: pointer;
    transition: all var(--transition);
}

.glass-button:hover {
    background: rgba(100, 149, 237, 0.35);
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(100, 149, 237, 0.2);
}

.glass-dropdown {
    background: rgba(0, 0, 0, 0.6);
    backdrop-filter: blur(25px);
    border: 1px solid var(--glass-border-dark);
    border-radius: 12px;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.5);
}
```

---

## 6. Database Schema (SQLite)

```sql
-- Projects
CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    path TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    last_opened_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
);

-- Agent Harnesses
CREATE TABLE agent_harnesses (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    binary_path TEXT NOT NULL,
    acp_supported INTEGER NOT NULL DEFAULT 1,
    launch_flags TEXT DEFAULT '',        -- JSON array of flags
    default_model TEXT,
    created_at INTEGER NOT NULL
);

-- Sessions
CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    agent_harness_id TEXT NOT NULL,
    acp_session_id TEXT,                 -- the sessionId returned by the agent
    status TEXT NOT NULL DEFAULT 'active', -- active, archived
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id),
    FOREIGN KEY (agent_harness_id) REFERENCES agent_harnesses(id)
);

-- Messages
CREATE TABLE messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,                  -- user, agent, system
    content TEXT NOT NULL,
    agent_harness_id TEXT,               -- which agent produced this message
    model_used TEXT,
    timestamp INTEGER NOT NULL,
    token_count_input INTEGER DEFAULT 0,
    token_count_output INTEGER DEFAULT 0,
    tool_calls TEXT,                     -- JSON array of tool call objects
    FOREIGN KEY (session_id) REFERENCES sessions(id)
);

-- API Keys (encrypted)
CREATE TABLE api_keys (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL UNIQUE,       -- anthropic, openai, google, etc.
    encrypted_key BLOB NOT NULL,
    created_at INTEGER NOT NULL,
    last_validated_at INTEGER,
    status TEXT DEFAULT 'active'         -- active, invalid, expired
);

-- MCP Servers
CREATE TABLE mcp_servers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    command TEXT NOT NULL,
    arguments TEXT DEFAULT '[]',         -- JSON array
    env_vars TEXT DEFAULT '{}',          -- JSON object
    status TEXT DEFAULT 'disconnected',  -- connected, disconnected, error
    created_at INTEGER NOT NULL
);

-- MCP Server <-> Agent Harness toggles
CREATE TABLE mcp_agent_toggles (
    mcp_server_id TEXT NOT NULL,
    agent_harness_id TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (mcp_server_id, agent_harness_id),
    FOREIGN KEY (mcp_server_id) REFERENCES mcp_servers(id),
    FOREIGN KEY (agent_harness_id) REFERENCES agent_harnesses(id)
);

-- Skills
CREATE TABLE skills (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    content TEXT NOT NULL,               -- skill instructions/prompt
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

-- Skill <-> Agent Harness toggles
CREATE TABLE skill_agent_toggles (
    skill_id TEXT NOT NULL,
    agent_harness_id TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (skill_id, agent_harness_id),
    FOREIGN KEY (skill_id) REFERENCES skills(id),
    FOREIGN KEY (agent_harness_id) REFERENCES agent_harnesses(id)
);

-- Permission Policies
CREATE TABLE permission_policies (
    id TEXT PRIMARY KEY,
    agent_harness_id TEXT NOT NULL,
    category TEXT NOT NULL,              -- file_read, file_write, terminal, network
    auto_approve INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (agent_harness_id) REFERENCES agent_harnesses(id),
    UNIQUE(agent_harness_id, category)
);

-- Usage Statistics
CREATE TABLE usage_stats (
    id TEXT PRIMARY KEY,
    agent_harness_id TEXT NOT NULL,
    model TEXT NOT NULL,
    date TEXT NOT NULL,                  -- YYYY-MM-DD
    input_tokens INTEGER DEFAULT 0,
    output_tokens INTEGER DEFAULT 0,
    api_calls INTEGER DEFAULT 0,
    estimated_cost_cents INTEGER DEFAULT 0,
    FOREIGN KEY (agent_harness_id) REFERENCES agent_harnesses(id),
    UNIQUE(agent_harness_id, model, date)
);

-- Indexes
CREATE INDEX idx_messages_session ON messages(session_id, timestamp);
CREATE INDEX idx_sessions_project ON sessions(project_id, updated_at);
CREATE INDEX idx_usage_date ON usage_stats(date);
```

---

## 7. MCP Propagation System

### 7.1 Problem

Each agent harness reads MCP server configurations from different locations and in different formats:

| Agent | Config Location | Format |
|-------|----------------|--------|
| Claude Code | `~/.claude/claude_desktop_config.json` | JSON |
| Codex CLI | `~/.codex/config.toml` | TOML |
| Copilot CLI | VS Code settings or env vars | JSON |
| OpenCode | `~/.opencode/config.toml` | TOML |

### 7.2 Solution: MCP Propagator

CloudCode maintains a canonical MCP config in its own database. When spawning an agent session, it:

1. Reads the user's global MCP configuration from SQLite
2. Filters by the per-agent toggle settings
3. Passes enabled MCPs directly via ACP `session/new` params (preferred)
4. Falls back to writing agent-specific config files (for non-ACP agents)

```rust
// src-tauri/src/mcp_propagator.rs

use crate::db::McpServer;
use serde_json::Value;

/// Build the mcpServers array for ACP session/new
pub fn build_acp_mcp_config(
    mcp_servers: &[McpServer],
    agent_harness_id: &str,
    toggles: &[(String, String, bool)], // (mcp_id, harness_id, enabled)
) -> Vec<Value> {
    mcp_servers
        .iter()
        .filter(|mcp| {
            toggles.iter().any(|(mid, hid, enabled)| {
                mid == &mcp.id && hid == agent_harness_id && *enabled
            })
        })
        .map(|mcp| {
            serde_json::json!({
                "name": mcp.name,
                "command": mcp.command,
                "arguments": serde_json::from_str::<Value>(&mcp.arguments)
                    .unwrap_or(Value::Array(vec![])),
                "env": serde_json::from_str::<Value>(&mcp.env_vars)
                    .unwrap_or(Value::Object(serde_json::Map::new()))
            })
        })
        .collect()
}

/// Fallback: write Claude Code MCP config file
pub fn write_claude_code_mcp_config(
    mcp_servers: &[McpServer],
    config_path: &str,
) -> Result<(), String> {
    let mut mcp_map = serde_json::Map::new();
    for mcp in mcp_servers {
        let mut server = serde_json::Map::new();
        server.insert("command".into(), Value::String(mcp.command.clone()));
        server.insert(
            "args".into(),
            serde_json::from_str(&mcp.arguments).unwrap_or(Value::Array(vec![])),
        );
        mcp_map.insert(mcp.name.clone(), Value::Object(server));
    }

    let config = serde_json::json!({ "mcpServers": mcp_map });
    std::fs::write(config_path, serde_json::to_string_pretty(&config).unwrap())
        .map_err(|e| e.to_string())
}

/// Fallback: write Codex CLI MCP config (TOML format)
pub fn write_codex_mcp_config(
    mcp_servers: &[McpServer],
    config_path: &str,
) -> Result<(), String> {
    let mut toml_content = String::new();
    for mcp in mcp_servers {
        toml_content.push_str(&format!(
            "[mcp_servers.{}]\ncommand = \"{}\"\n\n",
            mcp.name, mcp.command
        ));
    }
    std::fs::write(config_path, toml_content).map_err(|e| e.to_string())
}
```

---

## 8. Voice Input (On-Device STT)

### 8.1 Architecture

```
User presses voice button
        │
        ▼
Frontend captures audio via Web Audio API (MediaRecorder)
        │
        ▼
Audio blob sent to Rust backend via Tauri command
        │
        ▼
Rust backend runs whisper-rs inference
        │
        ▼
Transcribed text returned to frontend
        │
        ▼
Text populated in input bar
```

### 8.2 Rust Implementation

```rust
// src-tauri/src/stt.rs

use whisper_rs::{WhisperContext, WhisperContextParameters, FullParams, SamplingStrategy};
use std::sync::Mutex;
use tauri::State;

pub struct SttState {
    ctx: Mutex<Option<WhisperContext>>,
    model_path: String,
}

impl SttState {
    pub fn new(model_path: String) -> Self {
        Self {
            ctx: Mutex::new(None),
            model_path,
        }
    }
}

#[tauri::command]
pub async fn init_stt(state: State<'_, SttState>) -> Result<(), String> {
    let params = WhisperContextParameters::default();
    let ctx = WhisperContext::new_with_params(&state.model_path, params)
        .map_err(|e| format!("Failed to load Whisper model: {}", e))?;
    *state.ctx.lock().unwrap() = Some(ctx);
    Ok(())
}

#[tauri::command]
pub async fn transcribe(
    state: State<'_, SttState>,
    audio_samples: Vec<f32>, // PCM f32 samples at 16kHz
) -> Result<String, String> {
    let ctx_guard = state.ctx.lock().unwrap();
    let ctx = ctx_guard.as_ref().ok_or("STT not initialized")?;

    let mut params = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
    params.set_language(Some("en"));
    params.set_print_special(false);
    params.set_print_progress(false);
    params.set_print_realtime(false);
    params.set_print_timestamps(false);
    params.set_n_threads(4);

    let mut state = ctx.create_state()
        .map_err(|e| format!("Failed to create state: {}", e))?;

    state.full(params, &audio_samples)
        .map_err(|e| format!("Transcription failed: {}", e))?;

    let mut result = String::new();
    let n_segments = state.full_n_segments()
        .map_err(|e| format!("Failed to get segments: {}", e))?;

    for i in 0..n_segments {
        let segment = state.full_get_segment_text(i)
            .map_err(|e| format!("Failed to get segment text: {}", e))?;
        result.push_str(&segment);
    }

    Ok(result.trim().to_string())
}
```

### 8.3 Frontend Voice Hook

```typescript
// src/hooks/useVoiceInput.ts
import { createSignal } from "solid-js";
import { invoke } from "@tauri-apps/api/core";

export function useVoiceInput() {
    const [isRecording, setIsRecording] = createSignal(false);
    const [transcript, setTranscript] = createSignal("");
    let mediaRecorder: MediaRecorder | null = null;
    let audioChunks: Blob[] = [];

    const startRecording = async () => {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
        audioChunks = [];

        mediaRecorder.ondataavailable = (e) => audioChunks.push(e.data);
        mediaRecorder.onstop = async () => {
            const blob = new Blob(audioChunks, { type: "audio/webm" });
            const arrayBuffer = await blob.arrayBuffer();

            // Decode to PCM f32 at 16kHz using AudioContext
            const audioCtx = new AudioContext({ sampleRate: 16000 });
            const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
            const samples = Array.from(audioBuffer.getChannelData(0));

            // Send to Rust backend for Whisper inference
            const text = await invoke<string>("transcribe", {
                audioSamples: samples,
            });
            setTranscript(text);
            stream.getTracks().forEach(t => t.stop());
        };

        mediaRecorder.start();
        setIsRecording(true);
    };

    const stopRecording = () => {
        mediaRecorder?.stop();
        setIsRecording(false);
    };

    return { isRecording, transcript, startRecording, stopRecording };
}
```

---

## 9. Permission System

### 9.1 Category Definitions

```rust
// src-tauri/src/permissions.rs

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub enum PermissionCategory {
    FileRead,       // Reading file contents
    FileWrite,      // Creating or modifying files
    FileDelete,     // Deleting files
    TerminalExec,   // Executing shell commands
    NetworkAccess,  // HTTP requests, API calls
    GitOperations,  // Git commits, pushes, branch operations
    ProcessSpawn,   // Spawning child processes
}

impl PermissionCategory {
    /// Classify a tool call into a category
    pub fn from_tool_name(tool_name: &str) -> Self {
        match tool_name {
            "read_file" | "readTextFile" | "search_files" | "list_files" => Self::FileRead,
            "write_file" | "writeTextFile" | "edit_file" => Self::FileWrite,
            "delete_file" | "remove_file" => Self::FileDelete,
            "execute_command" | "run_terminal" | "bash" => Self::TerminalExec,
            "http_request" | "fetch" | "curl" => Self::NetworkAccess,
            "git_commit" | "git_push" | "git_checkout" => Self::GitOperations,
            _ => Self::TerminalExec, // default to most restrictive
        }
    }
}

/// Check if a tool call should be auto-approved
pub async fn should_auto_approve(
    db: &Database,
    agent_harness_id: &str,
    tool_name: &str,
    global_auto_approve: bool,
) -> bool {
    if global_auto_approve {
        return true;
    }

    let category = PermissionCategory::from_tool_name(tool_name);
    // Check per-agent, per-category policy
    db.get_permission_policy(agent_harness_id, &category)
        .await
        .map(|policy| policy.auto_approve)
        .unwrap_or(false)
}
```

### 9.2 Permission Flow

```
Agent sends session/request_permission
        │
        ▼
Rust backend receives permission request
        │
        ├── Check global auto-approve → if true, respond immediately
        │
        ├── Classify tool into PermissionCategory
        │
        ├── Check per-agent per-category policy → if auto-approve, respond immediately
        │
        └── Emit "permission-request" event to frontend
                │
                ├── User is active → show modal with options
                │
                └── User is inactive → send system notification
                        │
                        ▼
                User clicks notification → app foregrounds → show modal
                        │
                        ▼
                User selects option (Allow Once / Allow Always / Reject)
                        │
                        ▼
                Frontend invokes Tauri command → Rust sends response to agent
```

---

## 10. Window Effects (Liquid Glass)

### 10.1 Rust Configuration

```rust
// src-tauri/src/main.rs

use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let window = app.get_webview_window("main").unwrap();

            // macOS: Apply vibrancy effect
            #[cfg(target_os = "macos")]
            {
                use window_vibrancy::{apply_vibrancy, NSVisualEffectMaterial};
                apply_vibrancy(
                    &window,
                    NSVisualEffectMaterial::UnderWindowBackground,
                    None, // state
                    None, // radius
                ).expect("Failed to apply vibrancy");
            }

            // Windows: Apply acrylic/mica effect
            #[cfg(target_os = "windows")]
            {
                use window_vibrancy::apply_mica;
                apply_mica(&window, Some(true)) // dark mode = true
                    .or_else(|_| {
                        // Fallback for older Windows
                        window_vibrancy::apply_blur(&window, Some((18, 18, 18, 200)))
                    })
                    .expect("Failed to apply window effect");
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

### 10.2 Tauri Window Config

```json
{
  "app": {
    "windows": [
      {
        "title": "CloudCode",
        "width": 1200,
        "height": 800,
        "minWidth": 800,
        "minHeight": 600,
        "transparent": true,
        "decorations": false,
        "center": true
      }
    ]
  },
  "bundle": {
    "macOS": {
      "privateApi": true
    }
  }
}
```

---

## 11. Remote Session Architecture (Phase 3)

### 11.1 Design

```
┌──────────────────┐          ┌─────────────────────┐
│  CloudCode App   │          │  Relay Server        │
│  (local machine) │──WSS────>│  (Cloudflare Worker  │
│                  │          │   or self-hosted)     │
│  Agent sessions  │          │                       │
│  running here    │          │  Auth + routing       │
└──────────────────┘          └───────────┬───────────┘
                                          │ WSS
                                          │
                              ┌───────────┴───────────┐
                              │  Remote Client         │
                              │  (browser / mobile)    │
                              │                        │
                              │  View sessions,        │
                              │  send prompts,         │
                              │  approve permissions   │
                              └────────────────────────┘
```

### 11.2 Protocol

```json
// Client -> Relay -> Local App
{
    "type": "command",
    "action": "send_prompt",
    "sessionId": "sess_abc123",
    "payload": {
        "content": "Fix the authentication bug"
    },
    "clientId": "remote-device-xyz",
    "timestamp": 1741500000000
}

// Local App -> Relay -> Client (streaming)
{
    "type": "stream",
    "sessionId": "sess_abc123",
    "payload": {
        "kind": "chunk",
        "content": "I'll fix the auth..."
    },
    "timestamp": 1741500001000
}

// Local App -> Relay -> Client (permission request)
{
    "type": "permission_request",
    "sessionId": "sess_abc123",
    "payload": {
        "requestId": 42,
        "toolName": "write_file",
        "toolInput": { "path": "/src/auth.ts" },
        "options": ["allow_once", "allow_always", "reject"]
    },
    "timestamp": 1741500002000
}
```

### 11.3 Security

- All WebSocket connections over TLS (WSS)
- Authentication via session token (generated on local app, shared via QR code or account login)
- End-to-end encryption of message payloads using NaCl/libsodium
- Token rotation every 24 hours
- Maximum 3 concurrent remote clients per local app instance
- Read-only mode available (view without control)

---

## 12. Build & Distribution

### 12.1 Build Pipeline

```yaml
# .github/workflows/build.yml (conceptual)
platforms:
  macos:
    - target: aarch64-apple-darwin  # Apple Silicon
    - target: x86_64-apple-darwin   # Intel Mac
    - output: .dmg
  windows:
    - target: x86_64-pc-windows-msvc
    - target: aarch64-pc-windows-msvc
    - output: .msi, .exe (NSIS)
  linux:
    - target: x86_64-unknown-linux-gnu
    - output: .AppImage, .deb, .rpm
```

### 12.2 Auto-Update

Tauri's built-in updater plugin with a self-hosted update server or GitHub Releases:

```json
{
  "plugins": {
    "updater": {
      "active": true,
      "endpoints": ["https://releases.cloudcode.dev/{{target}}/{{arch}}/{{current_version}}"],
      "dialog": true,
      "pubkey": "..."
    }
  }
}
```

---

## 13. Performance Budgets

| Metric | Target | Measurement |
|--------|--------|-------------|
| Cold startup | < 500ms | Time from launch to first paint |
| Memory (idle) | < 80MB | No agent running, app at rest |
| Memory (1 session) | < 150MB | One agent running, active chat |
| Memory (3 sessions) | < 300MB | Three agents running simultaneously |
| Chat render (60fps) | < 16ms/frame | Message list scroll + streaming |
| Agent spawn | < 2s | Time from "send" click to first response chunk |
| SQLite query | < 10ms | Loading 100 messages from history |
| STT latency | < 3s | 10-second audio clip transcription |
| Bundle size | < 15MB | Installer download size |

---

## 14. Security Considerations

### 14.1 API Key Storage

- Keys encrypted at rest using AES-256-GCM
- Encryption key derived from OS keychain (macOS Keychain, Windows Credential Manager, Linux Secret Service)
- Keys never logged, never sent to CloudCode servers, never leave the local machine
- Environment variable override for CI/CD or headless environments

### 14.2 Tauri Capabilities

```json
{
  "capabilities": {
    "main-window": {
      "permissions": [
        "shell:allow-spawn",
        "shell:allow-kill",
        "dialog:allow-open",
        "notification:allow-show",
        "fs:allow-read-dir",
        "fs:allow-read-file",
        "sql:allow-select",
        "sql:allow-execute"
      ],
      "scope": {
        "fs": {
          "allow": ["$APPDATA/**", "$HOME/.claude/**", "$HOME/.codex/**"]
        }
      }
    }
  }
}
```

### 14.3 Agent Sandboxing

- Each agent runs as a separate child process
- stdio pipes are the only communication channel
- No shared memory between agents
- Agent processes are killed on app exit (`kill_on_drop`)
- File system access is controlled by the agent itself (CloudCode does not proxy file operations in ACP mode)

---

## 15. References

### Protocols
- [Agent Client Protocol Specification](https://agentclientprotocol.com/)
- [ACP Protocol Schema](https://agentclientprotocol.com/protocol/schema)
- [ACP GitHub Organization](https://github.com/agentclientprotocol)
- [ACP Rust SDK](https://github.com/agentclientprotocol/rust-sdk)
- [Model Context Protocol Specification](https://modelcontextprotocol.io/)

### Frameworks
- [Tauri v2 Documentation](https://v2.tauri.app/)
- [Tauri IPC Architecture](https://v2.tauri.app/concept/inter-process-communication/)
- [Tauri Security Capabilities](https://v2.tauri.app/security/capabilities/)
- [Tauri Shell Plugin](https://v2.tauri.app/plugin/shell/)
- [Tauri SQL Plugin](https://v2.tauri.app/plugin/sql/)
- [Window Vibrancy Crate](https://github.com/tauri-apps/window-vibrancy)

### Frontend
- [SolidJS Documentation](https://www.solidjs.com/)
- [SolidJS Stores](https://docs.solidjs.com/concepts/stores)
- [Kobalte UI Library](https://kobalte.dev)
- [shadcn-solid](https://github.com/hngngn/shadcn-solid)
- [@solidjs/router](https://docs.solidjs.com/solid-router)

### STT
- [whisper-rs Crate](https://crates.io/crates/whisper-rs)
- [Whisper.cpp](https://github.com/ggml-org/whisper.cpp)

### Agent Harnesses
- [Claude Code Documentation](https://code.claude.com/docs/en/overview)
- [Codex CLI Documentation](https://developers.openai.com/codex/cli/)
- [GitHub Copilot CLI](https://docs.github.com/copilot/concepts/agents/about-copilot-cli)
- [OpenCode](https://github.com/opencode-ai/opencode)
- [Goose ACP Integration](https://block.github.io/goose/blog/2025/10/24/intro-to-agent-client-protocol-acp/)

### Reference Implementations
- [Codexia](https://github.com/milisp/codexia)
- [CUI](https://github.com/wbopan/cui)
- [Zed ACP Integration](https://zed.dev/acp)
- [JetBrains ACP Registry](https://blog.jetbrains.com/ai/2026/01/acp-agent-registry/)
