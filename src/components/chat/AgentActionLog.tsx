import { useState, useEffect } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  FileTerminalIcon,
  Search01Icon,
  File01Icon,
  Edit02Icon,
  Wrench01Icon,
  CheckmarkCircle01Icon,
  Loading01Icon,
  CancelCircleIcon,
} from "@hugeicons/core-free-icons";
import { motion } from "motion/react";
import type { IconSvgElement } from "@hugeicons/react";
import type { ActionLogMetadata } from "../../lib/types";

interface AgentActionLogProps {
  metadata: ActionLogMetadata;
  index?: number;
}

function useTypewriter(text: string, speed: number = 15) {
  const [displayedText, setDisplayedText] = useState("");
  const [isTyping, setIsTyping] = useState(false);

  useEffect(() => {
    if (!text) {
      setDisplayedText("");
      setIsTyping(false);
      return;
    }

    let currentIndex = 0;
    setIsTyping(true);
    setDisplayedText("");

    const intervalId = setInterval(() => {
      if (currentIndex < text.length) {
        setDisplayedText(text.slice(0, currentIndex + 1));
        currentIndex++;
      } else {
        setIsTyping(false);
        clearInterval(intervalId);
      }
    }, speed);

    return () => clearInterval(intervalId);
  }, [text, speed]);

  return { displayedText, isTyping };
}

const actionTypeConfig: Record<string, { icon: IconSvgElement; color: string; label: string }> = {
  shell: { icon: FileTerminalIcon, color: "text-emerald-500", label: "Shell" },
  search: { icon: Search01Icon, color: "text-blue-500", label: "Search" },
  read: { icon: File01Icon, color: "text-amber-500", label: "Read" },
  write: { icon: Edit02Icon, color: "text-purple-500", label: "Write" },
  tool: { icon: Wrench01Icon, color: "text-indigo-500", label: "Tool" },
};

const statusConfig: Record<string, { icon: IconSvgElement; color: string; animate?: string }> = {
  thinking: { icon: Loading01Icon, color: "text-text-muted", animate: "animate-pulse" },
  running: { icon: Loading01Icon, color: "text-blue-500", animate: "animate-spin" },
  completed: { icon: CheckmarkCircle01Icon, color: "text-green-500" },
  error: { icon: CancelCircleIcon, color: "text-red-500" },
};

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
}

function formatTimestamp(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function AgentActionLog({ metadata, index = 0 }: AgentActionLogProps) {
  const [expanded, setExpanded] = useState(false);
  const actionConfig = actionTypeConfig[metadata.actionType] || actionTypeConfig.tool;
  const statusCfg = statusConfig[metadata.status] || statusConfig.thinking;

  const shouldTypewrite = metadata.status === "running" || metadata.status === "completed";
  const { displayedText, isTyping } = useTypewriter(
    shouldTypewrite && metadata.output ? metadata.output : "",
    15
  );

  const showOutput = metadata.output && (metadata.status === "completed" || metadata.status === "running");
  const outputText = shouldTypewrite ? displayedText : metadata.output || "";

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut", delay: index * 0.08 }}
      className="my-1 overflow-hidden rounded-lg border border-black/[0.06] dark:border-white/[0.06]"
    >
      <div
        className={`flex items-center gap-2 px-3 py-2 font-mono text-xs transition-colors ${
          expanded ? "bg-surface-secondary" : "bg-surface-primary hover:bg-surface-secondary"
        }`}
      >
        <HugeiconsIcon
          icon={actionConfig.icon}
          size={14}
          className={actionConfig.color}
        />
        <span className="flex-1 truncate text-text-secondary">{metadata.command}</span>
        <HugeiconsIcon
          icon={statusCfg.icon}
          size={14}
          className={`${statusCfg.color} ${statusCfg.animate || ""}`}
        />
        <span className="text-[10px] text-text-muted">
          {metadata.duration ? formatDuration(metadata.duration) : formatTimestamp(metadata.timestamp)}
        </span>
        {showOutput && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="ml-1 text-text-muted hover:text-text-primary transition-colors"
          >
            {expanded ? "−" : "+"}
          </button>
        )}
      </div>

      {showOutput && expanded && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          transition={{ duration: 0.15, ease: "easeOut" }}
          className="overflow-hidden bg-surface-tertiary"
        >
          <div className="max-h-64 overflow-auto px-3 py-2">
            <pre className="whitespace-pre-wrap break-all font-mono text-[11px] text-text-muted">
              {outputText}
              {isTyping && (
                <span className="ml-0.5 inline-block h-3 w-2 animate-pulse bg-text-muted" />
              )}
            </pre>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}