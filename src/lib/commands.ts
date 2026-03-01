import { invoke } from '@tauri-apps/api/core';
import type {
  Agent,
  CreateAgent,
  Project,
  CreateProject,
  ChatSession,
  ChatMessage,
  AppSetting,
  ApiKey,
  McpServer,
  CreateMcpServer,
  Skill,
  CreateSkill,
  NotificationSettings,
  VoiceServiceStatus,
  UsageRecord,
  DailyUsage,
  ImportResult,
  UsageSummary,
  WsServerStatus,
} from '@/lib/types';

// ---------------------------------------------------------------------------
// Agents
// ---------------------------------------------------------------------------

export function listAgents(): Promise<Agent[]> {
  return invoke<Agent[]>('list_agents');
}

export function detectAgents(): Promise<Agent[]> {
  return invoke<Agent[]>('detect_agents');
}

export function addAgent(agent: CreateAgent): Promise<Agent> {
  return invoke<Agent>('add_agent', { agent });
}

export function removeAgent(agentId: string): Promise<void> {
  return invoke<void>('remove_agent', { agent_id: agentId });
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

export function listProjects(): Promise<Project[]> {
  return invoke<Project[]>('list_projects');
}

export function addProject(project: CreateProject): Promise<Project> {
  return invoke<Project>('add_project', { project });
}

export function removeProject(projectId: string): Promise<void> {
  return invoke<void>('remove_project', { project_id: projectId });
}

export function getProject(projectId: string): Promise<Project> {
  return invoke<Project>('get_project', { project_id: projectId });
}

export function openProject(projectId: string): Promise<Project> {
  return invoke<Project>('open_project', { project_id: projectId });
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export function listSessions(projectId: string): Promise<ChatSession[]> {
  return invoke<ChatSession[]>('list_sessions', { project_id: projectId });
}

export function createSession(projectId: string, agentId: string, title?: string): Promise<ChatSession> {
  return invoke<ChatSession>('create_session', { project_id: projectId, agent_id: agentId, title: title ?? null });
}

export function getSessionMessages(sessionId: string): Promise<ChatMessage[]> {
  return invoke<ChatMessage[]>('get_session_messages', { session_id: sessionId });
}

export function updateSessionTitle(sessionId: string, title: string): Promise<void> {
  return invoke<void>('update_session_title', { session_id: sessionId, title });
}

export function deleteSession(sessionId: string): Promise<void> {
  return invoke<void>('delete_session', { session_id: sessionId });
}

export function searchMessages(query: string, projectId?: string): Promise<ChatMessage[]> {
  const params: Record<string, string> = { query };
  if (projectId !== undefined) {
    params.project_id = projectId;
  }
  return invoke<ChatMessage[]>('search_messages', params);
}

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------

export function sendPrompt(agentId: string, sessionId: string, content: string): Promise<void> {
  return invoke<void>('send_prompt', { agent_id: agentId, session_id: sessionId, content });
}

export function connectAgent(agentId: string, workingDir: string): Promise<string> {
  return invoke<string>('connect_agent', { agent_id: agentId, working_dir: workingDir });
}

export function disconnectAgent(agentId: string): Promise<void> {
  return invoke<void>('disconnect_agent', { agent_id: agentId });
}

export function respondToPermission(
  agentId: string,
  requestId: string,
  approved: boolean,
): Promise<void> {
  return invoke<void>('respond_to_permission', {
    agent_id: agentId,
    request_id: requestId,
    approved,
  });
}

export function connectedAgents(): Promise<string[]> {
  return invoke<string[]>('connected_agents');
}

export function cancelPrompt(agentId: string, sessionId: string): Promise<void> {
  return invoke<void>('cancel_prompt', { agent_id: agentId, session_id: sessionId });
}

export function switchAgent(
  sessionId: string,
  oldAgentId: string,
  newAgentId: string,
  workingDir: string,
): Promise<void> {
  return invoke<void>('switch_agent', {
    session_id: sessionId,
    old_agent_id: oldAgentId,
    new_agent_id: newAgentId,
    working_dir: workingDir,
  });
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export function getSetting(key: string): Promise<AppSetting | null> {
  return invoke<AppSetting | null>('get_setting', { key });
}

export function setSetting(key: string, value: string): Promise<void> {
  return invoke<void>('set_setting', { key, value });
}

export function getAllSettings(): Promise<AppSetting[]> {
  return invoke<AppSetting[]>('get_all_settings');
}

export function listApiKeys(): Promise<ApiKey[]> {
  return invoke<ApiKey[]>('list_api_keys');
}

export function setApiKey(provider: string, keyEncrypted: string): Promise<void> {
  return invoke<void>('set_api_key', { provider, key_encrypted: keyEncrypted });
}

export function deleteApiKey(provider: string): Promise<void> {
  return invoke<void>('delete_api_key', { provider });
}

// ---------------------------------------------------------------------------
// MCP Servers
// ---------------------------------------------------------------------------

export function listMcpServers(): Promise<McpServer[]> {
  return invoke<McpServer[]>('list_mcp_servers');
}

export function addMcpServer(server: CreateMcpServer): Promise<McpServer> {
  return invoke<McpServer>('add_mcp_server', { server });
}

export function removeMcpServer(serverId: string): Promise<void> {
  return invoke<void>('remove_mcp_server', { server_id: serverId });
}

export function toggleMcpServer(serverId: string, enabled: boolean): Promise<void> {
  return invoke<void>('toggle_mcp_server', { server_id: serverId, enabled });
}

export function syncMcpToAgent(serverId: string, agentId: string): Promise<void> {
  return invoke<void>('sync_mcp_to_agent', { server_id: serverId, agent_id: agentId });
}

export function readAgentMcpConfig(agentId: string): Promise<McpServer[]> {
  return invoke<McpServer[]>('read_agent_mcp_config', { agent_id: agentId });
}

// ---------------------------------------------------------------------------
// Skills
// ---------------------------------------------------------------------------

export function listSkills(): Promise<Skill[]> {
  return invoke<Skill[]>('list_skills');
}

export function addSkill(skill: CreateSkill): Promise<Skill> {
  return invoke<Skill>('add_skill', { skill });
}

export function removeSkill(skillId: string): Promise<void> {
  return invoke<void>('remove_skill', { skill_id: skillId });
}

export function toggleSkill(skillId: string, enabled: boolean): Promise<void> {
  return invoke<void>('toggle_skill', { skill_id: skillId, enabled });
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export function getNotificationSettings(): Promise<NotificationSettings> {
  return invoke<NotificationSettings>('get_notification_settings');
}

export function setNotificationSetting(key: string, value: boolean): Promise<void> {
  return invoke<void>('set_notification_setting', { key, value });
}

export function focusWindow(): Promise<void> {
  return invoke<void>('focus_window');
}

// ---------------------------------------------------------------------------
// Voice Service
// ---------------------------------------------------------------------------

export function startVoiceService(): Promise<void> {
  return invoke<void>('start_voice_service');
}

export function stopVoiceService(): Promise<void> {
  return invoke<void>('stop_voice_service');
}

export function voiceServiceStatus(): Promise<VoiceServiceStatus> {
  return invoke<VoiceServiceStatus>('voice_service_status');
}

// ---------------------------------------------------------------------------
// Usage
// ---------------------------------------------------------------------------

export function getUsageRecords(
  agentId?: string,
  fromDate?: string,
  toDate?: string,
): Promise<UsageRecord[]> {
  return invoke<UsageRecord[]>('get_usage_records', {
    agent_id: agentId ?? null,
    from_date: fromDate ?? null,
    to_date: toDate ?? null,
  });
}

export function getDailyUsage(fromDate?: string, toDate?: string): Promise<DailyUsage[]> {
  return invoke<DailyUsage[]>('get_daily_usage', {
    from_date: fromDate ?? null,
    to_date: toDate ?? null,
  });
}

export function importUsageLogs(): Promise<ImportResult> {
  return invoke<ImportResult>('import_usage_logs');
}

export function aggregateDaily(date: string): Promise<void> {
  return invoke<void>('aggregate_daily', { date });
}

export function getUsageSummary(fromDate?: string, toDate?: string): Promise<UsageSummary> {
  return invoke<UsageSummary>('get_usage_summary', {
    from_date: fromDate ?? null,
    to_date: toDate ?? null,
  });
}

export function exportUsageCsv(fromDate?: string, toDate?: string): Promise<string> {
  return invoke<string>('export_usage_csv', {
    from_date: fromDate ?? null,
    to_date: toDate ?? null,
  });
}

// ---------------------------------------------------------------------------
// WebSocket Server
// ---------------------------------------------------------------------------

export function startWsServer(port?: number): Promise<void> {
  return invoke<void>('start_ws_server', { port: port ?? null });
}

export function stopWsServer(): Promise<void> {
  return invoke<void>('stop_ws_server');
}

export function wsServerStatus(): Promise<WsServerStatus> {
  return invoke<WsServerStatus>('ws_server_status');
}

export function generateWsToken(): Promise<string> {
  return invoke<string>('generate_ws_token');
}

export function revokeWsToken(token: string): Promise<void> {
  return invoke<void>('revoke_ws_token', { token });
}

// ---------------------------------------------------------------------------
// Diagnostics
// ---------------------------------------------------------------------------

export function getLogDir(): Promise<string> {
  return invoke<string>('get_log_dir');
}

export function exportDebugInfo(): Promise<string> {
  return invoke<string>('export_debug_info');
}
