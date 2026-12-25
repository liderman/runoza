import { decodeContent } from "./files.ts";
import type { TempResponse } from "./index.ts";
export function decodeTempFile(response: TempResponse) {
  const file = response.result;
  if (file && "base64" in file && !file.window)
    file.content = decodeContent(Buffer.from(file.base64, "base64"));
  return response;
}
import { inSpan, failure, recordMetrics } from "@runoza/telemetry";
import { workspaceOwner } from "./access.ts";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { sql, type Database } from "@runoza/db";
import {
  ExecutionError,
  commandTimeout,
  type Executor,
  type EnvironmentLease,
  type TerminalConnection,
} from "./index.ts";
export async function desktopScope(db: Database, conversationId: string) {
  return (
    await sql<{
      workspace_id: string;
      device_id: string;
      owner_id: string;
      name: string;
      online: boolean;
    }>`SELECT w.id AS workspace_id,w.device_id,d.owner_id,w.name,(d.revoked_at IS NULL AND d.last_seen>now()-interval '15 seconds') AS online FROM conversations c JOIN desktop_workspaces w ON w.id=c.desktop_workspace_id JOIN desktop_devices d ON d.id=w.device_id WHERE c.id=${conversationId}::uuid`.execute(
      db,
    )
  ).rows[0];
}
export async function desktopLease(
  db: Database,
  conversationId: string,
  runId?: string | null,
): Promise<EnvironmentLease> {
  const scope = await desktopScope(db, conversationId);
  if (!scope?.online) throw new ExecutionError("DEVICE_OFFLINE");
  const autonomous =
    !!runId &&
    !!(
      await sql`SELECT id FROM chat_runs WHERE id=${runId}::uuid AND conversation_id=${conversationId}::uuid AND approval_mode='full'`.execute(
        db,
      )
    ).rows.length;
  const interaction = autonomous ? { nonInteractive: true } : {};
  const check = async () => {
    await workspaceOwner(db, scope.owner_id, conversationId);
    const s = await desktopScope(db, conversationId);
    if (!s?.online || s.workspace_id !== scope.workspace_id)
      throw new ExecutionError("DEVICE_OFFLINE");
  };
  const rpc = async (
    operation: string,
    payload: unknown,
    signal: AbortSignal,
    lifetimeMs = 70_000,
  ) => {
    await check();
    signal.throwIfAborted();
    const id = randomUUID();
    const deadline = performance.now() + lifetimeMs;
    await sql`INSERT INTO desktop_jobs(id,device_id,workspace_id,conversation_id,operation,payload,expires_at) VALUES (${id}::uuid,${scope.device_id}::uuid,${scope.workspace_id}::uuid,${conversationId}::uuid,${operation},${JSON.stringify(payload)}::jsonb, now()+${lifetimeMs} * interval '1 millisecond')`.execute(
      db,
    );
    try {
      for (let i = 0; performance.now() < deadline; i++) {
        signal.throwIfAborted();
        await check();
        const j = (
          await sql<{
            status: string;
            result: any;
            error_code: string;
          }>`SELECT status,result,error_code FROM desktop_jobs WHERE id=${id}::uuid`.execute(
            db,
          )
        ).rows[0];
        if (j?.status === "completed") {
          if (operation === "mcp.request" || operation === "files.read")
            await sql`UPDATE desktop_jobs SET result=NULL WHERE id=${id}::uuid`.execute(
              db,
            );
          return j.result;
        }
        if (!j || ["failed", "unknown", "cancelled"].includes(j.status))
          throw new ExecutionError(j?.error_code ?? "EXECUTION_UNKNOWN");
        await delay(i < 4 ? 25 : 100, undefined, { signal });
      }
      throw new ExecutionError("EXECUTION_TIMEOUT");
    } finally {
      await sql`UPDATE desktop_jobs SET status='cancelled',payload='{}',error_code='EXECUTION_UNKNOWN' WHERE id=${id}::uuid AND status IN ('queued','dispatched')`.execute(
        db,
      );
    }
  };
  const executor: Executor = {
    workspaceMembership(paths, signal) {
      return rpc("workspace.contains", { paths }, signal);
    },
    async temporary(id, request, signal) {
      if (id !== conversationId) throw new ExecutionError("FILE_PATH");
      const response = await rpc(
        "temp.files",
        { ...request, conversation: conversationId },
        signal,
      );
      return decodeTempFile(response);
    },
    async observeWorkspace(signal) {
      try {
        const samples: unknown = await rpc("files.observe", {}, signal);
        if (!Array.isArray(samples) || samples.length > 20) return null;
        const hashes = new Map<string, string>();
        for (const pair of samples) {
          if (
            !Array.isArray(pair) ||
            typeof pair[0] !== "string" ||
            pair[0].length > 512 ||
            typeof pair[1] !== "string" ||
            !/^[a-f0-9]{64}$/.test(pair[1])
          )
            return null;
          hashes.set(pair[0], pair[1]);
        }
        return hashes;
      } catch (error) {
        if (
          error instanceof ExecutionError &&
          ["UNKNOWN_OPERATION", "TERMINAL_CLOSED", "FILE_PATH"].includes(
            error.code,
          )
        )
          return null;
        throw error;
      }
    },
    async observeHashes(paths, signal) {
      try {
        const samples: unknown = await rpc("files.hashes", { paths }, signal);
        const hashes = new Map<string, string>();
        if (Array.isArray(samples))
          for (const sample of samples) {
            if (
              Array.isArray(sample) &&
              paths.includes(sample[0]) &&
              typeof sample[1] === "string" &&
              /^[a-f0-9]{64}$/.test(sample[1])
            )
              hashes.set(sample[0], sample[1]);
          }
        return hashes;
      } catch (error) {
        // Older desktops cannot batch. Keep the bounded legacy observation.
        if (
          error instanceof ExecutionError &&
          ["UNKNOWN_OPERATION", "TERMINAL_CLOSED", "FILE_PATH"].includes(
            error.code,
          )
        )
          return null;
        throw error;
      }
    },
    async installBytes(path, bytes, expectedHash, signal) {
      await rpc(
        "files.install",
        { path, base64: bytes.toString("base64"), expectedHash },
        signal,
      );
    },
    mcpRequest(sessionId, command, method, params, signal, configuration) {
      return rpc(
        "mcp.request",
        { sessionId, command, method, params, configuration, ...interaction },
        signal,
      );
    },
    async execute(command, signal, onOutput, shell) {
      const timeoutMs = commandTimeout(shell);
      return inSpan(
        "executor.execute",
        { "runoza.target": "desktop" },
        async () => {
          const r = await rpc(
            "execute",
            {
              command,
              conversation: conversationId,
              ...interaction,
              ...(shell ? { timeoutMs } : {}),
            },
            signal,
            Math.max(70_000, timeoutMs + 10_000),
          );
          if (Number.isSafeInteger(r.durationMs) && r.durationMs >= 0)
            recordMetrics({ "runoza.command_ms": r.durationMs });
          await onOutput(r.output);
          if (r.exitCode !== 0) failure("COMMAND_FAILED");
          return r;
        },
      );
    },
    async listPage(path, offset, signal) {
      const value = await rpc(
        "files.list",
        { path, offset, paged: true },
        signal,
      );
      // Older hosts return the complete unpaged list (at most 500 entries).
      return Array.isArray(value)
        ? value.slice(offset, offset + 500)
        : value.entries;
    },
    async searchPage(request, signal) {
      try {
        return await rpc("files.search", request, signal);
      } catch (error) {
        signal.throwIfAborted();
        // Hosts predating native search still have paged reads.
        if (
          error instanceof ExecutionError &&
          [
            "LOCAL_EXECUTION_FAILED",
            "UNKNOWN_OPERATION",
            "UNSUPPORTED",
            "FILE_PATH",
          ].includes(error.code)
        )
          return null;
        throw error;
      }
    },
    async readSearchFiles(paths, _bytes, signal) {
      const samples = await rpc("files.searchBatch", { paths }, signal);
      const files = new Map();
      for (const [index, base64, sha256] of samples) {
        const content = decodeContent(Buffer.from(base64, "base64"));
        files.set(paths[index], { content, base64, sha256 });
      }
      return files;
    },
    async listFiles(path, signal) {
      return rpc("files.list", { path }, signal);
    },
    async readFile(path, signal, window) {
      const file = await rpc("files.read", { path, window }, signal);
      if (file.window || file.chunk) return file;
      const content = decodeContent(Buffer.from(file.base64, "base64"));
      return { ...file, content };
    },
    async writeFile(path, content, expectedHash, signal, append, splice) {
      return (
        await rpc(
          splice ? "files.splice" : "files.write",
          { path, content, expectedHash, append, splice },
          signal,
        )
      )?.sha256;
    },
    async mkdir(path, signal) {
      await rpc("files.mkdir", { path }, signal);
    },
    async openTerminal(signal) {
      return (await rpc("terminal.open", interaction, signal)).id;
    },
    async closeTerminal(id) {
      await rpc("terminal.close", { id }, AbortSignal.timeout(10000));
    },
    async attachTerminal(id, onOutput, onClose, signal) {
      let stopped = false,
        seq = 0;
      const stop = () => {
        stopped = true;
      };
      signal.addEventListener("abort", stop, { once: true });
      void (async () => {
        try {
          while (!stopped) {
            const r = await rpc("terminal.read", { id, offset: seq }, signal);
            if (r.output) onOutput(r.output);
            seq = r.offset;
            if (r.closed) break;
            await delay(300, undefined, { signal });
          }
        } catch {
        } finally {
          signal.removeEventListener("abort", stop);
          onClose();
        }
      })();
      const send = async (op: string, payload: unknown) => {
        try {
          await rpc(op, payload, signal);
        } catch (e) {
          stopped = true;
          onClose();
          throw e;
        }
      };
      return {
        input(text) {
          return send("terminal.input", { id, text });
        },
        resize(cols, rows) {
          return send("terminal.resize", { id, cols, rows });
        },
        disconnect: stop,
      } satisfies TerminalConnection;
    },
  };
  return { executor, check, release: async () => {}, cwd: "." };
}
