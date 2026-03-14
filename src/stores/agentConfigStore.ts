import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import type { DetectedAgent } from "../lib/acp";

export interface AgentHarnessInfo {
  harness_name: string;
  display_name: string;
  binary_path: string;
  is_available: boolean;
  icon_url: string;
  acp_args: string[];
  models_command: string[] | null;
  models: string[];
  modes: string[];
  modelsLoading: boolean;
  modelsDiscovered: boolean;
}

const DEFAULT_MODES = ["Build", "Plan"];

interface AgentConfigState {
  selectedHarness: string;
  selectedModel: string;
  selectedMode: string;
  availableHarnesses: AgentHarnessInfo[];
  loading: boolean;

  setHarness: (harness: string) => void;
  setModel: (model: string) => void;
  setMode: (mode: string) => void;
  loadAvailableAgents: () => Promise<void>;
  discoverModels: (harnessName: string) => Promise<void>;
}

export const useAgentConfigStore = create<AgentConfigState>((set, get) => ({
  selectedHarness: "claude-code",
  selectedModel: "claude-sonnet-4-6",
  selectedMode: "Build",
  availableHarnesses: [],
  loading: false,

  setHarness: (harness: string) => {
    const state = get();
    const harnessInfo = state.availableHarnesses.find(
      (h) => h.harness_name === harness,
    );

    set({ selectedHarness: harness });

    // Auto-select first model of new harness
    if (harnessInfo && harnessInfo.models.length > 0) {
      set({ selectedModel: harnessInfo.models[0] });
    }

    // Auto-select first mode
    if (harnessInfo && harnessInfo.modes.length > 0) {
      set({ selectedMode: harnessInfo.modes[0] });
    }

    // Trigger model discovery if not yet done and agent has a models command
    if (
      harnessInfo &&
      !harnessInfo.modelsDiscovered &&
      harnessInfo.is_available &&
      harnessInfo.models_command
    ) {
      get().discoverModels(harness);
    }
  },

  setModel: (model: string) => set({ selectedModel: model }),
  setMode: (mode: string) => set({ selectedMode: mode }),

  loadAvailableAgents: async () => {
    set({ loading: true });
    try {
      const detected = await invoke<DetectedAgent[]>("detect_agents");

      const harnesses: AgentHarnessInfo[] = detected.map((agent) => ({
        ...agent,
        models: agent.supported_models,
        modes: [...DEFAULT_MODES],
        modelsLoading: false,
        modelsDiscovered: false,
      }));

      set({ availableHarnesses: harnesses });

      // Auto-select first available harness if current is not available
      const state = get();
      const currentAvailable = harnesses.find(
        (h) => h.harness_name === state.selectedHarness && h.is_available,
      );
      if (!currentAvailable) {
        const firstAvailable = harnesses.find((h) => h.is_available);
        if (firstAvailable) {
          set({
            selectedHarness: firstAvailable.harness_name,
            selectedModel: firstAvailable.models[0] || "",
          });
        }
      }

      // Discover models for the selected harness if it has a models command
      const selected = get().selectedHarness;
      const selectedInfo = harnesses.find(
        (h) => h.harness_name === selected && h.is_available && h.models_command,
      );
      if (selectedInfo) {
        get().discoverModels(selected);
      }
    } catch (err) {
      console.error("Failed to detect agents:", err);
    } finally {
      set({ loading: false });
    }
  },

  discoverModels: async (harnessName: string) => {
    const state = get();
    const harness = state.availableHarnesses.find(
      (h) => h.harness_name === harnessName,
    );
    if (
      !harness ||
      !harness.is_available ||
      !harness.models_command ||
      harness.modelsLoading
    )
      return;

    // Mark as loading
    set({
      availableHarnesses: state.availableHarnesses.map((h) =>
        h.harness_name === harnessName ? { ...h, modelsLoading: true } : h,
      ),
    });

    try {
      // models_command is [binary, ...args] — use binary_path for the binary
      const args = harness.models_command.slice(1);
      const models = await invoke<string[]>("discover_agent_models", {
        binaryPath: harness.binary_path,
        args,
      });

      set((s) => {
        const updated = s.availableHarnesses.map((h) =>
          h.harness_name === harnessName
            ? {
                ...h,
                models: models.length > 0 ? models : h.models,
                modelsLoading: false,
                modelsDiscovered: true,
              }
            : h,
        );

        const newState: Partial<AgentConfigState> = {
          availableHarnesses: updated,
        };
        // Update selected model if we're still on this harness
        if (
          s.selectedHarness === harnessName &&
          models.length > 0 &&
          !models.includes(s.selectedModel)
        ) {
          newState.selectedModel = models[0];
        }

        return newState;
      });
    } catch (err) {
      console.warn(`Model discovery failed for ${harnessName}:`, err);
      set((s) => ({
        availableHarnesses: s.availableHarnesses.map((h) =>
          h.harness_name === harnessName
            ? { ...h, modelsLoading: false, modelsDiscovered: true }
            : h,
        ),
      }));
    }
  },
}));
