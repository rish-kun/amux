export function TypingIndicator() {
  return (
    <div className="mb-4 flex justify-start">
      <div className="rounded-2xl bg-surface-secondary px-4 py-3">
        <div className="flex gap-1">
          <span className="h-2 w-2 animate-bounce rounded-full bg-text-muted [animation-delay:0ms]" />
          <span className="h-2 w-2 animate-bounce rounded-full bg-text-muted [animation-delay:150ms]" />
          <span className="h-2 w-2 animate-bounce rounded-full bg-text-muted [animation-delay:300ms]" />
        </div>
      </div>
    </div>
  );
}
