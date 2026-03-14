import { Command, type Child } from "@tauri-apps/plugin-shell";
import type {
  JsonRpcRequest,
  JsonRpcResponse,
  SessionNewResult,
  SessionModel,
} from "./types";

// Default models to use as fallback when ACP probe fails or agent doesn't support ACP
const DEFAULT_MODELS: Record<string, string[]> = {
  "claude-code": ["claude-sonnet-4-6", "claude-opus-4-6", "claude-haiku-4-5"],
  "codex-cli": ["gpt-4.1", "gpt-4.1-mini", "o3", "o4-mini"],
  "aider": ["claude-sonnet-4-6", "gpt-4.1", "deepseek-chat"],
  "goose": ["claude-sonnet-4-6", "gpt-4.1"],
  "opencode": ["claude-sonnet-4-6", "gpt-4.1"],
};

const DEFAULT_MODES = ["Build", "Plan"];

/**
 * Spawns an agent in ACP mode, performs initialize + session/new handshake
 * to discover available models, then kills the process.
 */
export async function discoverModelsViaAcp(
  harnessName: string,
  acpArgs: string[],
): Promise<{ models: string[]; modes: string[] }> {
  let child: Child | null = null;

  try {
    // The shell scope name matches the binary name (claude, codex, etc.)
    const binaryName = harnessName === "claude-code" ? "claude" : harnessName;
    const command = Command.create(binaryName, acpArgs);

    let nextId = 1;
    const pendingRequests = new Map<
      number,
      { resolve: (v: unknown) => void; reject: (e: Error) => void }
    >();

    // Collect stdout lines and route JSON-RPC responses
    command.on("close", () => {
      for (const [, pending] of pendingRequests) {
        pending.reject(new Error("Process exited during model discovery"));
      }
      pendingRequests.clear();
    });

    command.stdout.on("data", (line: string) => {
      const trimmed = line.trim();
      if (!trimmed) return;

      try {
        const msg = JSON.parse(trimmed) as JsonRpcResponse;
        if (msg.id != null && pendingRequests.has(msg.id)) {
          const pending = pendingRequests.get(msg.id)!;
          pendingRequests.delete(msg.id);
          if (msg.error) {
            pending.reject(
              new Error(`${msg.error.code}: ${msg.error.message}`),
            );
          } else {
            pending.resolve(msg.result);
          }
        }
      } catch {
        // Not JSON or not a response — ignore
      }
    });

    command.stderr.on("data", (line: string) => {
      console.debug(`[${harnessName} stderr]`, line);
    });

    child = await command.spawn();

    const sendRequest = (
      method: string,
      params?: Record<string, unknown>,
    ): Promise<unknown> => {
      return new Promise((resolve, reject) => {
        const id = nextId++;
        const timeout = setTimeout(() => {
          pendingRequests.delete(id);
          reject(new Error(`Timeout waiting for ${method} response`));
        }, 15000);

        pendingRequests.set(id, {
          resolve: (v) => {
            clearTimeout(timeout);
            resolve(v);
          },
          reject: (e) => {
            clearTimeout(timeout);
            reject(e);
          },
        });

        const req: JsonRpcRequest = {
          jsonrpc: "2.0",
          id,
          method,
          ...(params ? { params } : {}),
        };

        child!.write(JSON.stringify(req) + "\n");
      });
    };

    // 1. Initialize handshake
    await sendRequest("initialize", {
      protocolVersion: 1,
      clientInfo: { name: "CloudCode", version: "0.1.0" },
      clientCapabilities: {},
    });

    // 2. Create session to discover models
    const sessionResult = (await sendRequest("session/new", {
      cwd: undefined,
    })) as SessionNewResult;

    const models: string[] = [];
    const modes: string[] = [];

    if (sessionResult?.models?.availableModels) {
      for (const m of sessionResult.models.availableModels) {
        models.push((m as SessionModel).modelId || (m as SessionModel).name);
      }
    }

    if (sessionResult?.modes?.availableModes) {
      modes.push(...sessionResult.modes.availableModes);
    }

    return {
      models: models.length > 0 ? models : getFallbackModels(harnessName),
      modes: modes.length > 0 ? modes : DEFAULT_MODES,
    };
  } catch (err) {
    console.warn(`ACP model discovery failed for ${harnessName}:`, err);
    return {
      models: getFallbackModels(harnessName),
      modes: DEFAULT_MODES,
    };
  } finally {
    if (child) {
      try {
        await child.kill();
      } catch {
        // Process may have already exited
      }
    }
  }
}

export function getFallbackModels(harnessName: string): string[] {
  return DEFAULT_MODELS[harnessName] || [];
}

export function getFallbackModes(): string[] {
  return [...DEFAULT_MODES];
}
