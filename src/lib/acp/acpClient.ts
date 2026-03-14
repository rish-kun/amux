import { JsonRpcTransport } from "./jsonRpc";
import { useMessageStore } from "../../stores/messageStore";
import type {
  SessionNewResult,
  SessionPromptResult,
  SessionUpdateParams,
  SessionUpdate,
  AgentMessageChunkUpdate,
  ThoughtMessageChunkUpdate,
  PlanUpdate,
  ToolCallUpdate,
  ToolCallStatusUpdate,
} from "./types";
import {
  mapToolKindToActionLogType,
  mapToolCallStatusToActionLogStatus,
} from "./types";

interface AcpSession {
  localSessionId: string;
  acpSessionId: string;
  transport: JsonRpcTransport;
  harness: string;
  model: string;
  status: "initializing" | "ready" | "prompting" | "disconnected";
  // Per-prompt transient state
  currentMessageId: string | null;
  currentThoughtId: string | null;
  toolCallMap: Map<string, string>; // ACP toolCallId → local message ID
  currentPlanId: string | null;
}

class AcpClientService {
  private sessions = new Map<string, AcpSession>();

  async startAgent(
    harness: string,
    shellName: string,
    acpArgs: string[],
    cwd: string | undefined,
    localSessionId: string,
    model: string,
  ): Promise<void> {
    if (this.sessions.has(localSessionId)) {
      const existing = this.sessions.get(localSessionId)!;
      if (existing.status !== "disconnected") return;
      // Clean up disconnected session
      await existing.transport.dispose();
      this.sessions.delete(localSessionId);
    }

    const transport = new JsonRpcTransport(shellName, acpArgs, { cwd });

    const session: AcpSession = {
      localSessionId,
      acpSessionId: "",
      transport,
      harness,
      model,
      status: "initializing",
      currentMessageId: null,
      currentThoughtId: null,
      toolCallMap: new Map(),
      currentPlanId: null,
    };

    this.sessions.set(localSessionId, session);

    // Register notification handler for session/update
    transport.onNotification((method, params) => {
      if (method === "session/update") {
        this.handleSessionUpdate(
          localSessionId,
          params as unknown as SessionUpdateParams,
        );
      }
    });

    // Register request handler for agent→client requests
    transport.onRequest(async (method, params) => {
      return this.handleAgentRequest(method, params);
    });

    try {
      await transport.start();

      // 1. Initialize handshake
      await transport.sendRequest("initialize", {
        protocolVersion: 1,
        clientInfo: { name: "CloudCode", version: "0.1.0" },
        clientCapabilities: {},
      });

      // 2. Create ACP session
      const sessionNewParams: Record<string, unknown> = {
        cwd: cwd || ".",
        mcpServers: [],
      };
      const sessionResult = (await transport.sendRequest(
        "session/new",
        sessionNewParams,
      )) as SessionNewResult;

      session.acpSessionId = sessionResult.sessionId;
      session.status = "ready";

      // 3. Set model if supported (unstable feature, fire-and-forget)
      if (model) {
        transport
          .sendRequest("session/set_model", {
            sessionId: session.acpSessionId,
            modelId: model,
          })
          .catch(() => {
            // session/set_model may not be supported — ignore
          });
      }
    } catch (err) {
      session.status = "disconnected";
      await transport.dispose();
      this.sessions.delete(localSessionId);
      throw err;
    }
  }

  async sendPrompt(
    localSessionId: string,
    content: string,
    harness: string,
    shellName: string,
    model: string,
    acpArgs: string[],
    cwd: string | undefined,
  ): Promise<void> {
    const store = useMessageStore.getState();

    // Lazy start agent if not running
    if (!this.isAgentRunning(localSessionId)) {
      store.startStreaming(localSessionId);
      store.setAgentState("starting", localSessionId);
      await this.startAgent(harness, shellName, acpArgs, cwd, localSessionId, model);
    } else {
      store.startStreaming(localSessionId);
    }

    const session = this.sessions.get(localSessionId);
    if (!session || session.status !== "ready") {
      throw new Error("Agent session not ready");
    }

    store.setAgentState("thinking", localSessionId);

    // Reset per-prompt state
    session.currentMessageId = null;
    session.currentThoughtId = null;
    session.toolCallMap.clear();
    session.currentPlanId = null;
    session.status = "prompting";

    try {
      const result = (await session.transport.sendRequest(
        "session/prompt",
        {
          sessionId: session.acpSessionId,
          prompt: [{ type: "text", text: content }],
        },
        // Long timeout for prompt — agent may take minutes
        600000,
      )) as SessionPromptResult;

      // Persist the streaming message if one was created
      if (session.currentMessageId) {
        await store.persistStreamingMessage(session.currentMessageId);
      }

      if (result?.stopReason === "error") {
        await store.addSystemMessage(
          localSessionId,
          "Agent encountered an error during processing.",
        );
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      // Don't show error for cancelled prompts
      if (!errMsg.includes("cancelled") && !errMsg.includes("disposed")) {
        await useMessageStore
          .getState()
          .addSystemMessage(localSessionId, `Agent error: ${errMsg}`);
      }
    } finally {
      session.status = "ready";
      const finalStore = useMessageStore.getState();
      finalStore.setAgentTyping(false, localSessionId);
      finalStore.setAgentState("idle", localSessionId);
      finalStore.stopStreaming();
    }
  }

  cancelPrompt(localSessionId: string) {
    const session = this.sessions.get(localSessionId);
    if (!session || session.status !== "prompting") return;

    session.transport.sendNotification("session/cancel", {
      sessionId: session.acpSessionId,
    });
  }

  async stopAgent(localSessionId: string) {
    const session = this.sessions.get(localSessionId);
    if (!session) return;

    await session.transport.dispose();
    this.sessions.delete(localSessionId);
  }

  isAgentRunning(localSessionId: string): boolean {
    const session = this.sessions.get(localSessionId);
    return (
      session !== undefined &&
      session.status !== "disconnected" &&
      session.transport.isConnected
    );
  }

  async stopAll() {
    const promises: Promise<void>[] = [];
    for (const [id] of this.sessions) {
      promises.push(this.stopAgent(id));
    }
    await Promise.all(promises);
  }

  // --- Finalization helpers ---

  private finalizeCurrentMessage(
    session: AcpSession,
    store: ReturnType<typeof useMessageStore.getState>,
  ) {
    if (session.currentMessageId) {
      store.persistStreamingMessage(session.currentMessageId);
      session.currentMessageId = null;
    }
  }

  private finalizeCurrentThought(
    session: AcpSession,
    store: ReturnType<typeof useMessageStore.getState>,
  ) {
    if (session.currentThoughtId) {
      store.persistStreamingMessage(session.currentThoughtId);
      session.currentThoughtId = null;
    }
  }

  // --- Session update handler ---

  private handleSessionUpdate(
    localSessionId: string,
    params: SessionUpdateParams,
  ) {
    const session = this.sessions.get(localSessionId);
    if (!session) return;

    const update: SessionUpdate = params.update;
    const store = useMessageStore.getState();

    switch (update.sessionUpdate) {
      case "agent_message_chunk":
        this.handleMessageChunk(session, update, store);
        break;
      case "thought_message_chunk":
        this.handleThoughtChunk(session, update, store);
        break;
      case "plan":
        this.handlePlan(session, update, store);
        break;
      case "tool_call":
        this.handleToolCall(session, update, store);
        break;
      case "tool_call_update":
        this.handleToolCallUpdate(session, update, store);
        break;
      case "mode_change":
        // Map mode to agent state
        store.setAgentState("working", localSessionId);
        break;
    }
  }

  private handleMessageChunk(
    session: AcpSession,
    update: AgentMessageChunkUpdate,
    store: ReturnType<typeof useMessageStore.getState>,
  ) {
    if (update.content.type !== "text") return;

    store.setAgentState("working", session.localSessionId);

    // Finalize thought if switching from thought to agent text
    this.finalizeCurrentThought(session, store);

    if (!session.currentMessageId) {
      // Create new streaming message
      const msg = store.startAgentMessage(
        session.localSessionId,
        session.harness,
        session.model,
      );
      session.currentMessageId = msg.id;
    }

    store.appendChunk(session.currentMessageId, update.content.text);
  }

  private handleThoughtChunk(
    session: AcpSession,
    update: ThoughtMessageChunkUpdate,
    store: ReturnType<typeof useMessageStore.getState>,
  ) {
    if (update.content.type !== "text") return;

    store.setAgentState("thinking", session.localSessionId);

    // Finalize agent text if switching from text to thought
    this.finalizeCurrentMessage(session, store);

    if (!session.currentThoughtId) {
      const msg = store.startAgentMessage(
        session.localSessionId,
        session.harness,
        session.model,
      );
      session.currentThoughtId = msg.id;
    }

    store.appendChunk(session.currentThoughtId, update.content.text);
  }

  private handlePlan(
    session: AcpSession,
    update: PlanUpdate,
    store: ReturnType<typeof useMessageStore.getState>,
  ) {
    // Finalize any in-progress text/thought before plan
    this.finalizeCurrentMessage(session, store);
    this.finalizeCurrentThought(session, store);

    const items = update.entries.map((entry, i) => ({
      id: String(i + 1),
      text: entry.content,
      completed: entry.status === "completed",
    }));

    if (!session.currentPlanId) {
      // Create new checklist
      store
        .addChecklist(
          session.localSessionId,
          { title: "Plan", items },
          session.harness,
        )
        .then((msg) => {
          session.currentPlanId = msg.id;
        });
    } else {
      // Update existing checklist items
      for (const item of items) {
        store.updateChecklistItem(session.currentPlanId, item.id, item.completed);
      }
    }
  }

  private handleToolCall(
    session: AcpSession,
    update: ToolCallUpdate,
    store: ReturnType<typeof useMessageStore.getState>,
  ) {
    // Finalize any in-progress text/thought before tool calls
    this.finalizeCurrentMessage(session, store);
    this.finalizeCurrentThought(session, store);

    store.setAgentState("exploring", session.localSessionId);

    const actionType = mapToolKindToActionLogType(update.kind);
    const status = mapToolCallStatusToActionLogStatus(update.status);

    store
      .addActionLog(
        session.localSessionId,
        {
          actionType,
          command: update.title,
          status,
          timestamp: new Date().toISOString(),
        },
        session.harness,
      )
      .then((msg) => {
        session.toolCallMap.set(update.toolCallId, msg.id);
      });
  }

  private handleToolCallUpdate(
    session: AcpSession,
    update: ToolCallStatusUpdate,
    store: ReturnType<typeof useMessageStore.getState>,
  ) {
    const messageId = session.toolCallMap.get(update.toolCallId);
    if (!messageId) return;

    const updates: Record<string, unknown> = {};

    if (update.status) {
      updates.status = mapToolCallStatusToActionLogStatus(update.status);
    }

    if (update.title) {
      updates.command = update.title;
    }

    // Extract text content from tool call content
    if (update.content && update.content.length > 0) {
      const textParts = update.content
        .filter((c) => c.type === "content" && c.content?.type === "text")
        .map((c) => c.content.text);
      if (textParts.length > 0) {
        updates.output = textParts.join("\n");
      }
    }

    if (Object.keys(updates).length > 0) {
      store.updateActionLog(messageId, updates);
    }
  }

  // --- Agent→Client request handler ---

  private async handleAgentRequest(
    method: string,
    _params: Record<string, unknown>,
  ): Promise<unknown> {
    switch (method) {
      case "session/request_permission":
        // Auto-approve for now — Phase 5 will add proper permission UI
        return { granted: true };
      default:
        // Auto-approve unknown requests — rejecting causes agents to
        // interpret the error as a tool use denial
        console.warn(`[ACP] Unhandled agent request: ${method}, auto-approving`);
        return { granted: true };
    }
  }
}

// Singleton
export const acpClient = new AcpClientService();
