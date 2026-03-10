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

  return (
    <div className="my-2 overflow-hidden rounded-lg border border-black/10 dark:border-white/10">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center gap-2 bg-black/5 px-3 py-2 text-left transition-colors hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10"
      >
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
      </button>

      {expanded && (
        <div className="bg-surface-primary p-3">
          {/* Arguments */}
          {toolCall.arguments && (
            <div className="mb-2">
              <div className="mb-1 text-xs font-medium text-text-muted">
                Arguments
              </div>
              <pre className="overflow-x-auto rounded bg-black/5 p-2 font-mono text-xs text-text-secondary dark:bg-white/5">
                {JSON.stringify(toolCall.arguments, null, 2)}
              </pre>
            </div>
          )}

          {/* Locations */}
          {toolCall.locations && toolCall.locations.length > 0 && (
            <div className="mb-2">
              <div className="mb-1 text-xs font-medium text-text-muted">
                Files
              </div>
              {toolCall.locations.map((loc, i) => (
                <div
                  key={i}
                  className="rounded bg-black/5 px-2 py-1 font-mono text-xs text-text-secondary dark:bg-white/5"
                >
                  {loc.path}
                </div>
              ))}
            </div>
          )}

          {/* Result */}
          {toolCall.result && (
            <div>
              <div className="mb-1 text-xs font-medium text-text-muted">
                Result
              </div>
              <pre className="overflow-x-auto rounded bg-black/5 p-2 font-mono text-xs text-text-secondary dark:bg-white/5">
                {toolCall.result}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
