// ---------------------------------------------------------------------------
// Command Error
// ---------------------------------------------------------------------------

export interface CommandError {
  message: string;
  code: string;
}

// ---------------------------------------------------------------------------
// App Settings
// ---------------------------------------------------------------------------

export interface AppSetting {
  key: string;
  value: string;
  updated_at: string | null;
}

export interface NotificationSettings {
  enabled: boolean;
  prompt_complete: boolean;
  permission_request: boolean;
  error: boolean;
  agent_switch: boolean;
}

// ---------------------------------------------------------------------------
// Agents
// ---------------------------------------------------------------------------

export interface Agent {
  id: string;
  display_name: string;
  cli_path: string;
  acp_command: string | null;
  config_path: string | null;
  config_format: string | null;
  is_available: boolean;
  version: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface CreateAgent {
  id: string;
  display_name: string;
  cli_path: string;
  acp_command: string | null;
  config_path: string | null;
  config_format: string | null;
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

export interface Project {
  id: string;
  name: string;
  path: string;
  default_agent_id: string | null;
  last_opened_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface CreateProject {
  name: string;
  path: string;
  default_agent_id: string | null;
}

// ---------------------------------------------------------------------------
// Chat Sessions
// ---------------------------------------------------------------------------

export interface ChatSession {
  id: string;
  project_id: string;
  agent_id: string;
  title: string | null;
  acp_session_id: string | null;
  is_active: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface CreateChatSession {
  project_id: string;
  agent_id: string;
  title: string | null;
}

// ---------------------------------------------------------------------------
// Chat Messages
// ---------------------------------------------------------------------------

export interface ChatMessage {
  id: string;
  session_id: string;
  role: string;
  content: string;
  content_type: string | null;
  tool_call_id: string | null;
  tool_name: string | null;
  tool_kind: string | null;
  stop_reason: string | null;
  token_usage: string | null;
  model: string | null;
  created_at: string | null;
}

export interface CreateChatMessage {
  session_id: string;
  role: string;
  content: string;
  content_type: string | null;
  tool_call_id: string | null;
  tool_name: string | null;
  tool_kind: string | null;
  stop_reason: string | null;
  token_usage: string | null;
  model: string | null;
}

// ---------------------------------------------------------------------------
// Permission Requests
// ---------------------------------------------------------------------------

export interface PermissionRequest {
  id: string;
  session_id: string;
  message_id: string | null;
  tool_name: string;
  tool_kind: string | null;
  description: string | null;
  status: string;
  auto_approve: boolean;
  responded_at: string | null;
  created_at: string | null;
}

// ---------------------------------------------------------------------------
// MCP Servers
// ---------------------------------------------------------------------------

export interface McpServer {
  id: string;
  name: string;
  agent_id: string | null;
  transport: string;
  command: string | null;
  args: string | null;
  env: string | null;
  url: string | null;
  is_enabled: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface CreateMcpServer {
  name: string;
  agent_id: string | null;
  transport: string;
  command: string | null;
  args: string | null;
  env: string | null;
  url: string | null;
}

// ---------------------------------------------------------------------------
// Skills
// ---------------------------------------------------------------------------

export interface Skill {
  id: string;
  name: string;
  description: string | null;
  content: string;
  agent_id: string | null;
  is_enabled: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface CreateSkill {
  name: string;
  description: string | null;
  content: string;
  agent_id: string | null;
}

// ---------------------------------------------------------------------------
// API Keys
// ---------------------------------------------------------------------------

export interface ApiKey {
  id: string;
  provider: string;
  key_encrypted: string;
  is_valid: boolean;
  created_at: string | null;
  updated_at: string | null;
}

// ---------------------------------------------------------------------------
// Models & Providers
// ---------------------------------------------------------------------------

export interface Model {
  id: string;
  provider: string;
  display_name: string;
  input_price: number | null;
  output_price: number | null;
  cache_read_price: number | null;
  cache_write_price: number | null;
  context_window: number | null;
  max_output: number | null;
  supports_vision: boolean;
  supports_audio: boolean;
  updated_at: string | null;
}

export interface Provider {
  id: string;
  display_name: string;
  api_base_url: string | null;
}

// ---------------------------------------------------------------------------
// Usage Tracking
// ---------------------------------------------------------------------------

export interface UsageRecord {
  id: string;
  message_id: string | null;
  session_id: string | null;
  agent_id: string | null;
  provider_id: string | null;
  model: string;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  estimated_cost: number | null;
  timestamp: string;
  source: string | null;
  created_at: string | null;
}

export interface DailyUsage {
  id: string;
  date: string;
  agent_id: string | null;
  provider_id: string | null;
  model: string;
  total_input: number;
  total_output: number;
  total_cache_read: number;
  total_cache_write: number;
  total_cost: number;
  request_count: number;
}

export interface ImportResult {
  imported: number;
  total_parsed: number;
  sources: string[];
}

export interface AgentUsageSummary {
  agent_id: string;
  total_tokens: number;
  total_cost: number;
  request_count: number;
}

export interface ModelUsageSummary {
  model: string;
  total_tokens: number;
  total_cost: number;
  request_count: number;
}

export interface UsageSummary {
  total_input_tokens: number;
  total_output_tokens: number;
  total_cache_read: number;
  total_cache_write: number;
  total_cost: number;
  total_requests: number;
  by_agent: AgentUsageSummary[];
  by_model: ModelUsageSummary[];
}

// ---------------------------------------------------------------------------
// Voice Service
// ---------------------------------------------------------------------------

export interface VoiceServiceStatus {
  running: boolean;
  status: string;
  model_size: string | null;
  device: string | null;
  compute_type: string | null;
  error: string | null;
  port: number;
}

export interface TranscriptionResult {
  text: string;
  language: string | null;
  language_probability: number | null;
  duration: number | null;
  processing_time: number | null;
}

// ---------------------------------------------------------------------------
// WebSocket Server
// ---------------------------------------------------------------------------

export interface WsServerStatus {
  running: boolean;
  port: number;
  connected_clients: number;
  auth_tokens: number;
}

// ---------------------------------------------------------------------------
// Frontend-only types: Layout, Navigation, Chat Streaming
// ---------------------------------------------------------------------------

// Layout
export type PanelMode = 'two-panel' | 'three-panel';
export type ThemeMode = 'light' | 'dark' | 'glass' | 'system';

// Navigation
export type NavPage = 'chat' | 'settings' | 'models' | 'mcps' | 'skills' | 'usage' | 'orchestrator';

// Chat streaming (matches ACP session update types)
export interface MessageChunk {
  session_id: string;
  chunk: string;
}

export interface ToolCallInfo {
  tool_call_id: string;
  title: string | null;
  kind: string | null;
  raw_input: string | null;
  output: string | null;
  is_error: boolean;
}

export interface AcpSessionInfo {
  agent_id: string;
  session_id: string;
  status: 'connecting' | 'connected' | 'disconnected' | 'error';
}

export interface AcpPermissionRequest {
  session_id: string;
  request_id: string;
  tool_name: string;
  tool_kind: string | null;
  description: string | null;
  options: PermissionOption[];
}

export interface PermissionOption {
  id: string;
  label: string;
  is_destructive: boolean;
}
