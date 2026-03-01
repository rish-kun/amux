import { useState, useRef, useCallback, useEffect } from 'react';
import { ArrowUp, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { VoiceButton } from '@/components/chat/voice-button';
import { cn } from '@/lib/utils';

interface ChatInputProps {
  onSend: (message: string) => void;
  onStop: () => void;
  isStreaming: boolean;
  disabled: boolean;
  placeholder?: string;
}

export function ChatInput({
  onSend,
  onStop,
  isStreaming,
  disabled,
  placeholder = 'Send a message...',
}: ChatInputProps) {
  const [input, setInput] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const adjustHeight = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 200) + 'px';
  }, []);

  useEffect(() => {
    adjustHeight();
  }, [input, adjustHeight]);

  const handleSend = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setInput('');
    // Reset textarea height after clearing
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    });
  }, [input, disabled, onSend]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Voice transcription inserts text at cursor position (or appends)
  const handleTranscription = useCallback((text: string) => {
    setInput((prev) => {
      const textarea = textareaRef.current;
      if (textarea && textarea.selectionStart !== undefined) {
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        // Insert with space padding if needed
        const before = prev.slice(0, start);
        const after = prev.slice(end);
        const needsSpace = before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n');
        return before + (needsSpace ? ' ' : '') + text + after;
      }
      // Fallback: append
      const needsSpace = prev.length > 0 && !prev.endsWith(' ') && !prev.endsWith('\n');
      return prev + (needsSpace ? ' ' : '') + text;
    });
    // Focus the textarea after transcription so user can edit/send
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }, []);

  return (
    <div className="flex items-end gap-2 p-4 border-t bg-background">
      <div className="flex-1 relative">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          rows={1}
          aria-label="Chat message input"
          className={cn(
            'w-full resize-none rounded-xl border bg-muted/50 px-4 py-3 pr-12',
            'text-sm placeholder:text-muted-foreground',
            'focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent',
            'disabled:cursor-not-allowed disabled:opacity-50',
            'max-h-[200px] overflow-y-auto',
          )}
        />
      </div>

      {/* Voice input button */}
      <VoiceButton
        onTranscription={handleTranscription}
        disabled={disabled}
      />

      {/* Send / Stop button */}
      {isStreaming ? (
        <Button
          size="icon"
          variant="destructive"
          onClick={onStop}
          className="rounded-full shrink-0 size-10"
          aria-label="Stop generating"
        >
          <Square className="size-4" />
        </Button>
      ) : (
        <Button
          size="icon"
          onClick={handleSend}
          disabled={!input.trim() || disabled}
          className="rounded-full shrink-0 size-10"
          aria-label="Send message"
        >
          <ArrowUp className="size-4" />
        </Button>
      )}
    </div>
  );
}
