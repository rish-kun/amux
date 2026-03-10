import { useEffect, useRef } from "react";
import { useMessageStore } from "../../stores/messageStore";
import { useProjectStore } from "../../stores/projectStore";
import { MessageBubble } from "./MessageBubble";
import { TypingIndicator } from "./TypingIndicator";

export function MessageList() {
  const { messages, isAgentTyping, agentState, currentSessionId, streamingSessionId } = useMessageStore();
  const { activeProject } = useProjectStore();
  const endRef = useRef<HTMLDivElement>(null);

  const showTypingIndicator = isAgentTyping && 
  streamingSessionId !== null && 
  currentSessionId !== null && 
  streamingSessionId === currentSessionId;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, showTypingIndicator]);

  if (messages.length === 0 && !showTypingIndicator) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="text-center">
        <div className="mb-4 text-4xl font-bold text-text-primary">
          CloudCode
        </div>
        {activeProject && (
          <p className="mb-2 text-sm text-text-secondary">
            Project: {activeProject.name}
          </p>
        )}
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
        {messages.map((msg, index) => (
          <MessageBubble key={msg.id} message={msg} index={index} />
        ))}
        {showTypingIndicator && <TypingIndicator state={agentState === "idle" ? undefined : agentState} />}
        <div ref={endRef} />
      </div>
    </div>
  );
}
