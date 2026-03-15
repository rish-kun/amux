import { create } from "zustand";
import { getDb, generateId, nowISO } from "../lib/db";
import type { Session } from "../lib/types";
import { acpClient } from "../lib/acp";

interface SessionState {
  sessions: Session[];
  activeSession: Session | null;
  loading: boolean;

  loadSessions: (projectId: string) => Promise<void>;
  createSession: (projectId: string, agentHarness: string) => Promise<Session>;
  selectSession: (session: Session) => void;
  archiveSession: (id: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  updateSessionTitle: (id: string, title: string) => Promise<void>;
  clearActiveSession: () => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  sessions: [],
  activeSession: null,
  loading: false,

  loadSessions: async (projectId: string) => {
    set({ loading: true });
    const db = await getDb();
    const sessions = await db.select<Session[]>(
      "SELECT * FROM sessions WHERE project_id = $1 AND is_archived = 0 ORDER BY updated_at DESC",
      [projectId]
    );
    set({ sessions, loading: false });
  },

  createSession: async (projectId: string, agentHarness: string) => {
    const db = await getDb();
    const id = generateId();
    const now = nowISO();

    const session: Session = {
      id,
      project_id: projectId,
      agent_harness: agentHarness,
      title: null,
      is_archived: 0,
      created_at: now,
      updated_at: now,
    };

    await db.execute(
      "INSERT INTO sessions (id, project_id, agent_harness, title, is_archived, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7)",
      [id, projectId, agentHarness, null, 0, now, now]
    );

    set((state) => ({
      sessions: [session, ...state.sessions],
      activeSession: session,
    }));

    return session;
  },

  selectSession: (session: Session) => {
    set({ activeSession: session });
  },

  archiveSession: async (id: string) => {
    const db = await getDb();
    await db.execute("UPDATE sessions SET is_archived = 1 WHERE id = $1", [id]);
    set((state) => {
      const sessions = state.sessions.filter((s) => s.id !== id);
      const activeSession =
        state.activeSession?.id === id ? null : state.activeSession;
      return { sessions, activeSession };
    });
  },

  deleteSession: async (id: string) => {
    // Kill agent process if running for this session
    await acpClient.stopAgent(id);
    const db = await getDb();
    await db.execute("DELETE FROM sessions WHERE id = $1", [id]);
    set((state) => {
      const sessions = state.sessions.filter((s) => s.id !== id);
      const activeSession =
        state.activeSession?.id === id ? null : state.activeSession;
      return { sessions, activeSession };
    });
  },

  updateSessionTitle: async (id: string, title: string) => {
    const db = await getDb();
    await db.execute("UPDATE sessions SET title = $1 WHERE id = $2", [
      title,
      id,
    ]);
    set((state) => ({
      sessions: state.sessions.map((s) =>
        s.id === id ? { ...s, title } : s
      ),
      activeSession:
        state.activeSession?.id === id
          ? { ...state.activeSession, title }
          : state.activeSession,
    }));
  },

  clearActiveSession: () => {
    set({ activeSession: null });
  },
}));
