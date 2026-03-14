import { create } from "zustand";
import { getDb, generateId, nowISO } from "../lib/db";
import type { Message, ActionLogMetadata, ChecklistMetadata } from "../lib/types";

interface MessageState {
  messages: Message[];
  loading: boolean;
  isAgentTyping: boolean;
  agentState: "idle" | "thinking" | "exploring" | "working" | "starting";
  currentSessionId: string | null;
  streamingSessionId: string | null;

  loadMessages: (sessionId: string) => Promise<void>;
  addUserMessage: (
    sessionId: string,
    content: string,
    agentHarness?: string,
    model?: string
  ) => Promise<Message>;
  addAgentMessage: (
    sessionId: string,
    content: string,
    agentHarness?: string,
    model?: string
  ) => Promise<Message>;
  addSystemMessage: (sessionId: string, content: string) => Promise<Message>;
  addActionLog: (
    sessionId: string,
    metadata: ActionLogMetadata,
    agentHarness?: string
  ) => Promise<Message>;
  updateActionLog: (
    messageId: string,
    updates: Partial<ActionLogMetadata>
  ) => Promise<void>;
  addChecklist: (
    sessionId: string,
    metadata: ChecklistMetadata,
    agentHarness?: string
  ) => Promise<Message>;
  updateChecklistItem: (
    messageId: string,
    itemId: string,
    completed: boolean
  ) => Promise<void>;
  appendChunk: (messageId: string, chunk: string) => void;
  startAgentMessage: (
    sessionId: string,
    agentHarness?: string,
    model?: string
  ) => Message;
  setAgentTyping: (typing: boolean, sessionId?: string) => void;
  setAgentState: (state: "idle" | "thinking" | "exploring" | "working" | "starting", sessionId?: string) => void;
  persistStreamingMessage: (messageId: string) => Promise<void>;
  setStreamingSessionId: (sessionId: string | null) => void;
  startStreaming: (sessionId: string) => void;
  stopStreaming: () => void;
  clearMessages: () => void;
}

export const useMessageStore = create<MessageState>((set, get) => ({
  messages: [],
  loading: false,
  isAgentTyping: false,
  agentState: "idle",
  currentSessionId: null,
  streamingSessionId: null,

  setStreamingSessionId: (sessionId) => {
    set({ streamingSessionId: sessionId });
  },

  startStreaming: (sessionId: string) => {
    set({ streamingSessionId: sessionId, isAgentTyping: true, agentState: "thinking" });
  },

  stopStreaming: () => {
    set({ streamingSessionId: null, isAgentTyping: false, agentState: "idle" });
  },

  loadMessages: async (sessionId: string) => {
    const { currentSessionId } = get();
    if (currentSessionId === sessionId) {
      return;
    }
    
    set({ loading: true, currentSessionId: sessionId, messages: [] });
    const db = await getDb();
    const messages = await db.select<Message[]>(
      "SELECT * FROM messages WHERE session_id = $1 ORDER BY created_at ASC",
      [sessionId]
    );
    set({ messages, loading: false });
  },

  addUserMessage: async (sessionId, content, agentHarness, model) => {
    const db = await getDb();
    const id = generateId();
    const now = nowISO();

    const message: Message = {
      id,
      session_id: sessionId,
      role: "user",
      content,
      message_type: "text",
      agent_harness: agentHarness || null,
      model: model || null,
      metadata: null,
      created_at: now,
    };

    await db.execute(
      "INSERT INTO messages (id, session_id, role, content, message_type, agent_harness, model, metadata, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
      [id, sessionId, "user", content, "text", agentHarness || null, model || null, null, now]
    );

    await db.execute(
      "UPDATE sessions SET updated_at = $1 WHERE id = $2",
      [now, sessionId]
    );

    set((state) => ({ 
      messages: [...state.messages, message],
      currentSessionId: state.currentSessionId || sessionId,
    }));
    return message;
  },

  addAgentMessage: async (sessionId, content, agentHarness, model) => {
    const db = await getDb();
    const id = generateId();
    const now = nowISO();

    const message: Message = {
      id,
      session_id: sessionId,
      role: "agent",
      content,
      message_type: "text",
      agent_harness: agentHarness || null,
      model: model || null,
      metadata: null,
      created_at: now,
    };

    await db.execute(
      "INSERT INTO messages (id, session_id, role, content, message_type, agent_harness, model, metadata, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
      [id, sessionId, "agent", content, "text", agentHarness || null, model || null, null, now]
    );

    set((state) => {
      if (state.currentSessionId === sessionId) {
        return { messages: [...state.messages, message] };
      }
      return {};
    });
    return message;
  },

addSystemMessage: async (sessionId, content) => {
    const db = await getDb();
    const id = generateId();
    const now = nowISO();

    const message: Message = {
      id,
      session_id: sessionId,
      role: "system",
      content,
      message_type: "text",
      agent_harness: null,
      model: null,
      metadata: null,
      created_at: now,
    };

    await db.execute(
      "INSERT INTO messages (id, session_id, role, content, message_type, agent_harness, model, metadata, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
      [id, sessionId, "system", content, "text", null, null, null, now]
    );

    set((state) => {
      if (state.currentSessionId === sessionId) {
        return { messages: [...state.messages, message] };
      }
      return {};
    });
    return message;
  },

  addActionLog: async (sessionId, metadata, agentHarness) => {
    const db = await getDb();
    const id = generateId();
    const now = nowISO();

    const message: Message = {
      id,
      session_id: sessionId,
      role: "agent",
      content: "",
      message_type: "action_log",
      agent_harness: agentHarness || null,
      model: null,
      metadata: JSON.stringify(metadata),
      created_at: now,
    };

    await db.execute(
      "INSERT INTO messages (id, session_id, role, content, message_type, agent_harness, model, metadata, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
      [id, sessionId, "agent", "", "action_log", agentHarness || null, null, JSON.stringify(metadata), now]
    );

    set((state) => {
      if (state.currentSessionId === sessionId) {
        return { messages: [...state.messages, message] };
      }
      return {};
    });
    return message;
  },

  updateActionLog: async (messageId, updates) => {
    let message = get().messages.find((m) => m.id === messageId);
    let isInStore = message && message.message_type === "action_log";

    if (!isInStore) {
      const dbFetch = await getDb();
      const results = await dbFetch.select<Message[]>(
        "SELECT * FROM messages WHERE id = $1",
        [messageId]
      );
      if (results.length === 0) return;
      message = results[0];
      if (!message || message.message_type !== "action_log") return;
      isInStore = false;
    }

    const existingMeta: ActionLogMetadata = message!.metadata
      ? JSON.parse(message!.metadata)
      : { actionType: "shell", command: "", status: "running", timestamp: nowISO() };
    const updatedMeta = { ...existingMeta, ...updates };

    const db = await getDb();
    await db.execute(
      "UPDATE messages SET metadata = $1 WHERE id = $2",
      [JSON.stringify(updatedMeta), messageId]
    );

    if (isInStore) {
      set((state) => ({
        messages: state.messages.map((m) =>
          m.id === messageId ? { ...m, metadata: JSON.stringify(updatedMeta) } : m
        ),
      }));
    }
  },

  addChecklist: async (sessionId, metadata, agentHarness) => {
    const db = await getDb();
    const id = generateId();
    const now = nowISO();

    const message: Message = {
      id,
      session_id: sessionId,
      role: "agent",
      content: metadata.title,
      message_type: "checklist",
      agent_harness: agentHarness || null,
      model: null,
      metadata: JSON.stringify(metadata),
      created_at: now,
    };

    await db.execute(
      "INSERT INTO messages (id, session_id, role, content, message_type, agent_harness, model, metadata, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
      [id, sessionId, "agent", metadata.title, "checklist", agentHarness || null, null, JSON.stringify(metadata), now]
    );

    set((state) => {
      if (state.currentSessionId === sessionId) {
        return { messages: [...state.messages, message] };
      }
      return {};
    });
    return message;
  },

  updateChecklistItem: async (messageId, itemId, completed) => {
    let message = get().messages.find((m) => m.id === messageId);
    const isInStore = message && message.message_type === "checklist";

    if (!isInStore) {
      const db = await getDb();
      const results = await db.select<Message[]>(
        "SELECT * FROM messages WHERE id = $1",
        [messageId]
      );
      if (results.length === 0) return;
      message = results[0];
      if (!message || message.message_type !== "checklist") return;
    }

    const meta: ChecklistMetadata = message!.metadata
      ? JSON.parse(message!.metadata)
      : { title: "", items: [] };
    const updatedItems = meta.items.map((item) =>
      item.id === itemId ? { ...item, completed } : item
    );
    const updatedMeta = { ...meta, items: updatedItems };

    const db = await getDb();
    await db.execute(
      "UPDATE messages SET metadata = $1 WHERE id = $2",
      [JSON.stringify(updatedMeta), messageId]
    );

    if (isInStore) {
      set((state) => ({
        messages: state.messages.map((m) =>
          m.id === messageId ? { ...m, metadata: JSON.stringify(updatedMeta) } : m
        ),
      }));
    }
  },

  startAgentMessage: (sessionId, agentHarness, model) => {
    const id = generateId();
    const now = nowISO();

    const message: Message = {
      id,
      session_id: sessionId,
      role: "agent",
      content: "",
      message_type: "text",
      agent_harness: agentHarness || null,
      model: model || null,
      metadata: null,
      created_at: now,
    };

    set((state) => {
      if (state.currentSessionId === sessionId) {
        return { messages: [...state.messages, message] };
      }
      return {};
    });
    return message;
  },

  appendChunk: (messageId: string, chunk: string) => {
    set((state) => {
      const message = state.messages.find((m) => m.id === messageId);
      if (!message) return {};
      return {
        messages: state.messages.map((m) =>
          m.id === messageId ? { ...m, content: m.content + chunk } : m
        ),
      };
    });
  },

  persistStreamingMessage: async (messageId: string) => {
    const message = get().messages.find((m) => m.id === messageId);
    if (!message || !message.content) return;

    const db = await getDb();
    await db.execute(
      "INSERT OR REPLACE INTO messages (id, session_id, role, content, message_type, agent_harness, model, metadata, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
      [
        message.id,
        message.session_id,
        message.role,
        message.content,
        message.message_type,
        message.agent_harness,
        message.model,
        message.metadata,
        message.created_at,
      ],
    );
  },

  setAgentTyping: (typing: boolean, sessionId?: string) => {
    const { streamingSessionId } = get();
    if (sessionId === undefined || sessionId === streamingSessionId) {
      set({ isAgentTyping: typing });
    }
  },

  setAgentState: (state: "idle" | "thinking" | "exploring" | "working" | "starting", sessionId?: string) => {
    const { streamingSessionId } = get();
    if (sessionId === undefined || sessionId === streamingSessionId) {
      set({ agentState: state });
    }
  },

  clearMessages: () => {
    set({ messages: [], isAgentTyping: false, agentState: "idle", currentSessionId: null, streamingSessionId: null });
  },
}));