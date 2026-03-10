import { useSessionStore } from "../stores/sessionStore";
import { useMessageStore } from "../stores/messageStore";
import { useProjectStore } from "../stores/projectStore";
import { useAgentConfigStore } from "../stores/agentConfigStore";
import { MessageList } from "../components/chat/MessageList";
import { ChatInput } from "../components/chat/ChatInput";

export function ChatPage() {
  const activeProject = useProjectStore((s) => s.activeProject);
  const { activeSession, createSession } = useSessionStore();
  const { addUserMessage, addAgentMessage, isAgentTyping, setAgentTyping } =
    useMessageStore();
  const {
    selectedHarness,
    selectedModel,
    selectedMode,
    setHarness,
    setModel,
    setMode,
  } = useAgentConfigStore();

  const handleSend = async (content: string) => {
    if (!activeProject) return;

    // Create session on first message if none active
    let session = activeSession;
    if (!session) {
      session = await createSession(activeProject.id, selectedHarness);
    }

    // Add user message
    await addUserMessage(session.id, content, selectedHarness);

    // Mock agent response with rich content (will be replaced by ACP in Phase 4)
    setAgentTyping(true);
    setTimeout(async () => {
      const mockResponse = generateMockResponse(content);
      await addAgentMessage(
        session!.id,
        mockResponse,
        selectedHarness,
        selectedModel
      );
      setAgentTyping(false);
    }, 800 + Math.random() * 1200);
  };

  return (
    <div className="flex h-full flex-col">
      <MessageList />
      <ChatInput
        onSend={handleSend}
        disabled={isAgentTyping}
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
