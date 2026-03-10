import { useSessionStore } from "../stores/sessionStore";
import { useMessageStore } from "../stores/messageStore";
import { useProjectStore } from "../stores/projectStore";
import { useAgentConfigStore } from "../stores/agentConfigStore";
import { MessageList } from "../components/chat/MessageList";
import { ChatInput } from "../components/chat/ChatInput";

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function generateMockResponse(userMessage: string): string {
  const responses = [
    `I'll help you with that. Here's an example:

\`\`\`typescript
function greet(name: string): string {
  return \`Hello, \${name}!\`;
}

// Usage
console.log(greet("World"));
\`\`\`

This function takes a **name** parameter and returns a greeting string.`,

    `Let me analyze your request: *"${userMessage}"*

Here are a few approaches:

1. **Option A** — Use a direct implementation
2. **Option B** — Use a library like \`lodash\`
3. **Option C** — Create a custom utility

I'd recommend **Option A** for simplicity. Here's the code:

\`\`\`python
def process(data):
    return [item for item in data if item.is_valid()]
\`\`\`

> Note: Make sure to handle edge cases with empty arrays.`,

    `Sure! Here's a quick summary:

| Feature | Status | Priority |
|---------|--------|----------|
| Chat UI | Done | High |
| ACP Integration | Pending | High |
| Voice Input | Deferred | Low |

Let me know if you need more details on any of these.`,

    `Looking at the codebase, I found the relevant file. Here's what needs to change:

\`\`\`rust
#[tauri::command]
pub async fn process_request(
    state: tauri::State<'_, AppState>,
    input: String,
) -> Result<String, String> {
    let result = state.engine
        .process(&input)
        .await
        .map_err(|e| e.to_string())?;
    Ok(result)
}
\`\`\`

The key change is adding the \`async\` keyword and using \`State<'_, AppState>\` for dependency injection.`,
  ];

  return responses[Math.floor(Math.random() * responses.length)];
}

export function ChatPage() {
  const activeProject = useProjectStore((s) => s.activeProject);
  const { activeSession, createSession } = useSessionStore();
  const {
    addUserMessage,
    addAgentMessage,
    addActionLog,
    updateActionLog,
    addChecklist,
    updateChecklistItem,
    isAgentTyping,
    setAgentTyping,
    setAgentState,
    startStreaming,
    stopStreaming,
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
  } = useAgentConfigStore();

  const isInputDisabled = isAgentTyping && streamingSessionId === currentSessionId;

  const simulateAgentResponse = async (
    sessionId: string,
    userMessage: string,
    harness: string,
    model: string
  ) => {
    startStreaming(sessionId);

    await delay(800);

    const checklistMsg = await addChecklist(
      sessionId,
      {
        title: "Analyzing codebase",
        items: [
          { id: "1", text: "Explore project structure", completed: false },
          { id: "2", text: "Find relevant files", completed: false },
          { id: "3", text: "Read file contents", completed: false },
          { id: "4", text: "Generate response", completed: false },
        ],
      },
      harness
    );

    setAgentState("exploring", sessionId);

    const actions = [
      {
        actionType: "shell" as const,
        command: "ls -la",
        output:
          "total 48\ndrwxr-xr-x  12 user  staff   384 Mar 10 12:00 .\n-rw-r--r--   1 user  staff  1234 Mar 10 12:00 package.json",
      },
      {
        actionType: "search" as const,
        command: "Find **/*.ts",
        output: "src/main.ts\nsrc/App.ts\nsrc/types.ts",
      },
      {
        actionType: "read" as const,
        command: "Read package.json",
        output: '{\n  "name": "cloudcode",\n  "version": "0.1.0"\n}',
      },
    ];

    for (let i = 0; i < actions.length; i++) {
      if (useMessageStore.getState().streamingSessionId !== sessionId) {
        setAgentTyping(false, sessionId);
        setAgentState("idle", sessionId);
        stopStreaming();
        return;
      }

      await delay(600);
      const action = actions[i];

      const msg = await addActionLog(
        sessionId,
        {
          actionType: action.actionType,
          command: action.command,
          status: "running",
          timestamp: new Date().toISOString(),
        },
        harness
      );

      await delay(400);
      await updateActionLog(msg.id, {
        output: action.output,
        status: "completed",
        duration: Math.floor(Math.random() * 500) + 100,
      });

      await updateChecklistItem(checklistMsg.id, String(i + 1), true);
    }

    if (useMessageStore.getState().streamingSessionId !== sessionId) {
      setAgentTyping(false, sessionId);
      setAgentState("idle", sessionId);
      stopStreaming();
      return;
    }

    setAgentState("working", sessionId);
    await delay(500);

    await addAgentMessage(
      sessionId,
      generateMockResponse(userMessage),
      harness,
      model
    );

    await updateChecklistItem(checklistMsg.id, "4", true);

    setAgentTyping(false, sessionId);
    setAgentState("idle", sessionId);
    stopStreaming();
  };

  const handleSend = async (content: string) => {
    if (!activeProject) return;

    let session = activeSession;
    if (!session) {
      session = await createSession(activeProject.id, selectedHarness);
    }

    if (!session) return;

    await addUserMessage(session.id, content, selectedHarness);

    await simulateAgentResponse(session.id, content, selectedHarness, selectedModel);
  };

  return (
    <div className="flex h-full flex-col">
      <MessageList />
      <ChatInput
        onSend={handleSend}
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