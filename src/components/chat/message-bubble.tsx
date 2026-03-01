import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { ChevronDown, ChevronRight, Copy, Check, Wrench, ArrowRightLeft } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { ChatMessage } from '@/lib/types';

interface MessageBubbleProps {
  message: ChatMessage;
}

function formatTimestamp(isoString: string | null): string {
  if (!isoString) return '';
  try {
    const date = new Date(isoString);
    return date.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      onClick={handleCopy}
      className="hover:text-white transition-colors flex items-center gap-1"
    >
      {copied ? (
        <>
          <Check className="size-3" />
          <span>Copied</span>
        </>
      ) : (
        <>
          <Copy className="size-3" />
          <span>Copy</span>
        </>
      )}
    </button>
  );
}

function MarkdownContent({ content }: { content: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeHighlight]}
      components={{
        code({ className, children, ...props }) {
          const match = /language-(\w+)/.exec(className || '');
          const codeString = String(children).replace(/\n$/, '');

          if (!match) {
            return (
              <code
                className="bg-muted px-1.5 py-0.5 rounded text-sm font-mono"
                {...props}
              >
                {children}
              </code>
            );
          }

          return (
            <div className="relative group my-3">
              <div className="flex items-center justify-between bg-zinc-800 text-zinc-400 px-4 py-1.5 text-xs rounded-t-lg">
                <span>{match[1]}</span>
                <CopyButton text={codeString} />
              </div>
              <pre className="bg-zinc-900 text-zinc-100 p-4 rounded-b-lg overflow-x-auto text-sm">
                <code className={className} {...props}>
                  {children}
                </code>
              </pre>
            </div>
          );
        },
        p: ({ children }) => (
          <p className="mb-3 last:mb-0 leading-relaxed">{children}</p>
        ),
        ul: ({ children }) => (
          <ul className="list-disc pl-6 mb-3 space-y-1">{children}</ul>
        ),
        ol: ({ children }) => (
          <ol className="list-decimal pl-6 mb-3 space-y-1">{children}</ol>
        ),
        h1: ({ children }) => (
          <h1 className="text-xl font-bold mb-2 mt-4">{children}</h1>
        ),
        h2: ({ children }) => (
          <h2 className="text-lg font-semibold mb-2 mt-3">{children}</h2>
        ),
        h3: ({ children }) => (
          <h3 className="text-base font-semibold mb-1 mt-2">{children}</h3>
        ),
        blockquote: ({ children }) => (
          <blockquote className="border-l-4 border-muted-foreground/30 pl-4 italic text-muted-foreground">
            {children}
          </blockquote>
        ),
        table: ({ children }) => (
          <div className="overflow-x-auto my-3">
            <table className="min-w-full divide-y divide-border text-sm">
              {children}
            </table>
          </div>
        ),
        th: ({ children }) => (
          <th className="px-3 py-2 text-left font-semibold bg-muted">
            {children}
          </th>
        ),
        td: ({ children }) => (
          <td className="px-3 py-2 border-t border-border">{children}</td>
        ),
      }}
    >
      {content}
    </ReactMarkdown>
  );
}

function UserBubble({ message }: { message: ChatMessage }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[80%]">
        <div className="bg-primary text-primary-foreground rounded-2xl px-4 py-2.5 whitespace-pre-wrap break-words">
          {message.content}
        </div>
        <div className="text-xs text-muted-foreground mt-1 text-right">
          {formatTimestamp(message.created_at)}
        </div>
      </div>
    </div>
  );
}

function AssistantBubble({ message }: { message: ChatMessage }) {
  return (
    <div className="flex justify-start">
      <div className="max-w-[85%]">
        <div className="bg-card border rounded-2xl px-4 py-3">
          <div className="prose-sm max-w-none">
            <MarkdownContent content={message.content} />
          </div>
        </div>
        <div className="flex items-center gap-2 mt-1">
          <span className="text-xs text-muted-foreground">
            {formatTimestamp(message.created_at)}
          </span>
          {message.model && (
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
              {message.model}
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
}

function ToolBubble({ message }: { message: ChatMessage }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] w-full">
        <div className="border rounded-xl overflow-hidden bg-card">
          <button
            onClick={() => setExpanded((prev) => !prev)}
            className="flex items-center gap-2 w-full px-3 py-2 text-left hover:bg-muted/50 transition-colors"
          >
            <Wrench className="size-3.5 text-muted-foreground shrink-0" />
            {message.tool_name && (
              <Badge variant="outline" className="text-xs">
                {message.tool_name}
              </Badge>
            )}
            {message.tool_kind && (
              <Badge variant="secondary" className="text-xs">
                {message.tool_kind}
              </Badge>
            )}
            <span className="flex-1" />
            {expanded ? (
              <ChevronDown className="size-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="size-4 text-muted-foreground" />
            )}
          </button>
          {expanded && (
            <div className="border-t px-3 py-2">
              <pre className="text-xs font-mono bg-muted/50 rounded-lg p-3 overflow-x-auto whitespace-pre-wrap break-words">
                {message.content}
              </pre>
            </div>
          )}
        </div>
        <div className="text-xs text-muted-foreground mt-1">
          {formatTimestamp(message.created_at)}
        </div>
      </div>
    </div>
  );
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const role = message.role;

  if (role === 'system') {
    return (
      <div className="flex items-center gap-3 py-2 px-4">
        <div className="flex-1 h-px bg-border" />
        <span className="text-xs text-muted-foreground flex items-center gap-1.5">
          <ArrowRightLeft className="size-3" />
          {message.content}
        </span>
        <div className="flex-1 h-px bg-border" />
      </div>
    );
  }

  if (role === 'user') {
    return <UserBubble message={message} />;
  }

  if (role === 'tool') {
    return <ToolBubble message={message} />;
  }

  // Default: assistant or any other role
  return <AssistantBubble message={message} />;
}

export { MarkdownContent };
