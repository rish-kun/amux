// ACP JSON-RPC 2.0 types

// --- JSON-RPC envelopes ---

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: number;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: number;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export interface JsonRpcNotification {
  jsonrpc: "2.0";
  method: string;
  params?: Record<string, unknown>;
}

// --- Initialize ---

export interface InitializeParams {
  protocolVersion: number;
  clientInfo: { name: string; version: string };
  clientCapabilities: Record<string, unknown>;
}

export interface InitializeResult {
  protocolVersion: number;
  agentInfo: { name: string; version: string };
  agentCapabilities: Record<string, unknown>;
}

// --- Session ---

export interface SessionNewParams {
  cwd?: string;
}

export interface SessionModel {
  modelId: string;
  name: string;
  description?: string | null;
}

export interface SessionModelState {
  currentModelId: string;
  availableModels: SessionModel[];
}

export interface SessionNewResult {
  sessionId: string;
  models?: SessionModelState;
  modes?: { currentMode: string; availableModes: string[] };
}

// --- Content blocks ---

export interface TextContent {
  type: "text";
  text: string;
}

export interface ResourceContent {
  type: "resource";
  resource: {
    uri: string;
    mimeType?: string;
    text?: string;
  };
}

export type ContentBlock = TextContent | ResourceContent;

// --- Session prompt ---

export interface SessionPromptParams {
  sessionId: string;
  prompt: ContentBlock[];
}

export interface SessionPromptResult {
  stopReason: "completed" | "cancelled" | "error" | "max_turns";
}

// --- Session cancel ---

export interface SessionCancelParams {
  sessionId: string;
}

// --- Session set model ---

export interface SessionSetModelParams {
  sessionId: string;
  modelId: string;
}

// --- Tool kinds and statuses ---

export type ToolKind =
  | "read"
  | "edit"
  | "delete"
  | "move"
  | "search"
  | "execute"
  | "think"
  | "fetch"
  | "other";

export type ToolCallStatus =
  | "pending"
  | "running"
  | "completed"
  | "errored"
  | "cancelled";

// --- Tool call content ---

export interface ToolCallContentItem {
  type: "content";
  content: TextContent;
}

export interface ToolCallLocation {
  path: string;
}

// --- Plan entry ---

export interface PlanEntry {
  content: string;
  priority?: "high" | "medium" | "low";
  status: "pending" | "in_progress" | "completed";
}

// --- Session updates (notifications from agent) ---

export interface AgentMessageChunkUpdate {
  sessionUpdate: "agent_message_chunk";
  content: ContentBlock;
}

export interface ThoughtMessageChunkUpdate {
  sessionUpdate: "thought_message_chunk";
  content: ContentBlock;
}

export interface PlanUpdate {
  sessionUpdate: "plan";
  entries: PlanEntry[];
}

export interface ToolCallUpdate {
  sessionUpdate: "tool_call";
  toolCallId: string;
  title: string;
  kind?: ToolKind;
  status?: ToolCallStatus;
  content?: ToolCallContentItem[];
  locations?: ToolCallLocation[];
  rawInput?: Record<string, unknown>;
  rawOutput?: Record<string, unknown>;
}

export interface ToolCallStatusUpdate {
  sessionUpdate: "tool_call_update";
  toolCallId: string;
  title?: string | null;
  kind?: ToolKind | null;
  status?: ToolCallStatus | null;
  content?: ToolCallContentItem[] | null;
  locations?: ToolCallLocation[] | null;
  rawInput?: Record<string, unknown>;
  rawOutput?: Record<string, unknown>;
}

export interface ModeChangeUpdate {
  sessionUpdate: "mode_change";
  mode: string;
}

export type SessionUpdate =
  | AgentMessageChunkUpdate
  | ThoughtMessageChunkUpdate
  | PlanUpdate
  | ToolCallUpdate
  | ToolCallStatusUpdate
  | ModeChangeUpdate;

// --- Session update notification params ---

export interface SessionUpdateParams {
  sessionId: string;
  update: SessionUpdate;
}

// --- Agent detection (from Rust) ---

export interface DetectedAgent {
  harness_name: string;
  display_name: string;
  binary_path: string;
  is_available: boolean;
  icon_url: string;
  shell_name: string;
  acp_args: string[];
  models_command: string[] | null;
  supported_models: string[];
}

// --- Helpers ---

import type { ActionLogType } from "../types";

export function mapToolKindToActionLogType(kind: ToolKind | undefined): ActionLogType {
  switch (kind) {
    case "execute":
      return "shell";
    case "edit":
    case "delete":
    case "move":
      return "write";
    case "read":
      return "read";
    case "search":
      return "search";
    case "think":
    case "fetch":
    case "other":
    default:
      return "tool";
  }
}

export function mapToolCallStatusToActionLogStatus(
  status: ToolCallStatus | undefined,
): "thinking" | "running" | "completed" | "error" {
  switch (status) {
    case "pending":
      return "thinking";
    case "running":
      return "running";
    case "completed":
      return "completed";
    case "errored":
    case "cancelled":
      return "error";
    default:
      return "running";
  }
}
