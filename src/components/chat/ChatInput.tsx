import { HugeiconsIcon } from "@hugeicons/react";
import { SentIcon, ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { useState, useRef, useEffect } from "react";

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

interface ChatInputProps {
  onSend: (message: string) => void;
  disabled?: boolean;
  harness: string;
  model: string;
  mode: string;
  onHarnessChange: (h: string) => void;
  onModelChange: (m: string) => void;
  onModeChange: (m: string) => void;
}

function InlinePill({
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
        className="flex items-center gap-1 rounded-md bg-black/[0.04] px-2 py-0.5 text-[11px] text-text-secondary transition-colors hover:bg-black/[0.08] dark:bg-white/[0.06] dark:hover:bg-white/[0.1]"
      >
        <span className="text-text-muted">{label}</span>
        <span className="font-medium">{value}</span>
        <HugeiconsIcon icon={ArrowDown01Icon} size={10} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute bottom-full left-0 z-20 mb-1 min-w-[160px] rounded-lg border border-black/10 bg-white/90 py-1 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-surface-secondary/90">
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

export function ChatInput({
  onSend,
  disabled,
  harness,
  model,
  mode,
  onHarnessChange,
  onModelChange,
  onModeChange,
}: ChatInputProps) {
  const [input, setInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const harnessObj = HARNESSES.find((h) => h.id === harness);
  const availableModels = MODELS[harness] || [];

  // Auto-resize textarea
  useEffect(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
    }
  }, [input]);

  const handleSend = () => {
    if (!input.trim() || disabled) return;
    onSend(input.trim());
    setInput("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="px-4 pb-4">
      <div className="overflow-hidden rounded-2xl border border-black/[0.06] bg-white/60 shadow-sm backdrop-blur-2xl transition-colors focus-within:border-accent/20 focus-within:shadow-[0_0_0_1px_rgba(99,102,241,0.1)] dark:border-white/[0.06] dark:bg-white/[0.04]">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Send a message..."
          rows={1}
          disabled={disabled}
          className="max-h-[200px] min-h-[24px] w-full resize-none bg-transparent px-4 pt-3 pb-2 text-sm text-text-primary outline-none placeholder:text-text-muted disabled:opacity-50"
        />
        <div className="flex items-center justify-between px-3 pb-2.5">
          <div className="flex items-center gap-1.5">
            <InlinePill
              label=""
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
            <InlinePill
              label=""
              value={model}
              options={availableModels}
              onChange={onModelChange}
            />
            <InlinePill
              label=""
              value={mode}
              options={MODES}
              onChange={onModeChange}
            />
          </div>
          <button
            onClick={handleSend}
            disabled={!input.trim() || disabled}
            className="flex-shrink-0 rounded-lg bg-accent p-1.5 text-white transition-colors hover:bg-accent-hover disabled:opacity-40 disabled:hover:bg-accent"
          >
            <HugeiconsIcon icon={SentIcon} size={14} />
          </button>
        </div>
      </div>
      <p className="mt-1.5 text-center text-[11px] text-text-muted">
        ⌘+Enter to send
      </p>
    </div>
  );
}
