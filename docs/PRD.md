# CloudCode — Product Requirements Document

**Version:** 1.0
**Date:** March 9, 2026
**Author:** Rish
**Status:** Draft

---

## 1. Executive Summary

CloudCode is a cross-platform desktop application that provides a unified graphical interface for managing, interacting with, and orchestrating multiple CLI-based AI coding agents. It replaces the fragmented workflow of switching between terminal instances of Claude Code, Codex CLI, GitHub Copilot CLI, OpenCode, Aider, Goose, and others — giving both technical and non-technical users a single pane of glass for AI-assisted development.

The app communicates with agent harnesses via the **Agent Client Protocol (ACP)**, the open standard adopted by Zed, JetBrains, and 19+ coding agents. It manages global MCP (Model Context Protocol) server configurations, API keys, model selection, and permission policies across all configured agents. A future orchestration layer will enable multi-agent task delegation using a lightweight orchestrator brain.

---

## 2. Problem Statement

### 2.1 The Current Landscape

Developers today use multiple AI coding agents — Claude Code for deep reasoning, Codex CLI for parallel task execution, Copilot CLI for GitHub-integrated workflows, Aider for git-heavy refactoring, and local models via OpenCode for privacy-sensitive work. Each tool has its own terminal interface, configuration files, API key storage, MCP setup, and session management.

### 2.2 Pain Points (Validated by Community Research)

**Fragmented Tooling:** Users manage 3-5 different agent CLIs with separate configs, separate terminal sessions, and no shared context. Switching between agents mid-task means losing conversation history and restarting from scratch.

**Terminal-Only Barrier:** Claude Code, Codex CLI, and Aider are terminal-first. Non-technical users, designers, PMs, and junior developers are excluded. Even experienced developers prefer visual session management, file browsing, and diff previews over raw terminal output.

**API Key & Credential Sprawl:** Each tool stores API keys differently — environment variables, .env files, TOML configs, JSON configs. There is no unified credential store, no audit trail, and significant security risk from scattered secrets.

**MCP Configuration Chaos:** MCP servers must be manually configured per-agent. Claude Code reads `claude_desktop_config.json`, Codex reads `config.toml`, Cursor has its own settings. Syncing a new MCP server across all agents is a manual, error-prone process. The community tool `mcp-linker` exists but adds yet another tool to manage.

**Cost Opacity:** No unified view of token usage, API costs, or rate limits across providers. CodexBar partially addresses this for macOS but only monitors — it doesn't control.

**No Remote Access:** CLI sessions are tied to local terminals. CUI (Claude Code Web UI) addresses this for one agent but there's no universal remote access solution.

### 2.3 Market Signal

OpenAI launched the Codex desktop app (macOS + Windows as of March 2026). Cursor charges $20-200/month for IDE-integrated agents. Zed and JetBrains have adopted ACP as the standard protocol. The market is moving toward native desktop experiences with agent integration — but every solution is either single-vendor (Cursor, Codex app) or single-agent (CUI, Codexia). Nobody has built a truly universal, protocol-based agent UI.

---

## 3. Competitive Analysis

### 3.1 Direct Competitors

| Product | Type | Agents Supported | Tech Stack | Limitations |
|---------|------|-----------------|------------|-------------|
| **Codexia** | Desktop app | Codex CLI, Claude Code | Tauri v2, React | Only 2 agents, AGPL license |
| **CUI** | Web UI | Claude Code only | Node.js, Web | Single agent, web-only |
| **Cursor** | IDE | Proprietary agents | Electron, TypeScript | Vendor-locked, $20-200/mo |
| **Windsurf** | IDE | Codeium agents | Electron | Vendor-locked, credit-based |
| **Zed** | Editor | ACP-compatible agents | Rust, native | Code editor, not standalone UI |
| **Cline** | VS Code ext. | Multi-provider | TypeScript | VS Code-only |
| **Continue** | VS Code ext. | Multi-provider, local | TypeScript | VS Code-only |
| **Codex App** | Desktop app | OpenAI models only | Electron (likely) | Vendor-locked to OpenAI |
| **Warp** | Terminal | Built-in AI | Rust | Terminal-only, 100 free req/mo |
| **CodexBar** | Menu bar | N/A (monitoring) | Swift | macOS-only, read-only metrics |
| **Aider** | CLI | Multi-provider | Python | Terminal-only, no GUI |

### 3.2 Agent Orchestration Platforms

| Product | Focus | Approach | Limitation for CloudCode's Use Case |
|---------|-------|----------|--------------------------------------|
| **CrewAI Studio** | Enterprise automation | No-code, visual workflows | Not developer-agent focused |
| **AutoGen Studio** | Research | Multi-agent chat | Web-based, research-stage |
| **LangGraph Studio** | Agent debugging | Graph visualization | macOS-only, code-first |

### 3.3 CloudCode's Differentiators

**Protocol-native:** Built on ACP — supports any agent that implements the protocol, current and future.

**Agent-agnostic:** Not locked to any vendor. Use Claude Code for reasoning, Codex for parallel execution, OpenCode for local models — all from one interface, switchable mid-conversation.

**Global configuration:** One place for API keys, MCP servers, skills, and permissions — automatically propagated to all configured agents.

**Desktop-native with remote capability:** Tauri-based native app with a future WebSocket bridge for remote session control from any device.

---

## 4. Target Users

### 4.1 Primary Users

**Full-stack developers** who use multiple AI coding agents and want a unified interface. They currently juggle 2-4 CLI tools, each with separate terminal sessions. They want to switch agents mid-task without context loss, manage costs across providers, and have a visual session manager.

**Technical leads and architects** who need to evaluate different agents for different tasks. They want to run the same prompt through Claude Code and Codex CLI side-by-side, compare outputs, and pick the best approach.

### 4.2 Secondary Users

**Non-technical team members** (PMs, designers, junior developers) who want to leverage AI coding agents but are intimidated by terminal interfaces. They need a chat-like UI with visual file browsing and one-click project selection.

**DevOps engineers** who manage coding agent deployments for teams. They need centralized API key management, usage monitoring, and permission policies.

### 4.3 Future Users

**Remote team members** who need to monitor and control agent sessions running on a central development machine from their own devices.

---

## 5. Product Requirements

### 5.1 Core Pages & Features

#### Page 1: Home / Agent Manager

**First Launch Experience:**
- Full-screen splash showing CloudCode logo (placeholder for now)
- Single prominent "Select Project" button
- Clicking opens the system's native file explorer for directory selection
- No sidebar, no chat — just the logo and the button

**Returning User Experience:**
- Most recently selected project opens by default
- Left sidebar shows project list (all previously selected directories)
- Main area is the chat interface

**Chat Interface:**
- Standard AI chat UI (similar to ChatGPT, Perplexity)
- Message bubbles for user and agent
- Markdown rendering with syntax highlighting for code blocks
- Streaming response display (character-by-character or chunk-by-chunk)
- Copy button on code blocks
- Diff view for file modifications

**Agent Configuration (within chat area, above input bar):**
- Dropdown 1: Agent Harness selection (Claude Code, Codex CLI, Copilot CLI, OpenCode, Goose, Aider, custom)
- Dropdown 2: Model selection (populated dynamically based on selected harness)
- Dropdown 3: Reasoning mode (if the model supports it — e.g., extended thinking for Claude)
- Dropdown 4: Mode selection (Plan mode, Build mode, or other modes the harness provides)

**Input Bar:**
- Multi-line text input with auto-resize
- Send button (right side)
- Voice button (adjacent to send) — press-and-hold to record, release to transcribe and populate input
- Voice transcription happens on-device (no cloud STT)

**Mid-Chat Agent Switching:**
- User can change the agent harness dropdown at any point in the conversation
- The new agent picks up from the current point
- Context transfer between agents is handled via placeholder methods (v1) with full implementation planned for v2
- Visual indicator in chat showing which agent handled which messages

#### Page 2: Settings

**API Key Management:**
- Secure input fields for each provider (Anthropic, OpenAI, Google, AWS Bedrock, Azure, Groq, Cerebras, OpenRouter, custom)
- Keys stored encrypted in the app's local database
- Validation button to test each key
- Environment variable override support

**Default Preferences:**
- Default agent harness
- Default model per harness
- Default reasoning mode
- Theme selection (light, dark, system)

**Agent Harness Configuration:**
- List of all configured harnesses
- Path to each CLI binary
- Custom launch flags
- ACP vs subprocess mode toggle

**Notification Preferences:**
- Enable/disable notifications for: agent completion, permission requests, errors
- Notification delivery method: system notification, sound, both

#### Page 3: Models

**Usage Dashboard:**
- Token usage per model (input tokens, output tokens, total)
- API call count per model per day/week/month
- Estimated cost per model (based on provider pricing)
- Rate limit status per provider
- Usage graphs (line chart over time)

**Model Management:**
- List all available models per harness
- Add custom models (for OpenCode/local models — specify endpoint, model name)
- Remove models from the list
- Set per-model cost overrides for accurate tracking

**Implementation Note:** The usage tracking UI and data model can be adapted from CodexBar's approach for monitoring AI service credits.

#### Page 4: MCPs (Model Context Protocol Servers)

**Global MCP Configuration:**
- Add MCP server: name, command, arguments, environment variables
- Each MCP server is configured once, globally
- The app is responsible for making each MCP server available to whichever agent the user is using

**Per-Agent MCP Toggles:**
- When clicking on an MCP server entry, a detail panel opens
- Shows a list of all configured agent harnesses
- Toggle switch per harness to enable/disable that MCP for that specific agent
- When enabled, CloudCode writes the MCP config to the appropriate location for that agent on session start

**MCP Status:**
- Connection status indicator per MCP server (connected, disconnected, error)
- Last used timestamp
- Tool count (how many tools the MCP server exposes)

#### Page 5: Skills

**Global Skills Management:**
- Add skills globally (instruction files, prompt templates, resource bundles)
- Skills are made available to all underlying agent harnesses

**Per-Agent Skill Toggles:**
- Same pattern as MCPs: click on a skill, see toggles for each configured harness
- Enable/disable per-harness

**Skill Configuration:**
- Name, description, content/instructions
- Associated files or resources
- Version tracking

#### Page 6: Project View

**Layout:**
- Left panel: project directory tree (collapsible, searchable)
- Right panel: chat interface (same as Home page chat)

**File Explorer:**
- Navigate project directory structure
- Click to view file contents (read-only preview)
- File type icons
- .gitignore-aware (hide ignored files by default, toggle to show)

**Chat Integration:**
- Chat is scoped to the current project
- Agent has access to the project directory via ACP
- Interaction history is persisted per-project

### 5.2 Permission Management

**Permission Mode:**
- Global toggle: "Auto-approve all permissions" — when enabled, all tool calls from agents are approved automatically without user interaction
- Category-based permissions: group tool calls into categories (file_read, file_write, terminal_execute, network_access, etc.)
- Per-category toggle: auto-approve or require manual approval
- Per-agent overrides: different permission policies for different harnesses

**Permission Request UI:**
- When an agent requests permission (via ACP `session/request_permission`), show a modal/toast with:
  - Tool name
  - Tool arguments (file path, command, etc.)
  - Allow Once / Allow Always / Reject buttons
- If the user is not active in the app, send a system notification

### 5.3 Notifications

**Trigger Events:**
- Agent requests a permission (tool approval needed)
- Agent completes its response/task
- Agent encounters an error
- Long-running operation starts/completes

**Delivery:**
- Native system notifications (macOS Notification Center, Windows Action Center, Linux libnotify)
- In-app notification badge/counter
- Optional sound alert

### 5.4 Session Management

**Local Sessions:**
- Each project + agent combination has its own session history
- Sessions are persisted to SQLite
- Sessions can be resumed (load prior conversation into agent via ACP `session/load`)
- Sessions can be archived or deleted

**Future: Remote Sessions (Phase 3):**
- WebSocket-based bridge for remote session monitoring/control
- Authenticated access from browser or mobile client
- End-to-end encrypted communication
- The architecture must accommodate this from day one — data models, session state, and IPC should be designed with remote access in mind

---

## 6. Design Principles

### 6.1 Visual Design

**Liquid Glass Aesthetic:**
- Transparent/translucent window with blur effect (macOS vibrancy, Windows acrylic)
- Frosted glass panels for sidebar and modals
- Subtle shadows and layering for depth
- Rounded corners on all containers
- Smooth animations for transitions (300ms ease)

**Dark Mode First:**
- Primary design target is dark mode
- Light mode as secondary option
- System preference detection with manual override

**Typography:**
- System font stack (SF Pro on macOS, Segoe UI on Windows, system sans-serif on Linux)
- Monospace for code blocks (JetBrains Mono, Fira Code, or system mono)

### 6.2 Interaction Design

- Chat messages appear instantly (optimistic UI)
- Streaming responses show a typing indicator, then text as it arrives
- Agent switching is a dropdown change — no page reload, no modal
- All destructive actions (delete session, remove API key) require confirmation
- Keyboard shortcuts for power users (Cmd/Ctrl+K for command palette)

---

## 7. Technical Constraints

### 7.1 Stack

- **Desktop framework:** Tauri v2 (Rust backend + WebView frontend)
- **Frontend:** SolidJS + Tailwind CSS + Kobalte/shadcn-solid
- **Protocol:** Agent Client Protocol (ACP) over stdio (JSON-RPC 2.0)
- **Database:** SQLite (via rusqlite or tauri-plugin-sql)
- **Config format:** TOML for app settings, JSON for MCP configs (agent-compatible)
- **STT:** whisper-rs (Whisper.cpp Rust bindings) with platform-native fallback
- **Notifications:** tauri-plugin-notification

### 7.2 Platform Support

- macOS (Intel + Apple Silicon)
- Windows 10/11 (x64 + ARM64)
- Linux (x86_64, AppImage + .deb + .rpm)

### 7.3 Performance Targets

- App startup: under 500ms
- Memory usage (idle): under 80MB
- Memory usage (1 active agent session): under 150MB
- Chat message rendering: under 16ms per frame (60fps)
- Agent spawn time: under 2 seconds

---

## 8. Data Model (High-Level)

### 8.1 Core Entities

**Project:** id, path, name, last_opened_at, created_at

**AgentHarness:** id, name, binary_path, acp_supported, launch_flags, default_model

**Session:** id, project_id, agent_harness_id, created_at, updated_at, status (active/archived)

**Message:** id, session_id, role (user/agent/system), content, agent_harness_id, model_used, timestamp, token_count_input, token_count_output

**ApiKey:** id, provider, encrypted_key, created_at, last_validated_at, status

**McpServer:** id, name, command, arguments, env_vars, status, created_at

**McpServerAgentToggle:** mcp_server_id, agent_harness_id, enabled

**Skill:** id, name, description, content, created_at

**SkillAgentToggle:** skill_id, agent_harness_id, enabled

**PermissionPolicy:** id, agent_harness_id, category, auto_approve (bool)

**UsageStat:** id, agent_harness_id, model, date, input_tokens, output_tokens, api_calls, estimated_cost

---

## 9. Phased Roadmap

### Phase 1 — MVP (Weeks 1-8)

**Goal:** A working desktop app that can spawn, communicate with, and display responses from at least 2 ACP-compatible agents.

- Tauri v2 app shell with SolidJS frontend
- Home page with project selection and chat interface
- ACP client implementation in Rust (initialize, session/new, session/prompt, session/update)
- Claude Code + Codex CLI integration via ACP
- Basic settings page (API key entry, agent harness config)
- SQLite persistence for sessions and messages
- Permission request UI (modal with approve/reject)
- Basic file explorer in project view
- System notifications for agent completion

### Phase 2 — Full Feature Set (Weeks 9-16)

**Goal:** Complete all 6 pages, add remaining agents, and polish the UI.

- Models page with usage tracking dashboard
- MCP global configuration with per-agent toggles
- Skills page with per-agent toggles
- GitHub Copilot CLI + OpenCode + Goose + Aider support
- On-device voice transcription (Whisper.cpp)
- Mid-chat agent switching with visual indicators
- Permission categories with per-category auto-approve
- Glass/vibrancy UI effects (macOS + Windows)
- Keyboard shortcuts and command palette
- Dark/light mode toggle

### Phase 3 — Advanced Features (Weeks 17-24)

**Goal:** Remote access, orchestration foundation, and team features.

- WebSocket bridge for remote session control
- Orchestrator mode (lightweight orchestrator brain that delegates to sub-agents)
- Context transfer between agents (beyond placeholder methods)
- Cost tracking with budget alerts
- Multi-device session viewing
- Plugin system for custom agent harnesses
- Auto-update mechanism

---

## 10. Success Metrics

**Adoption:** 1,000+ active users within 3 months of public release.

**Retention:** 60%+ weekly active users among those who complete onboarding.

**Agent Coverage:** Support 5+ ACP-compatible agents at launch.

**Performance:** All performance targets met (startup < 500ms, memory < 80MB idle).

**Community:** 500+ GitHub stars, active contributor community, 3+ community-contributed agent harness plugins within 6 months.

---

## 11. Open Questions

1. **Context transfer between agents:** When a user switches from Claude Code to Codex CLI mid-conversation, how much context should be transferred? Full conversation history? Summary? Just the last N messages?

2. **Orchestrator brain selection:** Should the orchestrator use a specific model (e.g., Claude for planning) or let the user choose? Should it be a separate process or integrated into the Rust backend?

3. **Pricing model:** Open-source core with premium features? Fully open-source with optional hosted services? Freemium desktop app?

4. **Agent harness discovery:** Should the app auto-detect installed CLI agents, or require manual configuration?

5. **Offline mode:** Should the app function (with local models via OpenCode/Ollama) when there's no internet connection?

---

## 12. References

- [Agent Client Protocol Specification](https://agentclientprotocol.com/)
- [Agent Client Protocol GitHub](https://github.com/agentclientprotocol)
- [Model Context Protocol Specification](https://modelcontextprotocol.io/)
- [Tauri v2 Documentation](https://v2.tauri.app/)
- [SolidJS Documentation](https://www.solidjs.com/)
- [Codexia (Reference Implementation)](https://github.com/milisp/codexia)
- [CUI (Claude Code Web UI)](https://github.com/wbopan/cui)
- [CodexBar (Usage Monitoring)](https://github.com/steipete/CodexBar)
- [Zed ACP Integration](https://zed.dev/acp)
- [JetBrains ACP Registry](https://blog.jetbrains.com/ai/2026/01/acp-agent-registry/)
