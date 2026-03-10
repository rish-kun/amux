import { create } from "zustand";
import { getDb, generateId, nowISO } from "../lib/db";
import type { Message } from "../lib/types";

interface MessageState {
  messages: Message[];
  loading: boolean;
  isAgentTyping: boolean;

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
  appendChunk: (messageId: string, chunk: string) => void;
  startAgentMessage: (
    sessionId: string,
    agentHarness?: string,
    model?: string
  ) => Message;
  setAgentTyping: (typing: boolean) => void;
  clearMessages: () => void;
}

export const useMessageStore = create<MessageState>((set) => ({
  messages: [],
  loading: false,
  isAgentTyping: false,

  loadMessages: async (sessionId: string) => {
    set({ loading: true });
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
      agent_harness: agentHarness || null,
      model: model || null,
      metadata: null,
      created_at: now,
    };

    await db.execute(
      "INSERT INTO messages (id, session_id, role, content, agent_harness, model, metadata, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
      [id, sessionId, "user", content, agentHarness || null, model || null, null, now]
    );

    // Update session timestamp
    await db.execute(
      "UPDATE sessions SET updated_at = $1 WHERE id = $2",
      [now, sessionId]
    );

    set((state) => ({ messages: [...state.messages, message] }));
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
      agent_harness: agentHarness || null,
      model: model || null,
      metadata: null,
      created_at: now,
    };

    await db.execute(
      "INSERT INTO messages (id, session_id, role, content, agent_harness, model, metadata, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
      [id, sessionId, "agent", content, agentHarness || null, model || null, null, now]
    );

    set((state) => ({ messages: [...state.messages, message] }));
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
      agent_harness: null,
      model: null,
      metadata: null,
      created_at: now,
    };

    await db.execute(
      "INSERT INTO messages (id, session_id, role, content, agent_harness, model, metadata, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
      [id, sessionId, "system", content, null, null, null, now]
    );

    set((state) => ({ messages: [...state.messages, message] }));
    return message;
  },

  startAgentMessage: (sessionId, agentHarness, model) => {
    const id = generateId();
    const now = nowISO();

    const message: Message = {
      id,
      session_id: sessionId,
      role: "agent",
      content: "",
      agent_harness: agentHarness || null,
      model: model || null,
      metadata: null,
      created_at: now,
    };

    set((state) => ({ messages: [...state.messages, message] }));
    return message;
  },

  appendChunk: (messageId: string, chunk: string) => {
    set((state) => ({
      messages: state.messages.map((m) =>
        m.id === messageId ? { ...m, content: m.content + chunk } : m
      ),
    }));
  },

  setAgentTyping: (typing: boolean) => {
    set({ isAgentTyping: typing });
  },

  clearMessages: () => {
    set({ messages: [], isAgentTyping: false });
  },
}));
