import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  Wrench01Icon,
  CheckmarkCircle01Icon,
  Loading01Icon,
  Clock01Icon,
  CancelCircleIcon,
} from "@hugeicons/core-free-icons";
import { motion, AnimatePresence } from "motion/react";
import type { IconSvgElement } from "@hugeicons/react";

export interface ToolCallData {
  toolCallId: string;
  title: string;
  kind: string;
  status: "pending" | "running" | "completed" | "error";
  arguments?: Record<string, unknown>;
  result?: string;
  locations?: { path: string }[];
}

interface ToolCallCardProps {
  toolCall: ToolCallData;
}

const statusConfig: Record<string, { icon: IconSvgElement; color: string; label: string }> = {
  pending: { icon: Clock01Icon, color: "text-yellow-500", label: "Pending" },
  running: { icon: Loading01Icon, color: "text-blue-500", label: "Running" },
  completed: {
    icon: CheckmarkCircle01Icon,
    color: "text-green-500",
    label: "Completed",
  },
  error: { icon: CancelCircleIcon, color: "text-red-500", label: "Error" },
};

export function ToolCallCard({ toolCall }: ToolCallCardProps) {
  const [expanded, setExpanded] = useState(false);
  const config = statusConfig[toolCall.status];

  const handleToggle = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("pre") || target.closest("code") || window.getSelection()?.toString()) {
      return;
    }
    setExpanded(!expanded);
  };

  return (
    <div
      onClick={handleToggle}
      className="my-2 cursor-pointer overflow-hidden rounded-lg border border-black/[0.08] transition-colors hover:border-black/[0.15] dark:border-white/[0.08] dark:hover:border-white/[0.15]"
    >
      <div className="flex w-full items-center gap-2 bg-black/[0.03] px-3 py-2 text-left transition-colors hover:bg-black/[0.06] dark:bg-white/[0.04] dark:hover:bg-white/[0.07]">
        {expanded ? <HugeiconsIcon icon={ArrowDown01Icon} size={14} /> : <HugeiconsIcon icon={ArrowRight01Icon} size={14} />}
        <HugeiconsIcon icon={Wrench01Icon} size={14} className="text-text-muted" />
        <span className="flex-1 truncate text-xs font-medium text-text-secondary">
          {toolCall.title}
        </span>
        <HugeiconsIcon
          icon={config.icon}
          size={14}
          className={`${config.color} ${toolCall.status === "running" ? "animate-spin" : ""}`}
        />
        <span className={`text-xs ${config.color}`}>{config.label}</span>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="bg-surface-primary p-3">
              {toolCall.arguments && (
                <div className="mb-2">
                  <div className="mb-1 text-xs font-medium text-text-muted">
                    Arguments
                  </div>
                  <pre className="overflow-x-auto rounded bg-black/[0.04] p-2 font-mono text-xs text-text-secondary dark:bg-white/[0.04]">
                    {JSON.stringify(toolCall.arguments, null, 2)}
                  </pre>
                </div>
              )}

              {toolCall.locations && toolCall.locations.length > 0 && (
                <div className="mb-2">
                  <div className="mb-1 text-xs font-medium text-text-muted">
                    Files
                  </div>
                  {toolCall.locations.map((loc, i) => (
                    <div
                      key={i}
                      className="rounded bg-black/[0.04] px-2 py-1 font-mono text-xs text-text-secondary dark:bg-white/[0.04]"
                    >
                      {loc.path}
                    </div>
                  ))}
                </div>
              )}

              {toolCall.result && (
                <div>
                  <div className="mb-1 text-xs font-medium text-text-muted">
                    Result
                  </div>
                  <pre className="overflow-x-auto rounded bg-black/[0.04] p-2 font-mono text-xs text-text-secondary dark:bg-white/[0.04]">
                    {toolCall.result}
                  </pre>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
