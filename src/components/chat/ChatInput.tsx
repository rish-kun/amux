import { HugeiconsIcon } from "@hugeicons/react";
import {
  SentIcon,
  ArrowDown01Icon,
  Add01Icon,
  ViewOffIcon,
  ViewIcon,
  StopIcon,
} from "@hugeicons/core-free-icons";
import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { open } from "@tauri-apps/plugin-dialog";
import { useAgentConfigStore } from "../../stores/agentConfigStore";

interface ChatInputProps {
  onSend: (message: string) => void;
  onCancel?: () => void;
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
  searchable,
  archivedItems,
  onArchive,
  onUnarchive,
}: {
  value: string;
  options: { label: string; iconUrl?: string; disabled?: boolean }[];
  onChange: (v: string) => void;
  iconUrl?: string;
  showIcon?: boolean;
  searchable?: boolean;
  archivedItems?: Set<string>;
  onArchive?: (label: string) => void;
  onUnarchive?: (label: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const showSearch = searchable && options.length > 8;
  const hasArchiveSupport = archivedItems && onArchive && onUnarchive;

  const { filteredVisible, filteredArchived } = useMemo(() => {
    const vis: typeof options = [];
    const arc: typeof options = [];

    for (const opt of options) {
      if (hasArchiveSupport && archivedItems.has(opt.label)) {
        arc.push(opt);
      } else {
        vis.push(opt);
      }
    }

    if (!search) return { filteredVisible: vis, filteredArchived: arc };

    const lower = search.toLowerCase();
    return {
      filteredVisible: vis.filter((o) => o.label.toLowerCase().includes(lower)),
      filteredArchived: arc.filter((o) => o.label.toLowerCase().includes(lower)),
    };
  }, [options, search, archivedItems, hasArchiveSupport]);

  const handleClose = useCallback(() => {
    setOpen(false);
    setSearch("");
  }, []);

  useEffect(() => {
    if (open && showSearch) {
      requestAnimationFrame(() => searchRef.current?.focus());
    }
  }, [open, showSearch]);

  const allFiltered = [...filteredVisible, ...filteredArchived];

  const renderItem = (opt: (typeof options)[0], isArchived: boolean) => (
    <div
      key={opt.label}
      className={`group flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs transition-colors ${
        opt.disabled
          ? "cursor-not-allowed opacity-40"
          : "hover:bg-sidebar-hover"
      } ${isArchived ? "opacity-50" : ""} ${
        opt.label === value
          ? "font-medium text-accent"
          : "text-text-secondary"
      }`}
    >
      <button
        className="flex min-w-0 flex-1 items-center gap-2"
        onClick={() => {
          if (opt.disabled) return;
          onChange(opt.label);
          handleClose();
        }}
      >
        {opt.iconUrl && <HarnessIcon iconUrl={opt.iconUrl} name={opt.label} />}
        <span className="truncate">{opt.label}</span>
        {opt.disabled && (
          <span className="ml-auto shrink-0 text-[10px] text-text-muted">not found</span>
        )}
      </button>
      {hasArchiveSupport && !opt.disabled && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            if (isArchived) {
              onUnarchive(opt.label);
            } else {
              onArchive(opt.label);
            }
          }}
          className="shrink-0 rounded p-0.5 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10"
          title={isArchived ? "Show model" : "Hide model"}
        >
          <HugeiconsIcon
            icon={isArchived ? ViewIcon : ViewOffIcon}
            size={12}
            className="text-text-muted"
          />
        </button>
      )}
    </div>
  );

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
            <div className="fixed inset-0 z-10" onClick={handleClose} />
            <motion.div
              initial={{ opacity: 0, y: 4, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.96 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="absolute bottom-full left-0 z-20 mb-1.5 min-w-[180px] max-h-[280px] flex flex-col overflow-hidden rounded-lg border border-black/10 bg-surface-secondary shadow-md dark:border-white/10"
            >
              {showSearch && (
                <div className="shrink-0 border-b border-black/5 bg-surface-secondary px-2 py-1.5 dark:border-white/5">
                  <input
                    ref={searchRef}
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search..."
                    className="w-full bg-transparent text-xs text-text-primary outline-none placeholder:text-text-muted"
                    onKeyDown={(e) => {
                      if (e.key === "Escape") handleClose();
                      if (e.key === "Enter" && allFiltered.length === 1) {
                        onChange(allFiltered[0].label);
                        handleClose();
                      }
                    }}
                  />
                </div>
              )}
              <div className="overflow-x-hidden overflow-y-auto py-1">
                {allFiltered.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-text-muted">No matches</div>
                ) : (
                  <>
                    {filteredVisible.map((opt) => renderItem(opt, false))}
                    {filteredArchived.length > 0 && (
                      <>
                        <div className="mx-2 my-1 flex items-center gap-2 border-t border-black/5 pt-1.5 dark:border-white/5">
                          <span className="text-[10px] font-medium uppercase tracking-wider text-text-muted">
                            Hidden
                          </span>
                        </div>
                        {filteredArchived.map((opt) => renderItem(opt, true))}
                      </>
                    )}
                  </>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ChatInput({
  onSend,
  onCancel,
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

  const availableHarnesses = useAgentConfigStore((s) => s.availableHarnesses);
  const archivedModels = useAgentConfigStore((s) => s.archivedModels);
  const archiveModel = useAgentConfigStore((s) => s.archiveModel);
  const unarchiveModel = useAgentConfigStore((s) => s.unarchiveModel);
  const harnessInfo = availableHarnesses.find((h) => h.harness_name === harness);

  const models = harnessInfo?.models || [];
  const modes = harnessInfo?.modes || ["Build", "Plan"];

  // Build a Set of archived model labels for the current harness
  const archivedModelLabels = useMemo(() => {
    const set = new Set<string>();
    for (const key of archivedModels) {
      const [h, ...rest] = key.split(":");
      if (h === harness) set.add(rest.join(":"));
    }
    return set;
  }, [archivedModels, harness]);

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
              value={harnessInfo?.display_name || harness}
              options={availableHarnesses.map((h) => ({
                label: h.display_name,
                iconUrl: h.icon_url,
                disabled: !h.is_available,
              }))}
              onChange={(name) => {
                const h = availableHarnesses.find((x) => x.display_name === name);
                if (h && h.is_available) {
                  onHarnessChange(h.harness_name);
                }
              }}
              iconUrl={harnessInfo?.icon_url}
              showIcon
            />
            <InlinePill
              value={model}
              options={models.map((m) => ({ label: m }))}
              onChange={onModelChange}
              searchable
              archivedItems={archivedModelLabels}
              onArchive={(label) => archiveModel(harness, label)}
              onUnarchive={(label) => unarchiveModel(harness, label)}
            />
            <InlinePill
              value={mode}
              options={modes.map((m) => ({ label: m }))}
              onChange={onModeChange}
            />
          </div>
          {disabled && onCancel ? (
            <motion.button
              whileTap={{ scale: 0.9 }}
              whileHover={{ scale: 1.05 }}
              onClick={onCancel}
              className="flex-shrink-0 rounded-lg bg-red-500 p-2 text-white shadow-sm transition-colors hover:bg-red-600"
            >
              <HugeiconsIcon icon={StopIcon} size={16} />
            </motion.button>
          ) : (
            <motion.button
              whileTap={{ scale: 0.9 }}
              whileHover={{ scale: 1.05 }}
              onClick={handleSend}
              disabled={!input.trim() || disabled}
              className="flex-shrink-0 rounded-lg bg-accent p-2 text-white shadow-sm transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-accent"
            >
              <HugeiconsIcon icon={SentIcon} size={16} />
            </motion.button>
          )}
        </div>
      </motion.div>
      <p className="mt-1.5 text-center text-[11px] text-text-muted">
        Shift+Enter for new line
      </p>
    </div>
  );
}
