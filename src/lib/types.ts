export interface Project {
  id: string;
  name: string;
  path: string;
  last_opened_at: string;
  created_at: string;
}

export interface Session {
  id: string;
  project_id: string;
  agent_harness: string;
  title: string | null;
  is_archived: number;
  created_at: string;
  updated_at: string;
}

export type MessageRole = "user" | "agent" | "system";
export type MessageType = "text" | "action_log" | "checklist";

export type ActionLogStatus = "thinking" | "running" | "completed" | "error";
export type ActionLogType = "shell" | "search" | "read" | "write" | "tool";

export interface ActionLogMetadata {
  actionType: ActionLogType;
  command: string;
  output?: string;
  status: ActionLogStatus;
  timestamp: string;
  duration?: number;
}

export interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
}

export interface ChecklistMetadata {
  title: string;
  items: ChecklistItem[];
}

export interface Message {
  id: string;
  session_id: string;
  role: MessageRole;
  content: string;
  message_type: MessageType;
  agent_harness: string | null;
  model: string | null;
  metadata: string | null;
  created_at: string;
}

export interface AgentHarness {
  id: string;
  harness_name: string;
  display_name: string;
  binary_path: string | null;
  supported_models: string[];
  supported_modes: string[];
  is_available: boolean;
}

export interface PermissionPolicy {
  id: string;
  agent_harness: string | null;
  category: string;
  auto_approve: boolean;
}

export interface McpServer {
  id: string;
  name: string;
  command: string;
  args: string | null;
  env: string | null;
  enabled: boolean;
}
