import { HugeiconsIcon } from "@hugeicons/react";
import { SentIcon, ArrowDown01Icon, Add01Icon } from "@hugeicons/core-free-icons";
import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { open } from "@tauri-apps/plugin-dialog";

// Hardcoded for now — will be populated dynamically from agent detection in Phase 4
// iconUrl would be provided by the backend, which queries them from a web url in json format
const HARNESSES = [
  { id: "claude-code", name: "Claude Code", iconUrl: "https://cdn.simpleicons.org/anthropic" },
  { id: "codex-cli", name: "Codex CLI", iconUrl: "https://cdn.simpleicons.org/openai" },
  { id: "copilot-cli", name: "Copilot CLI", iconUrl: "https://cdn.simpleicons.org/githubcopilot" },
  { id: "opencode", name: "OpenCode", iconUrl: "https://cdn.simpleicons.org/opensourceinitiative" },
  { id: "goose", name: "Goose", iconUrl: "https://cdn.simpleicons.org/goland" },
  { id: "aider", name: "Aider", iconUrl: "https://cdn.simpleicons.org/aider" },
];

const MODELS: Record<string, string[]> = {
  "claude-code": ["claude-sonnet-4-6", "claude-opus-4-6", "claude-haiku-4-5"],
  "codex-cli": ["gpt-4.1", "gpt-4.1-mini", "o3", "o4-mini"],
  "copilot-cli": ["gpt-4.1"],
  "opencode": ["claude-sonnet-4-6", "gpt-4.1"],
  "goose": ["claude-sonnet-4-6", "gpt-4.1"],
  "aider": ["claude-sonnet-4-6", "gpt-4.1", "deepseek-chat"],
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

function HarnessIcon({ iconUrl, name }: { iconUrl?: string; name: string }) {
  const [failed, setFailed] = useState(false);

  if (!iconUrl || failed) {
    return (
      <span className="flex h-3.5 w-3.5 items-center justify-center rounded bg-accent/20 text-[8px] font-bold text-accent">
        {name.charAt(0)}
      </span>
    );
  }

  return (
    <img
      src={iconUrl}
      alt=""
      className="h-3.5 w-3.5 rounded object-contain dark:invert"
      onError={() => setFailed(true)}
    />
  );
}

function InlinePill({
  value,
  options,
  onChange,
  iconUrl,
  showIcon,
}: {
  value: string;
  options: { label: string; iconUrl?: string }[];
  onChange: (v: string) => void;
  iconUrl?: string;
  showIcon?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <motion.button
        whileTap={{ scale: 0.97 }}
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] text-text-secondary transition-colors hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14]"
      >
        {showIcon && iconUrl && <HarnessIcon iconUrl={iconUrl} name={value} />}
        <span className="font-medium">{value}</span>
        <HugeiconsIcon icon={ArrowDown01Icon} size={10} />
      </motion.button>

      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: 4, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.96 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="absolute bottom-full left-0 z-20 mb-1.5 min-w-[180px] overflow-hidden rounded-lg border border-black/10 bg-surface-secondary py-1 shadow-md dark:border-white/10"
            >
              {options.map((opt) => (
                <motion.button
                  key={opt.label}
                  whileHover={{ x: 2 }}
                  transition={{ duration: 0.1 }}
                  onClick={() => {
                    onChange(opt.label);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs transition-colors hover:bg-sidebar-hover ${
                    opt.label === value
                      ? "font-medium text-accent"
                      : "text-text-secondary"
                  }`}
                >
                  {opt.iconUrl && <HarnessIcon iconUrl={opt.iconUrl} name={opt.label} />}
                  {opt.label}
                </motion.button>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>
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

  const handleAttach = async () => {
    const selected = await open({
      multiple: true,
      title: "Attach files",
    });
    if (selected) {
      // File handling will be implemented when backend is ready
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="px-4 pb-4">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="rounded-2xl border border-black/[0.12] bg-white/70 shadow-sm backdrop-blur-2xl transition-[border-color,box-shadow] focus-within:border-accent/40 focus-within:shadow-[0_0_0_2px_rgba(99,102,241,0.12)] dark:border-white/[0.1] dark:bg-white/[0.06] dark:focus-within:border-accent/30"
      >
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Send a message..."
          rows={1}
          disabled={disabled}
          className="max-h-[200px] min-h-[24px] w-full resize-none bg-transparent px-4 pt-3 pb-2 text-[13.5px] leading-relaxed text-text-primary outline-none placeholder:text-text-muted disabled:opacity-50"
        />
        <div className="flex items-center justify-between px-3 pb-2.5">
          <div className="flex items-center gap-1.5">
            <motion.button
              whileTap={{ scale: 0.97 }}
              whileHover={{ scale: 1.05 }}
              onClick={handleAttach}
              className="flex items-center justify-center rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] text-text-secondary transition-colors hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14]"
            >
              <HugeiconsIcon icon={Add01Icon} size={12} />
            </motion.button>
            <InlinePill
              value={harnessObj?.name || harness}
              options={HARNESSES.map((h) => ({ label: h.name, iconUrl: h.iconUrl }))}
              onChange={(name) => {
                const h = HARNESSES.find((x) => x.name === name);
                if (h) {
                  onHarnessChange(h.id);
                  const models = MODELS[h.id] || [];
                  if (models.length > 0) onModelChange(models[0]);
                }
              }}
              iconUrl={harnessObj?.iconUrl}
              showIcon
            />
            <InlinePill
              value={model}
              options={availableModels.map((m) => ({ label: m }))}
              onChange={onModelChange}
            />
            <InlinePill
              value={mode}
              options={MODES.map((m) => ({ label: m }))}
              onChange={onModeChange}
            />
          </div>
          <motion.button
            whileTap={{ scale: 0.9 }}
            whileHover={{ scale: 1.05 }}
            onClick={handleSend}
            disabled={!input.trim() || disabled}
            className="flex-shrink-0 rounded-lg bg-accent p-2 text-white shadow-sm transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-accent"
          >
            <HugeiconsIcon icon={SentIcon} size={16} />
          </motion.button>
        </div>
      </motion.div>
      <p className="mt-1.5 text-center text-[11px] text-text-muted">
        Shift+Enter for new line
      </p>
    </div>
  );
}
