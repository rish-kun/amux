interface TypingIndicatorProps {
  state?: "thinking" | "exploring" | "working" | "starting";
}

const stateLabels: Record<"thinking" | "exploring" | "working" | "starting", string> = {
  starting: "Starting agent...",
  thinking: "Thinking...",
  exploring: "Exploring...",
  working: "Working...",
};

export function TypingIndicator({ state = "thinking" }: TypingIndicatorProps) {
  const label = stateLabels[state];

  return (
    <div className="mb-4 flex justify-start">
      <div className="rounded-2xl bg-surface-secondary px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex gap-1">
            <span className="h-2 w-2 animate-bounce rounded-full bg-text-muted [animation-delay:0ms]" />
            <span className="h-2 w-2 animate-bounce rounded-full bg-text-muted [animation-delay:150ms]" />
            <span className="h-2 w-2 animate-bounce rounded-full bg-text-muted [animation-delay:300ms]" />
          </div>
          <span className="text-xs text-text-muted animate-pulse">{label}</span>
        </div>
      </div>
    </div>
  );
}