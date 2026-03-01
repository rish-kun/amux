import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import type { Agent, CreateAgent } from '@/lib/types';

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

interface AgentsState {
  agents: Agent[];
  selectedAgentId: string | null;
  connectedAgentIds: string[];
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

interface AgentsActions {
  fetchAgents: () => Promise<void>;
  detectAgents: () => Promise<void>;
  addAgent: (agent: CreateAgent) => Promise<void>;
  removeAgent: (agentId: string) => Promise<void>;
  setSelectedAgent: (agentId: string | null) => void;
  setConnectedAgentIds: (ids: string[]) => void;
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export type AgentsStore = AgentsState & AgentsActions;

export const useAgentsStore = create<AgentsStore>()((set) => ({
  // --- defaults ---
  agents: [],
  selectedAgentId: null,
  connectedAgentIds: [],

  // --- actions ---
  fetchAgents: async () => {
    try {
      const agents = await invoke<Agent[]>('list_agents');
      set({ agents });
    } catch (error) {
      console.error('Failed to fetch agents:', error);
    }
  },

  detectAgents: async () => {
    try {
      const agents = await invoke<Agent[]>('detect_agents');
      set({ agents });
    } catch (error) {
      console.error('Failed to detect agents:', error);
    }
  },

  addAgent: async (agent) => {
    try {
      const created = await invoke<Agent>('add_agent', { agent });
      set((state) => ({ agents: [...state.agents, created] }));
    } catch (error) {
      console.error('Failed to add agent:', error);
    }
  },

  removeAgent: async (agentId) => {
    try {
      await invoke('remove_agent', { agent_id: agentId });
      set((state) => ({
        agents: state.agents.filter((a) => a.id !== agentId),
        selectedAgentId:
          state.selectedAgentId === agentId ? null : state.selectedAgentId,
      }));
    } catch (error) {
      console.error('Failed to remove agent:', error);
    }
  },

  setSelectedAgent: (agentId) => set({ selectedAgentId: agentId }),

  setConnectedAgentIds: (ids) => set({ connectedAgentIds: ids }),
}));
