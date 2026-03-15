import { useSessionStore } from "../stores/sessionStore";
import { useMessageStore } from "../stores/messageStore";
import { useProjectStore } from "../stores/projectStore";
import { useAgentConfigStore } from "../stores/agentConfigStore";
import { MessageList } from "../components/chat/MessageList";
import { ChatInput } from "../components/chat/ChatInput";
import { acpClient } from "../lib/acp";

export function ChatPage() {
  const activeProject = useProjectStore((s) => s.activeProject);
  const { activeSession, createSession } = useSessionStore();
  const {
    addUserMessage,
    addSystemMessage,
    isAgentTyping,
    streamingSessionId,
    currentSessionId,
  } = useMessageStore();
  const {
    selectedHarness,
    selectedModel,
    selectedMode,
    setHarness,
    setModel,
    setMode,
    availableHarnesses,
  } = useAgentConfigStore();

  const isInputDisabled = isAgentTyping && streamingSessionId === currentSessionId;

  const handleSend = async (content: string) => {
    if (!activeProject) return;

    let session = activeSession;
    if (!session) {
      session = await createSession(activeProject.id, selectedHarness);
    }

    if (!session) return;

    await addUserMessage(session.id, content, selectedHarness);

    // Find the harness info to get ACP args
    const harnessInfo = availableHarnesses.find(
      (h) => h.harness_name === selectedHarness,
    );

    if (!harnessInfo || !harnessInfo.is_available) {
      await addSystemMessage(
        session.id,
        `Agent "${selectedHarness}" is not available. Please select a different agent.`,
      );
      return;
    }

    if (harnessInfo.acp_args.length === 0) {
      await addSystemMessage(
        session.id,
        `Agent "${harnessInfo.display_name}" does not support ACP yet. ACP support is required for communication.`,
      );
      return;
    }

    try {
      await acpClient.sendPrompt(
        session.id,
        content,
        selectedHarness,
        harnessInfo.shell_name,
        selectedModel,
        harnessInfo.acp_args,
        activeProject.path,
      );
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      await addSystemMessage(session.id, `Failed to communicate with agent: ${errMsg}`);
    }
  };

  const handleCancel = () => {
    if (currentSessionId) {
      acpClient.cancelPrompt(currentSessionId);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <MessageList />
      <ChatInput
        onSend={handleSend}
        onCancel={handleCancel}
        disabled={isInputDisabled}
        harness={selectedHarness}
        model={selectedModel}
        mode={selectedMode}
        onHarnessChange={setHarness}
        onModelChange={setModel}
        onModeChange={setMode}
      />
    </div>
  );
}
