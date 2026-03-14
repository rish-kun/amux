// ACP JSON-RPC 2.0 types — minimal set for agent/model discovery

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

export interface DetectedAgent {
  harness_name: string;
  display_name: string;
  binary_path: string;
  is_available: boolean;
  icon_url: string;
  acp_args: string[];
  models_command: string[] | null;
  supported_models: string[];
}
