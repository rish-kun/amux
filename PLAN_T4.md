# Phase 4: ACP Integration — Implementation Plan

## Context

CloudCode currently has a fully functional UI with mock agent responses. Phase 4 replaces the mock layer with real AI agent communication via the **Agent Client Protocol (ACP)** — an open standard (JSON-RPC 2.0 over stdio) that lets any editor talk to any AI coding agent. This is the core functionality that turns CloudCode from a UI demo into a working product.

**Goal**: Spawn real agent processes (Claude Code, Codex CLI, etc.), communicate via ACP, stream responses in real-time, and display tool calls, plans, and agent messages in the existing UI.

**SDK**: `@agentclientprotocol/sdk` (TypeScript, v0.16.0) — provides `ClientSideConnection` class
**Transport**: stdio (agent spawned as subprocess via `tauri-plugin-shell`)
**Protocol**: JSON-RPC 2.0 with methods: `initialize`, `session/new`, `session/prompt`, `session/update`, `session/cancel`

---

## Architecture Decision: TypeScript vs Rust

**Decision: TypeScript-first ACP client** (in the Vite/React frontend)

Rationale:
- The `@agentclientprotocol/sdk` TypeScript SDK is mature, well-documented, and production-tested (used by Zed, Kiro)
- Agent processes are spawned via `tauri-plugin-shell` which has a JS API (`Command.sidecar()` / `Command.create()`)
- All state management is already in Zustand stores (frontend)
- The Rust ACP stubs (`src-tauri/src/acp/`) can remain stubs — no need to reimplement the protocol in Rust
- Streaming updates map directly to existing `messageStore` methods (`appendChunk`, `addActionLog`, `startStreaming`)

The Rust backend only needs one new command: `detect_agents` (scan PATH for known binaries).

---

## Step 0: Dependencies

### Install
```bash
bun add @agentclientprotocol/sdk
```

### Verify
- `@agentclientprotocol/sdk` exports `ClientSideConnection`
- `@tauri-apps/plugin-shell` already installed (used for spawning agent subprocesses)

---

## Step 1: Agent Detection (Rust)

**Goal**: Scan the system for installed agent binaries and populate the `agent_configs` DB table.

### Files to modify
- `src-tauri/src/agents/detector.rs` — implement detection logic
- `src-tauri/src/agents/registry.rs` — CRUD for agent_configs table
- `src-tauri/src/lib.rs` — register new Tauri commands

### Agent detection logic
```rust
// detector.rs
#[tauri::command]
pub async fn detect_agents() -> Result<Vec<DetectedAgent>, String> {
    // For each known agent, check if binary exists in PATH
    let agents = vec![
        ("claude-code", "claude", &["--version"]),
        ("codex-cli", "codex", &["--version"]),
        ("aider", "aider", &["--version"]),
        ("goose", "goose", &["--version"]),
        ("opencode", "opencode", &["--version"]),
    ];
    // Run `which <binary>` or check PATH
    // Return list of DetectedAgent { harness_name, display_name, binary_path, version, is_available }
}
```

### Registry
```rust
// registry.rs — helper functions to upsert agent_configs in SQLite
// Called after detection to persist results
```

### Register in lib.rs
```rust
.invoke_handler(tauri::generate_handler![
    commands::greet::greet,
    agents::detector::detect_agents,
])
```

---

## Step 2: ACP Client Service (TypeScript)

**Goal**: Create a singleton service that manages agent process lifecycle and ACP communication.

### New file: `src/lib/acp/acpClient.ts`

Core responsibilities:
1. **Spawn** agent subprocess via `@tauri-apps/plugin-shell` `Command`
2. **Initialize** ACP connection (`initialize` → `session/new`)
3. **Send prompts** (`session/prompt`)
4. **Handle updates** (`session/update` notifications → route to messageStore)
5. **Cancel** (`session/cancel`)
6. **Cleanup** (kill process on session end)

### Key implementation

```typescript
import { Command } from "@tauri-apps/plugin-shell";
// Note: We may need to bridge Command stdin/stdout to the SDK's expected
// ReadableStream/WritableStream interface

interface AcpSession {
  sessionId: string;        // ACP session ID (from agent)
  localSessionId: string;   // Our DB session ID
  process: any;             // Tauri shell child process
  // connection: ClientSideConnection; // or manual JSON-RPC
}

class AcpClientService {
  private activeSessions: Map<string, AcpSession> = new Map();

  async startAgent(
    harness: string,
    binaryPath: string,
    projectPath: string,
    localSessionId: string
  ): Promise<AcpSession>;

  async sendPrompt(
    localSessionId: string,
    content: string
  ): Promise<void>;

  async cancelPrompt(localSessionId: string): Promise<void>;

  async stopAgent(localSessionId: string): Promise<void>;
}

export const acpClient = new AcpClientService();
```

### JSON-RPC over stdio approach

Two options for bridging Tauri shell → ACP SDK:

**Option A (Recommended): Manual JSON-RPC**
- Use `Command.create(binaryPath, args)` to spawn
- Listen on `stdout` for JSON-RPC messages (newline-delimited JSON)
- Write to `stdin` for requests
- Parse `session/update` notifications manually
- Simpler, no SDK dependency issues, full control

**Option B: SDK `ClientSideConnection`**
- Requires adapting Tauri's `Child` stdin/stdout to Node-style streams
- More complex but handles protocol edge cases automatically

**Recommendation**: Start with Option A (manual JSON-RPC). The protocol is simple enough — 5 methods total. The SDK can be integrated later if needed.

### JSON-RPC message format
```typescript
interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: number;
  method: string;
  params: Record<string, unknown>;
}

interface JsonRpcNotification {
  jsonrpc: "2.0";
  method: string;
  params: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: number;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}
```

---

## Step 3: ACP Types (TypeScript)

### New file: `src/lib/acp/types.ts`

Define TypeScript types mirroring the ACP protocol:

```typescript
// Initialize
interface InitializeParams {
  protocolVersion: number;
  clientCapabilities: {
    fs: { readTextFile: boolean; writeTextFile: boolean };
    terminal: boolean;
  };
  clientInfo: { name: string; title: string; version: string };
}

interface InitializeResult {
  protocolVersion: number;
  agentCapabilities: {
    loadSession?: boolean;
    promptCapabilities?: {
      image?: boolean;
      audio?: boolean;
      embeddedContext?: boolean;
    };
  };
  agentInfo: { name: string; title: string; version: string };
}

// Session
interface SessionNewParams {
  cwd: string;
  mcpServers?: McpServerConfig[];
}

interface SessionNewResult {
  sessionId: string;
}

// Prompt
interface SessionPromptParams {
  sessionId: string;
  prompt: ContentBlock[];
}

type ContentBlock =
  | { type: "text"; text: string }
  | { type: "resource"; resource: { uri: string; mimeType: string; text: string } };

interface SessionPromptResult {
  stopReason: "end_turn" | "cancelled" | "error";
}

// Session Updates (notifications from agent)
type SessionUpdate =
  | { sessionUpdate: "agent_message_chunk"; content: { type: "text"; text: string } }
  | { sessionUpdate: "thought_message_chunk"; content: { type: "text"; text: string } }
  | { sessionUpdate: "plan"; entries: PlanEntry[] }
  | { sessionUpdate: "tool_call"; toolCallId: string; title: string; kind: ToolKind; status: ToolCallStatus; locations?: { path: string }[] }
  | { sessionUpdate: "tool_call_update"; toolCallId: string; status: ToolCallStatus; content?: ToolCallContent[] }
  | { sessionUpdate: "available_commands"; commands: unknown[] }
  | { sessionUpdate: "mode_change"; mode: string };

type ToolKind = "read" | "edit" | "delete" | "move" | "search" | "execute" | "think" | "fetch" | "other";
type ToolCallStatus = "pending" | "in_progress" | "completed" | "error";

interface PlanEntry {
  content: string;
  priority?: "high" | "medium" | "low";
  status: "pending" | "in_progress" | "completed";
}
```

---

## Step 4: Agent-to-Client Request Handlers

### In `src/lib/acp/acpClient.ts`

The agent can call back into the client for filesystem and terminal access:

```typescript
// Handle agent → client requests
async function handleAgentRequest(method: string, params: any): Promise<any> {
  switch (method) {
    case "fs/read_text_file":
      // Use Tauri fs API to read file at params.path
      return { content: await readTextFile(params.path) };

    case "fs/write_text_file":
      // Use Tauri fs API to write file
      await writeTextFile(params.path, params.content);
      return {};

    case "session/request_permission":
      // Show permission dialog to user
      // Return { granted: true/false }
      return await showPermissionDialog(params);

    case "terminal/create":
    case "terminal/output":
    case "terminal/wait_for_exit":
    case "terminal/kill":
      // Terminal operations — defer to Phase 5 or implement basic versions
      return {};
  }
}
```

---

## Step 5: Session Update → UI Mapping

### Modify: `src/stores/messageStore.ts`

Map ACP `session/update` notifications to existing store methods:

| ACP Update | Store Method | UI Component |
|---|---|---|
| `agent_message_chunk` | `appendChunk()` / `startAgentMessage()` | `MessageBubble.tsx` (streaming text) |
| `thought_message_chunk` | New: `appendThought()` | New thought bubble or collapsible |
| `plan` | `addChecklist()` / `updateChecklistItem()` | `TaskChecklist.tsx` |
| `tool_call` (pending) | `addActionLog({ status: "running" })` | `AgentActionLog.tsx` |
| `tool_call_update` (completed) | `updateActionLog({ status: "completed" })` | `AgentActionLog.tsx` |
| `tool_call_update` (error) | `updateActionLog({ status: "error" })` | `AgentActionLog.tsx` |
| `mode_change` | `setAgentState()` | `TypingIndicator.tsx` |

### Key mapping logic (in acpClient)
```typescript
function handleSessionUpdate(update: SessionUpdate, localSessionId: string) {
  const store = useMessageStore.getState();

  switch (update.sessionUpdate) {
    case "agent_message_chunk":
      if (!currentMessageId) {
        const msg = store.startAgentMessage(localSessionId, harness, model);
        currentMessageId = msg.id;
      }
      store.appendChunk(currentMessageId, update.content.text);
      break;

    case "tool_call":
      store.addActionLog(localSessionId, {
        actionType: mapToolKind(update.kind),
        command: update.title,
        status: "running",
        timestamp: new Date().toISOString(),
      }, harness);
      toolCallMap.set(update.toolCallId, /* message id */);
      break;

    case "tool_call_update":
      const msgId = toolCallMap.get(update.toolCallId);
      if (msgId) {
        store.updateActionLog(msgId, {
          status: update.status === "completed" ? "completed" : "error",
          output: update.content?.[0]?.content?.text,
        });
      }
      break;

    case "plan":
      store.addChecklist(localSessionId, {
        title: "Agent Plan",
        items: update.entries.map((e, i) => ({
          id: String(i),
          text: e.content,
          completed: e.status === "completed",
        })),
      }, harness);
      break;
  }
}
```

---

## Step 6: Replace Mock Response in ChatPage

### Modify: `src/pages/ChatPage.tsx`

Replace `simulateAgentResponse()` with real ACP call:

```typescript
const handleSend = async (content: string) => {
  if (!activeProject) return;

  let session = activeSession;
  if (!session) {
    session = await createSession(activeProject.id, selectedHarness);
  }
  if (!session) return;

  await addUserMessage(session.id, content, selectedHarness);

  // Real ACP call instead of mock
  startStreaming(session.id);
  setAgentTyping(true, session.id);

  try {
    await acpClient.sendPrompt(session.id, content);
  } catch (err) {
    // Handle error — add system message
    await addSystemMessage(session.id, `Error: ${err}`);
  } finally {
    setAgentTyping(false, session.id);
    stopStreaming();
  }
};
```

### Agent lifecycle
- On first message in a session: `acpClient.startAgent()` → spawns process, runs `initialize` + `session/new`
- On subsequent messages: `acpClient.sendPrompt()` → sends `session/prompt`
- On session switch: Keep process alive (agent supports multiple turns)
- On session delete / app close: `acpClient.stopAgent()` → kill process

---

## Step 7: Dynamic Agent Config

### Modify: `src/stores/agentConfigStore.ts`

Replace hardcoded HARNESSES arrays with dynamic detection:

```typescript
interface AgentConfigState {
  // existing...
  availableHarnesses: AgentHarness[];  // NEW: from detect_agents
  loadAvailableAgents(): Promise<void>;
}
```

### Modify: `src/components/chat/ChatInput.tsx`

Replace hardcoded `HARNESSES` array:
```typescript
// Before: const HARNESSES = [{ value: "claude-code", ... }, ...]
// After:  const harnesses = useAgentConfigStore(s => s.availableHarnesses)
```

### Modify: `src/App.tsx`

Call `loadAvailableAgents()` on app startup (alongside `loadProjects`).

---

## Step 8: Error Handling & Edge Cases

### Process crash recovery
- Listen for process exit events from Tauri shell
- Show "Agent disconnected" system message
- Allow restart via UI

### Cancellation
- "Stop" button in ChatInput (when agent is typing)
- Sends `session/cancel` via ACP
- Cleans up streaming state

### Permission requests
- Agent sends `session/request_permission` for dangerous operations
- Show modal/toast with details, allow/deny buttons
- Return response to agent

### Timeout
- If no `session/update` for 30s, show "Agent may be unresponsive" warning
- Option to cancel

---

## File Change Summary

| File | Action | Description |
|------|--------|-------------|
| `package.json` | Modify | Add `@agentclientprotocol/sdk` |
| `src/lib/acp/types.ts` | **Create** | ACP protocol TypeScript types |
| `src/lib/acp/acpClient.ts` | **Create** | Singleton ACP client service (spawn, init, prompt, cancel) |
| `src/lib/acp/jsonRpc.ts` | **Create** | JSON-RPC message parser/serializer for stdio |
| `src/lib/acp/updateHandler.ts` | **Create** | Maps `session/update` → messageStore calls |
| `src/pages/ChatPage.tsx` | Modify | Replace `simulateAgentResponse` with `acpClient.sendPrompt` |
| `src/stores/agentConfigStore.ts` | Modify | Add `availableHarnesses`, `loadAvailableAgents()` |
| `src/stores/messageStore.ts` | Modify | Minor: ensure `appendChunk` handles streaming correctly |
| `src/components/chat/ChatInput.tsx` | Modify | Use dynamic harnesses from store, add Stop button |
| `src/App.tsx` | Modify | Call `loadAvailableAgents()` on startup |
| `src-tauri/src/agents/detector.rs` | Modify | Implement `detect_agents` command |
| `src-tauri/src/agents/registry.rs` | Modify | Implement agent_configs DB helpers |
| `src-tauri/src/lib.rs` | Modify | Register `detect_agents` command |
| `src-tauri/Cargo.toml` | Modify | Add `which` crate (for binary detection) |

---

## Implementation Order

```
Step 0: Install deps (bun add, cargo add)
  ↓
Step 1: Agent detection (Rust) — detect_agents command
  ↓
Step 2: ACP client service — spawn + JSON-RPC over stdio
  ↓
Step 3: ACP types — TypeScript protocol types
  ↓
Step 4: Agent request handlers — fs/read, fs/write, permissions
  ↓
Step 5: Update handler — session/update → messageStore mapping
  ↓
Step 6: ChatPage integration — replace mock with real ACP
  ↓
Step 7: Dynamic agent config — store + UI
  ↓
Step 8: Error handling — crash recovery, cancel, timeouts
```

---

## Verification

1. **Build check**: `bun run build` — zero TS errors, `cargo build` — zero Rust errors
2. **Agent detection**: Open app → Settings → verify detected agents list matches `which claude`, `which codex`, etc.
3. **End-to-end flow** (requires Claude Code installed + ANTHROPIC_API_KEY):
   - Select a project
   - Create new thread
   - Type "What files are in this project?"
   - Verify: tool calls appear (file listing), agent message streams in
   - Verify: can cancel mid-response with Stop button
4. **Error case**: Set invalid binary path → verify graceful error message
5. **Process cleanup**: Close session → verify agent process is killed (check `ps aux`)
6. **Multi-session**: Open two threads, send messages in both → verify independent streaming

---

## Deferred (Phase 5+)

- Terminal integration (`terminal/create`, `terminal/output`, etc.)
- MCP server passthrough to agents
- Permission policy engine (auto-approve rules)
- Session load/resume (`session/load`)
- API key management (encrypted storage, env injection)
