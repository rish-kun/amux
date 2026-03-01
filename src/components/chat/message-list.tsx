import { useRef, useEffect, useState, useCallback } from 'react';
import { ArrowDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MessageBubble, MarkdownContent } from '@/components/chat/message-bubble';
import { PermissionCard } from '@/components/chat/permission-card';
import type { ChatMessage, AcpPermissionRequest } from '@/lib/types';

interface MessageListProps {
  messages: ChatMessage[];
  streamingContent: string;
  isStreaming: boolean;
  pendingPermissions: AcpPermissionRequest[];
  onRespondPermission: (requestId: string, approved: boolean) => void;
}

export function MessageList({
  messages,
  streamingContent,
  isStreaming,
  pendingPermissions,
  onRespondPermission,
}: MessageListProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomSentinelRef = useRef<HTMLDivElement>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const userScrolledUpRef = useRef(false);

  // Observe the bottom sentinel to detect when user scrolls away
  useEffect(() => {
    const sentinel = bottomSentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        const isVisible = entry.isIntersecting;
        setShowScrollButton(!isVisible);
        userScrolledUpRef.current = !isVisible;
      },
      { threshold: 0.1 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  // Auto-scroll to bottom when new messages arrive or streaming updates, but only if user hasn't scrolled up
  useEffect(() => {
    if (!userScrolledUpRef.current) {
      bottomSentinelRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, streamingContent]);

  const scrollToBottom = useCallback(() => {
    userScrolledUpRef.current = false;
    bottomSentinelRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  return (
    <div ref={scrollContainerRef} className="flex-1 overflow-y-auto relative">
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-4">
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}

        {/* Pending permission cards */}
        {pendingPermissions.map((permission) => (
          <PermissionCard
            key={permission.request_id}
            permission={permission}
            onRespond={onRespondPermission}
          />
        ))}

        {/* Streaming partial assistant message */}
        {isStreaming && streamingContent && (
          <div className="flex justify-start">
            <div className="max-w-[85%]">
              <div className="bg-card border rounded-2xl px-4 py-3">
                <div className="prose-sm max-w-none">
                  <MarkdownContent content={streamingContent} />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Streaming indicator */}
        {isStreaming && !streamingContent && (
          <div className="flex justify-start">
            <div className="bg-card border rounded-2xl px-4 py-3">
              <div className="flex items-center gap-2 text-muted-foreground text-sm">
                <Loader2 className="size-4 animate-spin" />
                <span>Thinking...</span>
              </div>
            </div>
          </div>
        )}

        {/* Bottom sentinel for scroll detection */}
        <div ref={bottomSentinelRef} className="h-px" />
      </div>

      {/* Scroll to bottom FAB */}
      {showScrollButton && (
        <div className="sticky bottom-4 flex justify-center pointer-events-none">
          <Button
            size="icon"
            variant="outline"
            onClick={scrollToBottom}
            className="rounded-full shadow-lg pointer-events-auto size-8"
            aria-label="Scroll to bottom"
          >
            <ArrowDown className="size-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
