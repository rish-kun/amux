import { useEffect, useRef } from "react";
import { useMessageStore } from "../../stores/messageStore";
import { MessageBubble } from "./MessageBubble";
import { TypingIndicator } from "./TypingIndicator";

export function MessageList() {
  const { messages, isAgentTyping } = useMessageStore();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isAgentTyping]);

  if (messages.length === 0 && !isAgentTyping) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="text-center">
          <div className="mb-4 text-4xl font-bold text-text-primary">
            CloudCode
          </div>
          <p className="text-sm text-text-muted">
            Send a message to start a conversation
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4">
      <div className="mx-auto w-full max-w-3xl py-4">
        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}
        {isAgentTyping && <TypingIndicator />}
        <div ref={endRef} />
      </div>
    </div>
  );
}
