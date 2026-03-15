import { useState } from "react";
import { motion } from "motion/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Components } from "react-markdown";
import { HugeiconsIcon } from "@hugeicons/react";
import { Copy01Icon, Tick01Icon } from "@hugeicons/core-free-icons";
import type { Message } from "../../lib/types";
import type { ActionLogMetadata, ChecklistMetadata } from "../../lib/types";
import { CodeBlock } from "./CodeBlock";
import { AgentActionLog } from "./AgentActionLog";
import { TaskChecklist } from "./TaskChecklist";

interface MessageBubbleProps {
  message: Message;
  index?: number;
}

const markdownComponents: Components = {
  code({ className, children, ...props }) {
    const match = /language-(\w+)/.exec(className || "");
    const isInline = !match && !className;

    if (isInline) {
      return (
        <code
          className="rounded bg-black/10 px-1 py-0.5 font-mono text-[0.8125rem] dark:bg-white/10"
          {...props}
        >
          {children}
        </code>
      );
    }

    return (
      <CodeBlock
        language={match ? match[1] : ""}
        value={String(children).replace(/\n$/, "")}
      />
    );
  },
  p({ children }) {
    return <p className="mb-2 last:mb-0">{children}</p>;
  },
  ul({ children }) {
    return <ul className="mb-2 ml-4 list-disc last:mb-0">{children}</ul>;
  },
  ol({ children }) {
    return <ol className="mb-2 ml-4 list-decimal last:mb-0">{children}</ol>;
  },
  li({ children }) {
    return <li className="mb-0.5">{children}</li>;
  },
  h1({ children }) {
    return <h1 className="mb-2 text-lg font-bold">{children}</h1>;
  },
  h2({ children }) {
    return <h2 className="mb-2 text-base font-bold">{children}</h2>;
  },
  h3({ children }) {
    return <h3 className="mb-1 text-sm font-bold">{children}</h3>;
  },
  blockquote({ children }) {
    return (
      <blockquote className="mb-2 border-l-2 border-accent/40 pl-3 italic text-text-secondary">
        {children}
      </blockquote>
    );
  },
  a({ href, children }) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-accent underline hover:text-accent-hover"
      >
        {children}
      </a>
    );
  },
  table({ children }) {
    return (
      <div className="mb-2 overflow-x-auto">
        <table className="w-full border-collapse text-sm">{children}</table>
      </div>
    );
  },
  th({ children }) {
    return (
      <th className="border border-black/10 bg-black/5 px-2 py-1 text-left font-medium dark:border-white/10 dark:bg-white/5">
        {children}
      </th>
    );
  },
  td({ children }) {
    return (
      <td className="border border-black/10 px-2 py-1 dark:border-white/10">
        {children}
      </td>
    );
  },
  hr() {
    return <hr className="my-3 border-black/10 dark:border-white/10" />;
  },
};

export function MessageBubble({ message, index: _index }: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";
  const isSystem = message.role === "system";
  const messageType = message.message_type ?? "text";

  const handleCopy = async () => {
    await navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  if (messageType === "action_log") {
    let metadata: ActionLogMetadata | null = null;
    try {
      metadata = message.metadata ? JSON.parse(message.metadata) : null;
    } catch {
      return null;
    }
    if (!metadata) return null;
    return (
      <div className="mb-4">
        <AgentActionLog metadata={metadata} />
      </div>
    );
  }

  if (messageType === "checklist") {
    let metadata: ChecklistMetadata | null = null;
    try {
      metadata = message.metadata ? JSON.parse(message.metadata) : null;
    } catch {
      return null;
    }
    if (!metadata) return null;
    return (
      <div className="mb-4">
        <TaskChecklist metadata={metadata} />
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className={`group mb-4 ${isUser ? "flex justify-end" : "flex justify-start"}`}
    >
      {isUser && (
        <button
          onClick={handleCopy}
          className="mr-1.5 flex-shrink-0 self-center rounded-md p-1 text-text-muted opacity-0 transition-opacity hover:bg-black/5 group-hover:opacity-100 dark:hover:bg-white/10"
          title="Copy message"
        >
          <HugeiconsIcon icon={copied ? Tick01Icon : Copy01Icon} size={14} />
        </button>
      )}
      <div
        className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm ${
          isUser
            ? "bg-accent text-white"
            : isSystem
              ? "bg-surface-tertiary text-text-muted italic"
              : "bg-surface-secondary text-text-primary"
        }`}
      >
        {message.role === "agent" && message.agent_harness && (
          <div className="mb-1.5 flex items-center gap-1.5">
            <span className="rounded bg-black/10 px-1.5 py-0.5 text-[10px] font-medium text-text-muted dark:bg-white/10">
              {message.agent_harness}
            </span>
            {message.model && (
              <span className="text-[10px] text-text-muted">
                {message.model}
              </span>
            )}
          </div>
        )}

        {isUser ? (
          <div className="whitespace-pre-wrap">{message.content}</div>
        ) : (
          <div className="prose-sm max-w-none">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={markdownComponents}
            >
              {message.content}
            </ReactMarkdown>
          </div>
        )}
      </div>
    </motion.div>
  );
}