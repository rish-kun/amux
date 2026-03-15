import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { useState } from "react";

// Hardcoded for now — will be populated dynamically from agent detection in Phase 4
const HARNESSES = [
  { id: "claude-code", name: "Claude Code" },
  { id: "codex-cli", name: "Codex CLI" },
  { id: "copilot-cli", name: "Copilot CLI" },
  { id: "opencode", name: "OpenCode" },
  { id: "goose", name: "Goose" },
  { id: "aider", name: "Aider" },
];

const MODELS: Record<string, string[]> = {
  "claude-code": ["claude-sonnet-4-6", "claude-opus-4-6", "claude-haiku-4-5"],
  "codex-cli": ["gpt-4.1", "gpt-4.1-mini", "o3", "o4-mini"],
  "copilot-cli": ["gpt-4.1"],
  opencode: ["claude-sonnet-4-6", "gpt-4.1"],
  goose: ["claude-sonnet-4-6", "gpt-4.1"],
  aider: ["claude-sonnet-4-6", "gpt-4.1", "deepseek-chat"],
};

const MODES = ["Build", "Plan"];

interface AgentConfigBarProps {
  harness: string;
  model: string;
  mode: string;
  onHarnessChange: (h: string) => void;
  onModelChange: (m: string) => void;
  onModeChange: (m: string) => void;
}

function Dropdown({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 rounded-md bg-surface-tertiary px-2 py-1 text-xs text-text-secondary transition-colors hover:bg-surface-tertiary/80"
      >
        <span className="text-text-muted">{label}:</span>
        <span className="font-medium">{value}</span>
        <HugeiconsIcon icon={ArrowDown01Icon} size={12} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute bottom-full left-0 z-20 mb-1 min-w-[160px] rounded-lg border border-black/10 bg-surface-primary py-1 shadow-lg dark:border-white/10">
            {options.map((opt) => (
              <button
                key={opt}
                onClick={() => {
                  onChange(opt);
                  setOpen(false);
                }}
                className={`flex w-full items-center px-3 py-1.5 text-left text-xs transition-colors hover:bg-sidebar-hover ${
                  opt === value
                    ? "font-medium text-accent"
                    : "text-text-secondary"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function AgentConfigBar({
  harness,
  model,
  mode,
  onHarnessChange,
  onModelChange,
  onModeChange,
}: AgentConfigBarProps) {
  const harnessObj = HARNESSES.find((h) => h.id === harness);
  const availableModels = MODELS[harness] || [];

  return (
    <div className="flex items-center gap-2 border-t border-black/5 px-4 py-2 dark:border-white/5">
      <Dropdown
        label="Agent"
        value={harnessObj?.name || harness}
        options={HARNESSES.map((h) => h.name)}
        onChange={(name) => {
          const h = HARNESSES.find((x) => x.name === name);
          if (h) {
            onHarnessChange(h.id);
            const models = MODELS[h.id] || [];
            if (models.length > 0) onModelChange(models[0]);
          }
        }}
      />
      <Dropdown
        label="Model"
        value={model}
        options={availableModels}
        onChange={onModelChange}
      />
      <Dropdown
        label="Mode"
        value={mode}
        options={MODES}
        onChange={onModeChange}
      />
    </div>
  );
}
