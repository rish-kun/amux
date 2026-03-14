import { Command, type Child } from "@tauri-apps/plugin-shell";
import type { JsonRpcRequest, JsonRpcResponse, JsonRpcNotification } from "./types";

type NotificationHandler = (method: string, params: Record<string, unknown>) => void;
type RequestHandler = (
  method: string,
  params: Record<string, unknown>,
) => Promise<unknown>;

interface PendingRequest {
  resolve: (result: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class JsonRpcTransport {
  private child: Child | null = null;
  private nextId = 1;
  private pendingRequests = new Map<number, PendingRequest>();
  private notificationHandler: NotificationHandler | null = null;
  private requestHandler: RequestHandler | null = null;
  private disposed = false;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(
    private sidecarName: string,
    private args: string[],
    private options?: { cwd?: string },
  ) {}

  async start(): Promise<void> {
    const command = Command.create(this.sidecarName, this.args, {
      cwd: this.options?.cwd,
    });

    command.on("close", (data) => {
      if (!this.disposed) {
        console.warn(
          `[${this.sidecarName}] Process exited: code=${data.code} signal=${data.signal}`,
        );
        this.rejectAllPending("Agent process exited unexpectedly");
      }
    });

    command.on("error", (error) => {
      console.error(`[${this.sidecarName}] Process error:`, error);
    });

    command.stdout.on("data", (line: string) => {
      this.handleLine(line);
    });

    command.stderr.on("data", (line: string) => {
      console.debug(`[${this.sidecarName} stderr]`, line);
    });

    this.child = await command.spawn();
  }

  private handleLine(line: string) {
    const trimmed = line.trim();
    if (!trimmed) return;

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      // Not JSON — ignore (agent may print non-JSON to stdout)
      return;
    }

    if ("id" in msg && "result" in msg || "id" in msg && "error" in msg) {
      // Response to our request
      const response = msg as unknown as JsonRpcResponse;
      const pending = this.pendingRequests.get(response.id);
      if (pending) {
        this.pendingRequests.delete(response.id);
        clearTimeout(pending.timer);
        if (response.error) {
          pending.reject(
            new Error(`${response.error.code}: ${response.error.message}`),
          );
        } else {
          pending.resolve(response.result);
        }
      }
    } else if ("id" in msg && "method" in msg) {
      // Request from agent to client
      this.handleAgentRequest(msg as unknown as JsonRpcRequest);
    } else if ("method" in msg && !("id" in msg)) {
      // Notification from agent
      const notification = msg as unknown as JsonRpcNotification;
      if (this.notificationHandler) {
        this.notificationHandler(
          notification.method,
          (notification.params as Record<string, unknown>) || {},
        );
      }
    }
  }

  private async handleAgentRequest(request: JsonRpcRequest) {
    if (!this.requestHandler) {
      // No handler — send error response
      await this.sendJsonRpcResponse(request.id, undefined, {
        code: -32601,
        message: `Method not found: ${request.method}`,
      });
      return;
    }

    try {
      const result = await this.requestHandler(
        request.method,
        (request.params as Record<string, unknown>) || {},
      );
      await this.sendJsonRpcResponse(request.id, result);
    } catch (err) {
      await this.sendJsonRpcResponse(request.id, undefined, {
        code: -32000,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  private async sendJsonRpcResponse(
    id: number,
    result?: unknown,
    error?: { code: number; message: string },
  ) {
    const response: Record<string, unknown> = { jsonrpc: "2.0", id };
    if (error) {
      response.error = error;
    } else {
      response.result = result ?? null;
    }
    await this.write(JSON.stringify(response));
  }

  async sendRequest(
    method: string,
    params?: Record<string, unknown>,
    timeoutMs = 30000,
  ): Promise<unknown> {
    if (!this.child || this.disposed) {
      throw new Error("Transport not connected");
    }

    const id = this.nextId++;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`Timeout waiting for ${method} response`));
      }, timeoutMs);

      this.pendingRequests.set(id, { resolve, reject, timer });

      const req: JsonRpcRequest = {
        jsonrpc: "2.0",
        id,
        method,
        ...(params ? { params } : {}),
      };

      this.write(JSON.stringify(req)).catch((err) => {
        this.pendingRequests.delete(id);
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  sendNotification(method: string, params?: Record<string, unknown>) {
    const notification: JsonRpcNotification = {
      jsonrpc: "2.0",
      method,
      ...(params ? { params } : {}),
    };
    return this.write(JSON.stringify(notification));
  }

  onNotification(handler: NotificationHandler) {
    this.notificationHandler = handler;
  }

  onRequest(handler: RequestHandler) {
    this.requestHandler = handler;
  }

  // Serialize writes through a queue to prevent interleaving
  private write(data: string): Promise<void> {
    this.writeQueue = this.writeQueue.then(async () => {
      if (this.child && !this.disposed) {
        await this.child.write(data + "\n");
      }
    });
    return this.writeQueue;
  }

  private rejectAllPending(reason: string) {
    for (const [, pending] of this.pendingRequests) {
      clearTimeout(pending.timer);
      pending.reject(new Error(reason));
    }
    this.pendingRequests.clear();
  }

  async dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.rejectAllPending("Transport disposed");
    if (this.child) {
      try {
        await this.child.kill();
      } catch {
        // Process may already be dead
      }
      this.child = null;
    }
  }

  get isConnected(): boolean {
    return this.child !== null && !this.disposed;
  }
}
