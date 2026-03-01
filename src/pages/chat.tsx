import { useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { listen } from '@tauri-apps/api/event';
import { MessageSquare, Bot } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { MessageList } from '@/components/chat/message-list';
import { ChatInput } from '@/components/chat/chat-input';
import { useChatStore } from '@/stores/chat-store';
import { useAgentsStore } from '@/stores/agents-store';
import { useProjectsStore } from '@/stores/projects-store';
import { toast } from '@/lib/toast';
import {
  sendPrompt,
  connectAgent,
  cancelPrompt,
  respondToPermission,
  connectedAgents as getConnectedAgents,
} from '@/lib/commands';
import type { ChatMessage, AcpPermissionRequest } from '@/lib/types';

export default function ChatPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  // Chat store
  const sessions = useChatStore((s) => s.sessions);
  const messages = useChatStore((s) => s.messages);
  const streamingContent = useChatStore((s) => s.streamingContent);
  const isStreamingMap = useChatStore((s) => s.isStreaming);
  const pendingPermissions = useChatStore((s) => s.pendingPermissions);
  const setActiveSession = useChatStore((s) => s.setActiveSession);
  const fetchMessages = useChatStore((s) => s.fetchMessages);
  const createSession = useChatStore((s) => s.createSession);
  const appendMessage = useChatStore((s) => s.appendMessage);
  const updateStreamingContent = useChatStore((s) => s.updateStreamingContent);
  const setIsStreaming = useChatStore((s) => s.setIsStreaming);
  const addPermission = useChatStore((s) => s.addPermission);
  const resolvePermission = useChatStore((s) => s.resolvePermission);
  const clearStreaming = useChatStore((s) => s.clearStreaming);

  // Agent and project stores
  const agents = useAgentsStore((s) => s.agents);
  const selectedAgentId = useAgentsStore((s) => s.selectedAgentId);
  const activeProjectId = useProjectsStore((s) => s.activeProjectId);
  const projects = useProjectsStore((s) => s.projects);

  const session = sessionId ? sessions[sessionId] : null;
  const sessionMessages = sessionId ? messages[sessionId] ?? [] : [];
  const currentStreamingContent = sessionId ? streamingContent[sessionId] ?? '' : '';
  const isStreaming = sessionId ? isStreamingMap[sessionId] ?? false : false;
  const sessionPermissions = pendingPermissions.filter((p) => p.session_id === sessionId);

  const agent = session ? agents.find((a) => a.id === session.agent_id) : null;
  const activeAgent = selectedAgentId ? agents.find((a) => a.id === selectedAgentId) : agents[0];
  const activeProject = activeProjectId ? projects.find((p) => p.id === activeProjectId) : null;

  // Streaming content accumulation buffer
  const streamingBufferRef = useRef<Record<string, string>>({});

  // Set active session and fetch messages
  useEffect(() => {
    if (sessionId) {
      setActiveSession(sessionId);
      fetchMessages(sessionId);
    } else {
      setActiveSession(null);
    }
  }, [sessionId, setActiveSession, fetchMessages]);

  // Tauri event listeners (using backend event names)
  useEffect(() => {
    const unlisten: Array<() => void> = [];

    // Message chunks from agent (streaming)
    listen<{ session_id: string; content: string; is_complete: boolean }>(
      'agent:message_chunk',
      (event) => {
        const { session_id, content } = event.payload;
        const current = streamingBufferRef.current[session_id] ?? '';
        const updated = current + content;
        streamingBufferRef.current[session_id] = updated;
        updateStreamingContent(session_id, updated);
        setIsStreaming(session_id, true);
      },
    ).then((fn) => unlisten.push(fn));

    // User message stored in DB (append to local messages)
    listen<ChatMessage>(
      'agent:user_message_stored',
      (event) => {
        const msg = event.payload;
        appendMessage(msg.session_id, msg);
      },
    ).then((fn) => unlisten.push(fn));

    // Assistant message complete (stored in DB, append to local messages)
    listen<{ session_id: string; message: ChatMessage }>(
      'agent:message_complete',
      (event) => {
        const { session_id, message } = event.payload;
        appendMessage(session_id, message);
        delete streamingBufferRef.current[session_id];
        clearStreaming(session_id);
      },
    ).then((fn) => unlisten.push(fn));

    // Prompt complete (agent done responding)
    listen<{ session_id: string; status: string }>(
      'agent:prompt_complete',
      (event) => {
        const { session_id } = event.payload;
        delete streamingBufferRef.current[session_id];
        clearStreaming(session_id);
      },
    ).then((fn) => unlisten.push(fn));

    // Prompt error
    listen<{ session_id: string; error: string }>(
      'agent:prompt_error',
      (event) => {
        const { session_id, error } = event.payload;
        console.error('Prompt error:', error);
        toast.error(`Agent error: ${error}`);
        delete streamingBufferRef.current[session_id];
        clearStreaming(session_id);
      },
    ).then((fn) => unlisten.push(fn));

    // Permission request from agent
    listen<AcpPermissionRequest>(
      'agent:permission_request',
      (event) => {
        addPermission(event.payload);
      },
    ).then((fn) => unlisten.push(fn));

    // Agent switched mid-conversation
    listen<{ session_id: string; old_agent_id: string; new_agent_id: string; message: ChatMessage }>(
      'agent:switched',
      (event) => {
        const { session_id, message } = event.payload;
        appendMessage(session_id, message);
      },
    ).then((fn) => unlisten.push(fn));

    // Agent disconnected / crashed — offer reconnect
    listen<{ agent_id: string; reason: string }>(
      'agent:disconnected',
      (event) => {
        const { agent_id, reason } = event.payload;
        const agentName = agents.find((a) => a.id === agent_id)?.display_name ?? agent_id;
        toast.action(
          `${agentName} disconnected: ${reason}`,
          'Reconnect',
          async () => {
            const projectPath = activeProject?.path;
            if (projectPath) {
              try {
                await connectAgent(agent_id, projectPath);
                toast.success(`Reconnected to ${agentName}`);
              } catch (err) {
                toast.error(`Failed to reconnect: ${err}`);
              }
            }
          },
          { duration: 15000 },
        );
      },
    ).then((fn) => unlisten.push(fn));

    return () => {
      unlisten.forEach((fn) => fn());
    };
  }, [
    updateStreamingContent,
    setIsStreaming,
    appendMessage,
    clearStreaming,
    addPermission,
    agents,
    activeProject,
  ]);

  // Ensure agent is connected before sending
  const ensureConnected = useCallback(async (agentId: string, projectPath: string): Promise<boolean> => {
    try {
      const connected = await getConnectedAgents();
      if (connected.includes(agentId)) return true;

      await connectAgent(agentId, projectPath);
      return true;
    } catch (err) {
      console.error('Failed to connect agent:', err);
      toast.error(`Failed to connect agent: ${err}`);
      return false;
    }
  }, []);

  // Send message handler
  const handleSend = useCallback(
    async (message: string) => {
      const agentId = session?.agent_id ?? activeAgent?.id;
      if (!agentId) {
        console.error('No agent selected');
        return;
      }

      const projectPath = activeProject?.path;
      if (!projectPath) {
        console.error('No active project path');
        return;
      }

      if (sessionId) {
        // Existing session
        try {
          const connected = await ensureConnected(agentId, projectPath);
          if (!connected) return;

          setIsStreaming(sessionId, true);
          await sendPrompt(agentId, sessionId, message);
        } catch (err) {
          console.error('Failed to send prompt:', err);
          setIsStreaming(sessionId, false);
        }
      } else {
        // No session yet — auto-create one
        if (!activeProjectId) {
          console.error('No active project');
          return;
        }
        try {
          const connected = await ensureConnected(agentId, projectPath);
          if (!connected) return;

          const newSession = await createSession(activeProjectId, agentId, message.slice(0, 80));
          if (newSession) {
            navigate(`/chat/${newSession.id}`);
            setIsStreaming(newSession.id, true);
            await sendPrompt(agentId, newSession.id, message);
          }
        } catch (err) {
          console.error('Failed to create session:', err);
        }
      }
    },
    [sessionId, session, activeAgent, activeProject, activeProjectId, agents, createSession, navigate, setIsStreaming, ensureConnected],
  );

  // Stop handler
  const handleStop = useCallback(async () => {
    if (!sessionId) return;
    const agentId = session?.agent_id ?? activeAgent?.id;
    if (!agentId) return;
    try {
      await cancelPrompt(agentId, sessionId);
    } catch (err) {
      console.error('Failed to cancel prompt:', err);
    }
    clearStreaming(sessionId);
  }, [sessionId, session, activeAgent, clearStreaming]);

  // Permission response handler
  const handleRespondPermission = useCallback(
    async (requestId: string, approved: boolean) => {
      const agentId = session?.agent_id ?? activeAgent?.id;
      if (!agentId) return;
      try {
        await respondToPermission(agentId, requestId, approved);
        resolvePermission(requestId);
      } catch (err) {
        console.error('Failed to respond to permission:', err);
      }
    },
    [session, activeAgent, resolvePermission],
  );

  // Empty state
  if (!sessionId) {
    return (
      <div className="flex flex-col h-full">
        <div className="flex-1 flex flex-col items-center justify-center text-center px-4">
          <div className="rounded-full bg-muted p-4 mb-4">
            <MessageSquare className="size-8 text-muted-foreground" />
          </div>
          <h2 className="text-lg font-semibold mb-1">Start a new chat</h2>
          <p className="text-sm text-muted-foreground max-w-sm">
            Send a message to begin a conversation with your coding agent.
            Select a project and agent from the sidebar to get started.
          </p>
        </div>
        <ChatInput
          onSend={handleSend}
          onStop={handleStop}
          isStreaming={false}
          disabled={!activeProjectId || agents.length === 0}
          placeholder={
            !activeProjectId
              ? 'Select a project first...'
              : agents.length === 0
                ? 'No agents available...'
                : 'Send a message to start a new chat...'
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-4 py-2 border-b bg-background shrink-0 min-h-[44px]">
        <h1 className="text-sm font-medium truncate">
          {session?.title ?? 'Chat'}
        </h1>
        {agent && (
          <Badge variant="secondary" className="text-xs shrink-0">
            <Bot className="size-3 mr-1" />
            {agent.display_name}
          </Badge>
        )}
      </div>

      <MessageList
        messages={sessionMessages}
        streamingContent={currentStreamingContent}
        isStreaming={isStreaming}
        pendingPermissions={sessionPermissions}
        onRespondPermission={handleRespondPermission}
      />

      <ChatInput
        onSend={handleSend}
        onStop={handleStop}
        isStreaming={isStreaming}
        disabled={false}
      />
    </div>
  );
}
