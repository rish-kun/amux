import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import type {
  ChatSession,
  ChatMessage,
  AcpPermissionRequest,
} from '@/lib/types';

// ---------------------------------------------------------------------------
// localStorage persistence helpers for crash recovery
// ---------------------------------------------------------------------------

const STREAMING_STATE_KEY = 'cloudcode:streaming_state';

interface PersistedStreamingState {
  streamingContent: Record<string, string>;
  isStreaming: Record<string, boolean>;
  timestamp: number;
}

function persistStreamingState(content: Record<string, string>, streaming: Record<string, boolean>) {
  try {
    // Only persist if there's actually streaming content
    const hasContent = Object.values(content).some((c) => c.length > 0);
    if (hasContent) {
      const state: PersistedStreamingState = {
        streamingContent: content,
        isStreaming: streaming,
        timestamp: Date.now(),
      };
      localStorage.setItem(STREAMING_STATE_KEY, JSON.stringify(state));
    } else {
      localStorage.removeItem(STREAMING_STATE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function loadPersistedStreamingState(): PersistedStreamingState | null {
  try {
    const raw = localStorage.getItem(STREAMING_STATE_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw) as PersistedStreamingState;
    // Discard if older than 1 hour (stale crash data)
    if (Date.now() - state.timestamp > 3600_000) {
      localStorage.removeItem(STREAMING_STATE_KEY);
      return null;
    }
    return state;
  } catch {
    localStorage.removeItem(STREAMING_STATE_KEY);
    return null;
  }
}

function clearPersistedStreamingState() {
  try {
    localStorage.removeItem(STREAMING_STATE_KEY);
  } catch {
    // Ignore
  }
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

interface ChatState {
  sessions: Record<string, ChatSession>;
  activeSessionId: string | null;
  messages: Record<string, ChatMessage[]>;
  streamingContent: Record<string, string>;
  isStreaming: Record<string, boolean>;
  pendingPermissions: AcpPermissionRequest[];
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

interface ChatActions {
  fetchSessions: (projectId: string) => Promise<void>;
  createSession: (projectId: string, agentId: string, title?: string) => Promise<ChatSession | null>;
  setActiveSession: (sessionId: string | null) => void;
  fetchMessages: (sessionId: string) => Promise<void>;
  appendMessage: (sessionId: string, message: ChatMessage) => void;
  updateStreamingContent: (sessionId: string, content: string) => void;
  setIsStreaming: (sessionId: string, streaming: boolean) => void;
  addPermission: (permission: AcpPermissionRequest) => void;
  resolvePermission: (requestId: string) => void;
  clearStreaming: (sessionId: string) => void;
  /** On app init, recover any streaming state from a previous crash. Returns session IDs that were streaming. */
  recoverStreamingState: () => string[];
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export type ChatStore = ChatState & ChatActions;

export const useChatStore = create<ChatStore>()((set) => ({
  // --- defaults ---
  sessions: {},
  activeSessionId: null,
  messages: {},
  streamingContent: {},
  isStreaming: {},
  pendingPermissions: [],

  // --- actions ---
  fetchSessions: async (projectId) => {
    try {
      const list = await invoke<ChatSession[]>('list_sessions', { project_id: projectId });
      const sessions: Record<string, ChatSession> = {};
      for (const s of list) {
        sessions[s.id] = s;
      }
      set({ sessions });
    } catch (error) {
      console.error('Failed to fetch sessions:', error);
    }
  },

  createSession: async (projectId: string, agentId: string, title?: string) => {
    try {
      const created = await invoke<ChatSession>('create_session', { project_id: projectId, agent_id: agentId, title: title ?? null });
      set((state) => ({
        sessions: { ...state.sessions, [created.id]: created },
        activeSessionId: created.id,
      }));
      return created;
    } catch (error) {
      console.error('Failed to create session:', error);
      return null;
    }
  },

  setActiveSession: (sessionId) => set({ activeSessionId: sessionId }),

  fetchMessages: async (sessionId) => {
    try {
      const msgs = await invoke<ChatMessage[]>('get_session_messages', {
        session_id: sessionId,
      });
      set((state) => ({
        messages: { ...state.messages, [sessionId]: msgs },
      }));
    } catch (error) {
      console.error('Failed to fetch messages:', error);
    }
  },

  appendMessage: (sessionId, message) =>
    set((state) => {
      const existing = state.messages[sessionId] ?? [];
      return {
        messages: { ...state.messages, [sessionId]: [...existing, message] },
      };
    }),

  updateStreamingContent: (sessionId, content) =>
    set((state) => {
      const next = { ...state.streamingContent, [sessionId]: content };
      persistStreamingState(next, state.isStreaming);
      return { streamingContent: next };
    }),

  setIsStreaming: (sessionId, streaming) =>
    set((state) => {
      const next = { ...state.isStreaming, [sessionId]: streaming };
      persistStreamingState(state.streamingContent, next);
      return { isStreaming: next };
    }),

  addPermission: (permission) =>
    set((state) => ({
      pendingPermissions: [...state.pendingPermissions, permission],
    })),

  resolvePermission: (requestId) =>
    set((state) => ({
      pendingPermissions: state.pendingPermissions.filter(
        (p) => p.request_id !== requestId,
      ),
    })),

  clearStreaming: (sessionId) =>
    set((state) => {
      const { [sessionId]: _content, ...streamingContent } =
        state.streamingContent;
      const { [sessionId]: _flag, ...isStreaming } = state.isStreaming;
      persistStreamingState(streamingContent, isStreaming);
      return { streamingContent, isStreaming };
    }),

  recoverStreamingState: () => {
    const persisted = loadPersistedStreamingState();
    if (!persisted) return [];

    const sessionIds = Object.keys(persisted.streamingContent).filter(
      (sid) => persisted.streamingContent[sid]?.length > 0
    );

    if (sessionIds.length > 0) {
      // Restore the content but mark as NOT streaming (since agent is gone)
      set({
        streamingContent: persisted.streamingContent,
        isStreaming: {}, // not actually streaming anymore
      });
    }

    // Clear persisted state so we don't re-recover next time
    clearPersistedStreamingState();
    return sessionIds;
  },
}));
