import { create } from "zustand";

interface AgentConfigState {
  selectedHarness: string;
  selectedModel: string;
  selectedMode: string;

  setHarness: (harness: string) => void;
  setModel: (model: string) => void;
  setMode: (mode: string) => void;
}

export const useAgentConfigStore = create<AgentConfigState>((set) => ({
  selectedHarness: "claude-code",
  selectedModel: "claude-sonnet-4-6",
  selectedMode: "Build",

  setHarness: (harness: string) => set({ selectedHarness: harness }),
  setModel: (model: string) => set({ selectedModel: model }),
  setMode: (mode: string) => set({ selectedMode: mode }),
}));
