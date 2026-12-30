export { callBuiltinMcp, type BuiltinTool } from "./builtin-mcp.ts";
export {
  mcpAllowedOrigins,
  mcpNetworkSettings,
  normalizeMcpOrigins,
} from "./mcp-network.ts";
import { FileSession } from "./file-session.ts";
import WebSocket from "ws";
import { inSpan, failure } from "@runoza/telemetry";
import { desktopScope, desktopLease } from "./desktop.ts";
export { desktopScope, desktopLease } from "./desktop.ts";
export {
  desktopBrowserAction,
  desktopBrowserScope,
} from "./desktop-browser.ts";
import { secretBox } from "@runoza/auth";
import {
  fileOperation,
  observeFileHashes,
  readSearchFiles,
  type WorkspaceEntry,
  type WorkspaceFile,
  type FileWindow,
} from "./files.ts";
export { delivery, downloadPart, snapshotBytes } from "./delivery.ts";
export type { WorkspaceEntry, WorkspaceFile } from "./files.ts";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { sql, type Database } from "@runoza/db";
// The command is a single quoted argument, never parsed by the outer
// shell. Use the same interpreter for syntax validation and dispatch.
// $0 is /bin/sh on a normal terminal, bash on a per-user terminal.
export function checkedShellCommand(command: string) {
  const script = "'" + command.replaceAll("'", "'\\''") + "'";
  return (
    "set -- " +
    script +
    "\n" +
    'if ! "$0" -n -c "$1"; then echo "SHELL_SYNTAX. Nothing executed. Correct the shell syntax and supply tool options as separate fields." >&2; exit 2; fi\n' +
    'exec "$0" -c "$1"'
  );
}
export const maxCommandTimeout = 600_000;
export type ShellOptions = { timeout?: number };
export function commandTimeout(options?: ShellOptions) {
  const ms = options?.timeout ?? 60_000;
  if (!Number.isSafeInteger(ms) || ms < 1 || ms > maxCommandTimeout)
    throw new ExecutionError("INVALID_COMMAND_TIMEOUT");
  return ms;
}
export interface CommandResult {
  environment?: string;
  output: string;
  exitCode: number;
}
export interface TerminalConnection {
  input(data: string): void | Promise<void>;
  resize(cols: number, rows: number): void | Promise<void>;
  disconnect(): void;
}
export type TempRequest = {
  action: "path" | "read" | "list" | "mkdir" | "delete" | "write";
  path: string;
  offset?: number;
  window?: FileWindow;
  content?: string;
  expectedHash?: string | null;
  append?: boolean;
  splice?: { offset: number; deleteCount: number };
};
export type TempResponse = {
  directory: string;
  result?: WorkspaceFile | WorkspaceEntry[] | { sha256?: string };
};
export type LiteralSearch = {
  path: string;
  query: string;
  before?: number;
  after?: number;
  glob: string;
  offset: number;
  limit: number;
  pageChars: number;
  trustedOnly: boolean;
};
export type SearchHit = {
  path: string;
  line: number;
  matchedLines?: number[];
  text: string;
  sha256: string;
  startLine?: number;
  endLine?: number;
  clipped?: boolean;
};
export type SearchPage = {
  matches: SearchHit[];
  truncated: boolean;
  unreadable: number;
  scannedFiles: number;
  scannedBytes: number;
};
export interface Executor {
  fileSession?: FileSession;

  searchPage?(
    request: LiteralSearch,
    signal: AbortSignal,
  ): Promise<SearchPage | null>;

  temporary?(
    conversation: string,
    request: TempRequest,
    signal: AbortSignal,
  ): Promise<TempResponse>;
  readonly workspaceRoot?: string;
  workspaceMembership?(
    paths: string[],
    signal: AbortSignal,
  ): Promise<boolean[]>;
  installBytes?(
    path: string,
    bytes: Buffer,
    expectedHash: string | null,
    signal: AbortSignal,
  ): Promise<void>;
  mcpRequest?(
    sessionId: string,
    command: string[],
    method: "tools/list" | "tools/call" | "close" | "form/answer",
    params: unknown,
    signal: AbortSignal,
    configuration?: {
      source?: string;
      cwd?: string;
      envRefs?: Record<string, string>;
    },
  ): Promise<any>;
  listFiles(path: string, signal: AbortSignal): Promise<WorkspaceEntry[]>;
  listPage?(
    path: string,
    offset: number,
    signal: AbortSignal,
  ): Promise<WorkspaceEntry[]>;
  observeWorkspace?(signal: AbortSignal): Promise<Map<string, string> | null>;
  readSearchFiles?(
    paths: string[],
    bytes: number,
    signal: AbortSignal,
  ): Promise<Map<string, WorkspaceFile> | null>;
  observeHashes?(
    paths: string[],
    signal: AbortSignal,
  ): Promise<Map<string, string> | null>;
  readFile(
    path: string,
    signal: AbortSignal,
    window?: FileWindow,
  ): Promise<WorkspaceFile>;
  writeFile(
    path: string,
    content: string,
    expectedHash: string | null,
    signal: AbortSignal,
    append?: boolean,
    splice?: { offset: number; deleteCount: number },
  ): Promise<void | string>;
  mkdir(path: string, signal: AbortSignal): Promise<void>;
  openTerminal(signal: AbortSignal): Promise<string>;
  attachTerminal(
    id: string,
    onOutput: (data: string) => void,
    onClose: () => void,
    signal: AbortSignal,
  ): Promise<TerminalConnection>;
  closeTerminal(id: string): Promise<void>;

  execute(
    command: string,
    signal: AbortSignal,
    onOutput: (text: string) => Promise<void>,
    shell?: ShellOptions,
  ): Promise<CommandResult>;
}
export interface EnvironmentLease {
  cwd?: string;
  executor: Executor;
  check(): Promise<void>;
  release(retain?: boolean): Promise<void>;
}
// This is review evidence, never a capability. A remote host resolves paths
// against its own root. No user command or file contents enter the probe.
export async function workspaceOperands(
  lease: Pick<EnvironmentLease, "cwd" | "executor" | "check">,
  paths: string[],
  signal: AbortSignal,
) {
  const { executor, cwd } = lease;
  if (!paths.length || paths.length > 64) return [];
  await lease.check();
  if (executor.workspaceMembership) {
    const membership = await executor.workspaceMembership(paths, signal);
    return paths.filter((_, i) => membership[i] === true);
  }
  const root = cwd ?? "/tmp/workspace";
  if (
    !root.startsWith("/") ||
    root !== (executor.workspaceRoot ?? "/tmp/workspace")
  )
    return [];
  const local: string[] = [],
    nested: string[] = [];
  for (const original of paths) {
    const path = original.replace(/\/+$/, "");
    if (path === root) local.push(original);
    else if (path.startsWith(root + "/") && !path.split("/").includes(".."))
      nested.push(original);
  }
  if (nested.length) {
    const matches = await fileOperation<boolean[]>(
      executor,
      "contains",
      "",
      {
        paths: nested.map((p) => p.slice(root.length + 1).replace(/\/+$/, "")),
      },
      signal,
    );
    local.push(...nested.filter((_, i) => matches[i] === true));
  }
  return local;
}
export interface EnvironmentProvider {
  // Inspect a current workspace without provisioning a new one on a pending action.
  inspect?(
    runId: string,
  ): Promise<Pick<EnvironmentLease, "cwd" | "executor" | "check">>;
  acquire(runId: string, signal: AbortSignal): Promise<EnvironmentLease>;
  sweep(): Promise<void>;
}
export class ExecutionError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
export class CommandOutcomeUnknown extends ExecutionError {
  constructor(readonly phase: "start" | "status" | "timeout" | "exit") {
    super(phase === "timeout" ? "EXECUTION_TIMEOUT" : "EXECUTION_UNKNOWN");
  }
}
export interface TerminalConfig {
  workspaceRoot?: string;
  userId?: string;
  sessionId?: string;
  id: string;
  url: string;
  token: string;
  generation: string;
}
export function terminalConfig(
  raw = process.env.TERMINAL_POOL ?? "[]",
): TerminalConfig[] {
  const entries: TerminalConfig[] = JSON.parse(raw);
  if (!Array.isArray(entries) || entries.length > 20)
    throw Error("Invalid TERMINAL_POOL");
  const ids = new Set<string>(),
    urls = new Set<string>();
  for (const e of entries) {
    const u = new URL(e.url);
    if (
      !/^[a-z0-9-]{1,40}$/.test(e.id) ||
      !/^[-a-f0-9]{36}$/.test(e.generation) ||
      e.token.length < 32 ||
      !["http:", "https:"].includes(u.protocol) ||
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      u.pathname !== "/" ||
      ids.has(e.id) ||
      urls.has(u.origin)
    )
      throw Error("Invalid TERMINAL_POOL");
    ids.add(e.id);
    urls.add(u.origin);
  }
  return entries;
}
export class OpenTerminalAdapter implements Executor {
  constructor(
    private config: TerminalConfig,
    private check: () => Promise<void>,
  ) {
    this.fileSession = this.createSession();
  }
  readonly fileSession?: FileSession;
  private createSession() {
    if (!this.config.url) return;
    return new FileSession({
      start: async (signal) =>
        (await this.api("/api/terminals", "POST", undefined, signal)).id,
      attach: (...args) => this.attachTerminal(...args),
      close: (id) => this.closeTerminal(id),
      check: () => this.check(),
    });
  }
  get workspaceRoot() {
    return this.config.workspaceRoot ?? "/tmp/workspace";
  }
  private scopeHeaders() {
    return {
      ...(this.config.userId ? { "X-User-Id": this.config.userId } : {}),
      ...(this.config.sessionId
        ? { "X-Session-Id": this.config.sessionId }
        : {}),
    };
  }
  async api(path: string, method: string, body: unknown, signal: AbortSignal) {
    const r = await fetch(this.config.url + path, {
      method,
      headers: {
        authorization: "Bearer " + this.config.token,
        ...this.scopeHeaders(),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    });
    if (!r.ok) throw new ExecutionError("EXECUTION_UNKNOWN");
    const reader = r.body!.getReader();
    let text = "";
    const decoder = new TextDecoder();
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        text += decoder.decode(chunk.value, { stream: true });
        if (text.length > 2000000) throw new ExecutionError("OUTPUT_LIMIT");
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    return JSON.parse(text) as {
      id: string;
      status: string;
      output: { data: string }[];
      next_offset: number;
      exit_code: number | null;
    };
  }
  private tempRoots = new Map<string, Promise<string>>();
  async temporary(
    conversation: string,
    request: TempRequest,
    signal: AbortSignal,
  ) {
    if (!/^[a-f0-9-]{36}$/.test(conversation))
      throw new ExecutionError("FILE_PATH");
    const { action, path, ...args } = request;
    let root = this.tempRoots?.get(conversation);
    if (!root) {
      root = fileOperation<string>(
        this,
        "temp",
        "",
        { conversation },
        signal,
      ).catch((error) => {
        this.tempRoots?.delete(conversation);
        throw error;
      });
      this.tempRoots?.set(conversation, root);
    }
    const directory = await root;
    if (action === "path") return { directory };
    const result = await fileOperation<TempResponse["result"]>(
      this,
      action,
      path,
      { ...args, conversation },
      signal,
    );
    return { directory, result };
  }
  searchPage(request: LiteralSearch, signal: AbortSignal) {
    return fileOperation<SearchPage>(
      this,
      "search",
      request.path,
      { search: request },
      signal,
    );
  }
  readSearchFiles(paths: string[], bytes: number, signal: AbortSignal) {
    return readSearchFiles(this, paths, bytes, signal);
  }
  observeHashes(paths: string[], signal: AbortSignal) {
    return observeFileHashes(this, paths, signal);
  }
  listPage(path: string, offset: number, signal: AbortSignal) {
    return fileOperation<WorkspaceEntry[]>(
      this,
      "list",
      path,
      { offset },
      signal,
    );
  }
  listFiles(path: string, signal: AbortSignal) {
    return fileOperation<WorkspaceEntry[]>(this, "list", path, {}, signal);
  }
  readFile(path: string, signal: AbortSignal, window?: FileWindow) {
    return fileOperation<WorkspaceFile>(this, "read", path, { window }, signal);
  }
  async writeFile(
    path: string,
    content: string,
    expectedHash: string | null,
    signal: AbortSignal,
    append = false,
    splice?: { offset: number; deleteCount: number },
  ) {
    return (
      await fileOperation<{ sha256: string }>(
        this,
        "write",
        path,
        { content, expectedHash, append, splice },
        signal,
      )
    ).sha256;
  }
  async mkdir(path: string, signal: AbortSignal) {
    await fileOperation(this, "mkdir", path, {}, signal);
  }
  async openTerminal(signal: AbortSignal) {
    await this.check();
    if (this.config.workspaceRoot)
      await this.api(
        "/files/cwd",
        "POST",
        { path: this.workspaceRoot },
        signal,
      );
    return (await this.api("/api/terminals", "POST", undefined, signal)).id;
  }
  async closeTerminal(id: string) {
    await this.check();
    await this.api(
      "/api/terminals/" + encodeURIComponent(id),
      "DELETE",
      undefined,
      AbortSignal.timeout(5000),
    );
  }
  async attachTerminal(
    id: string,
    onOutput: (data: string) => void,
    onClose: () => void,
    signal: AbortSignal,
  ): Promise<TerminalConnection> {
    await this.check();
    signal.throwIfAborted();
    const ws = new WebSocket(
      this.config.url.replace(/^http/, "ws") +
        "/api/terminals/" +
        encodeURIComponent(id),
      { headers: this.scopeHeaders() },
    );
    ws.binaryType = "arraybuffer";
    const decoder = new TextDecoder();
    const stop = () => ws.close();
    signal.addEventListener("abort", stop, { once: true });
    ws.addEventListener("close", () => {
      signal.removeEventListener("abort", stop);
      onClose();
    });
    ws.addEventListener("message", (event) => {
      if (typeof event.data !== "string")
        onOutput(decoder.decode(event.data as ArrayBuffer, { stream: true }));
    });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        stop();
        reject(new ExecutionError("TERMINAL_UNAVAILABLE"));
      }, 5000);
      ws.addEventListener(
        "open",
        () => {
          clearTimeout(timer);
          ws.send(JSON.stringify({ type: "auth", token: this.config.token }));
          resolve();
        },
        { once: true },
      );
      ws.addEventListener(
        "error",
        () => {
          clearTimeout(timer);
          reject(new ExecutionError("TERMINAL_UNAVAILABLE"));
        },
        { once: true },
      );
    });
    return {
      input: (data) => {
        if (ws.readyState !== WebSocket.OPEN)
          throw new ExecutionError("TERMINAL_UNAVAILABLE");
        ws.send(new TextEncoder().encode(data));
      },
      resize: (cols, rows) =>
        ws.send(JSON.stringify({ type: "resize", cols, rows })),
      disconnect: () => ws.close(),
    };
  }
  async execute(
    command: string,
    signal: AbortSignal,
    onOutput: (text: string) => Promise<void>,
    shell?: ShellOptions,
  ) {
    return inSpan(
      "executor.execute",
      { "runoza.target": "server" },
      async () => {
        const result = await this.executeInternal(
          shell ? checkedShellCommand(command) : command,
          signal,
          onOutput,
          commandTimeout(shell),
        );
        if (result.exitCode !== 0) failure("COMMAND_FAILED");
        return result;
      },
    );
  }
  private async executeInternal(
    command: string,
    signal: AbortSignal,
    onOutput: (text: string) => Promise<void>,
    timeoutMs: number,
  ) {
    await this.check();
    signal.throwIfAborted();
    let id: string | undefined,
      output = "";
    const deadline = AbortSignal.timeout(timeoutMs);
    const limit = AbortSignal.any([signal, deadline]);
    try {
      let r = await this.api(
        "/execute?wait=0",
        "POST",
        { command, cwd: this.config.workspaceRoot ?? "/tmp" },
        limit,
      );
      id = r.id;
      for (;;) {
        output += (r.output ?? []).map((x) => x.data).join("");
        if (output.length > 2000000) throw new ExecutionError("OUTPUT_LIMIT");
        await onOutput(output);
        if (r.status !== "running") {
          if (typeof r.exit_code !== "number" || !Number.isInteger(r.exit_code))
            throw new CommandOutcomeUnknown("exit");
          return { output, exitCode: r.exit_code };
        }
        await delay(r.next_offset === 0 ? 75 : 200, undefined, {
          signal: limit,
        });
        await this.check();
        r = await this.api(
          "/execute/" +
            encodeURIComponent(id) +
            "/status?wait=0&offset=" +
            r.next_offset,
          "GET",
          undefined,
          limit,
        );
      }
    } catch (e) {
      if (id)
        await this.api(
          "/execute/" + encodeURIComponent(id) + "?force=true",
          "DELETE",
          undefined,
          AbortSignal.timeout(5000),
        ).catch(() => {});
      signal.throwIfAborted();
      if (deadline.aborted || (e instanceof Error && e.name === "TimeoutError"))
        throw new CommandOutcomeUnknown("timeout");
      if (
        e instanceof ExecutionError &&
        (e.code !== "EXECUTION_UNKNOWN" || e instanceof CommandOutcomeUnknown)
      )
        throw e;
      throw new CommandOutcomeUnknown(id ? "status" : "start");
    }
  }
}
export class PostgresEnvironmentProvider implements EnvironmentProvider {
  constructor(
    protected db: Database,
    private configs: TerminalConfig[],
    private factory: (
      c: TerminalConfig,
      check: () => Promise<void>,
    ) => Executor = (c, check) => new OpenTerminalAdapter(c, check),
    private encryptionKey = process.env.EXECUTOR_SECRETS_KEY,
  ) {}
  protected hasConfiguration() {
    return this.configs.length > 0;
  }
  async configFor(id: string): Promise<TerminalConfig> {
    const c = this.configs.find((c) => c.id === id);
    if (!c) throw new ExecutionError("CODE_NOT_CONFIGURED");
    const row = (
      await sql<{
        generation: string;
        token_ciphertext: string | null;
      }>`SELECT generation,token_ciphertext FROM execution_environments WHERE id=${id}`.execute(
        this.db,
      )
    ).rows[0];
    if (row?.token_ciphertext) {
      if (!this.encryptionKey) throw new ExecutionError("CODE_NOT_CONFIGURED");
      return {
        ...c,
        generation: row.generation,
        token: secretBox(this.encryptionKey).open(
          row.token_ciphertext,
          "executor:" + id + ":" + row.generation,
        ),
      };
    }
    return c;
  }
  async inspect(runId: string) {
    const r = (
      await sql<{
        conversation_id: string;
      }>`SELECT conversation_id FROM chat_runs WHERE id=${runId}::uuid`.execute(
        this.db,
      )
    ).rows[0];
    if (!r) throw new ExecutionError("WORKSPACE_CLOSED");
    return this.inspectWorkspace(r.conversation_id);
  }
  async inspectWorkspace(conversationId: string) {
    if (await desktopScope(this.db, conversationId))
      return desktopLease(this.db, conversationId);
    const row = (
      await sql<{
        id: string;
        generation: string;
        fence: string;
      }>`SELECT id,generation,fence FROM execution_environments WHERE conversation_id=${conversationId}::uuid AND state IN ('leased','inspection') AND expires_at>now()`.execute(
        this.db,
      )
    ).rows[0];
    if (!row) throw new ExecutionError("WORKSPACE_CLOSED");
    const c = await this.configFor(row.id);
    if (c.generation !== row.generation) throw new ExecutionError("LEASE_LOST");
    const check = async () => {
      if (
        !(
          await sql`SELECT id FROM execution_environments WHERE id=${row.id} AND conversation_id=${conversationId}::uuid AND generation=${row.generation}::uuid AND state IN ('leased','inspection') AND expires_at>now()`.execute(
            this.db,
          )
        ).rows.length
      )
        throw new ExecutionError("LEASE_LOST");
    };
    return {
      executor: this.factory(c, check),
      check,
      generation: c.generation,
      cwd: c.workspaceRoot,
    };
  }
  async sweep() {
    await sql`UPDATE execution_environments e SET state='quarantine',conversation_id=NULL,updated_at=now() WHERE backend='pool' AND ((state IN ('inspection','ready') AND conversation_id IS NOT NULL AND expires_at<now()) OR (state='leased' AND (expires_at<now() OR NOT EXISTS(SELECT 1 FROM chat_runs r WHERE r.id=e.run_id AND r.status='running' AND r.heartbeat_at>now()-interval '60 seconds'))) OR (conversation_id IS NULL AND state IN ('leased','inspection')))`.execute(
      this.db,
    );
    await sql`UPDATE code_actions a SET status=CASE WHEN a.status='running' THEN 'unknown' ELSE 'cancelled' END WHERE a.status IN ('pending','approved','running') AND NOT EXISTS(SELECT 1 FROM chat_runs r WHERE r.id=a.run_id AND r.status IN ('queued','running'))`.execute(
      this.db,
    );
  }
  async acquire(runId: string, signal: AbortSignal): Promise<EnvironmentLease> {
    const r = (
      await sql<{
        conversation_id: string;
      }>`SELECT conversation_id FROM chat_runs WHERE id=${runId}::uuid AND status='running'`.execute(
        this.db,
      )
    ).rows[0];
    if (!r) throw new ExecutionError("LEASE_LOST");
    return this.acquireWorkspace(r.conversation_id, runId, signal);
  }
  protected async prepareWorkspace(
    _conversationId: string,
    _signal: AbortSignal,
  ) {}
  protected async releaseWorkspace(
    id: string,
    generation: string,
    fence: string,
    retain: boolean,
  ) {
    await sql`UPDATE execution_environments SET state=${retain ? "inspection" : "quarantine"},conversation_id=CASE WHEN ${retain} OR backend='shared' THEN conversation_id ELSE NULL END,run_id=NULL,expires_at=now()+interval '10 minutes',updated_at=now() WHERE id=${id} AND generation=${generation}::uuid AND fence=${fence}::uuid AND state IN ('leased','inspection')`.execute(
      this.db,
    );
  }
  async acquireWorkspace(
    conversationId: string,
    runId: string | null,
    signal: AbortSignal,
  ): Promise<EnvironmentLease> {
    if (await desktopScope(this.db, conversationId))
      return desktopLease(this.db, conversationId, runId);
    if (!this.hasConfiguration())
      throw new ExecutionError("CODE_NOT_CONFIGURED");
    await sql`INSERT INTO conversation_workspaces(conversation_id) VALUES (${conversationId}::uuid) ON CONFLICT DO NOTHING`.execute(
      this.db,
    );
    const until = Date.now() + 120000;
    while (Date.now() < until) {
      signal.throwIfAborted();
      await this.sweep();
      await this.prepareWorkspace(conversationId, signal);
      const existing = (
        await sql<{
          id: string;
          state: string;
        }>`SELECT id,state FROM execution_environments WHERE conversation_id=${conversationId}::uuid`.execute(
          this.db,
        )
      ).rows[0];
      if (existing) {
        if (!runId && ["leased", "inspection"].includes(existing.state)) {
          const current = await this.inspectWorkspace(conversationId);
          return {
            ...current,
            release: async () => {
              await current.executor.fileSession?.close();
            },
          };
        }
        const c = await this.configFor(existing.id),
          fence = randomUUID();
        const row = (
          await sql`UPDATE execution_environments SET state=${runId ? "leased" : "inspection"},run_id=${runId}::uuid,fence=${fence}::uuid,expires_at=now()+CASE WHEN ${runId}::uuid IS NULL THEN interval '12 minutes' ELSE interval '65 minutes' END,updated_at=now() WHERE id=${c.id} AND conversation_id=${conversationId}::uuid AND generation=${c.generation}::uuid AND state IN ('ready','inspection') AND (${runId}::uuid IS NULL OR EXISTS(SELECT 1 FROM chat_runs WHERE id=${runId}::uuid AND status='running')) RETURNING id`.execute(
            this.db,
          )
        ).rows[0];
        if (row) {
          const check = async () => {
            if (
              !(
                await sql`SELECT e.id FROM execution_environments e WHERE e.id=${c.id} AND e.generation=${c.generation}::uuid AND e.fence=${fence}::uuid AND e.conversation_id=${conversationId}::uuid AND e.state=${runId ? "leased" : "inspection"} AND e.expires_at>now() AND (${runId}::uuid IS NULL OR EXISTS(SELECT 1 FROM chat_runs r WHERE r.id=${runId}::uuid AND r.status='running' AND r.heartbeat_at>now()-interval '60 seconds'))`.execute(
                  this.db,
                )
              ).rows.length
            )
              throw new ExecutionError("LEASE_LOST");
          };
          const executor = this.factory(c, check);
          return {
            executor,
            cwd: c.workspaceRoot,
            check,
            release: async (retain = true) => {
              await executor.fileSession?.close();
              await this.releaseWorkspace(c.id, c.generation, fence, retain);
            },
          };
        }
      } else {
        // Serialize reservations for this conversation; a slot never mounts two workspaces.
        await this.db.transaction().execute(async (trx) => {
          await sql`SELECT conversation_id FROM conversation_workspaces WHERE conversation_id=${conversationId}::uuid FOR UPDATE`.execute(
            trx,
          );
          if (
            (
              await sql`SELECT id FROM execution_environments WHERE conversation_id=${conversationId}::uuid`.execute(
                trx,
              )
            ).rows.length
          )
            return;
          await sql`UPDATE execution_environments SET conversation_id=${conversationId}::uuid,state='quarantine',updated_at=now() WHERE id=(SELECT id FROM execution_environments WHERE backend='pool' AND state='ready' AND conversation_id IS NULL ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1)`.execute(
            trx,
          );
        });
      }
      await delay(300, undefined, { signal });
    }
    throw new ExecutionError("ENVIRONMENT_BUSY");
  }
}

export class FakeExecutor implements Executor {
  readonly commands: string[] = [];
  constructor(
    private respond: (command: string) => CommandResult = () => ({
      output: "fake output",
      exitCode: 0,
    }),
  ) {}
  private files = new Map<string, string>();
  async listFiles(path: string) {
    return [...this.files.keys()]
      .filter(
        (k) =>
          k.startsWith(path ? path + "/" : "") &&
          !k.slice(path ? path.length + 1 : 0).includes("/"),
      )
      .map((k) => ({
        name: k.split("/").at(-1)!,
        kind: "file" as const,
        size: Buffer.byteLength(this.files.get(k)!),
      }));
  }
  async readFile(path: string) {
    const content = this.files.get(path);
    if (content === undefined) throw new ExecutionError("FILE_UNAVAILABLE");
    return {
      content,
      base64: Buffer.from(content).toString("base64"),
      sha256: content,
    };
  }
  async writeFile(
    path: string,
    content: string,
    expectedHash: string | null,
    _signal?: AbortSignal,
    append = false,
    splice?: { offset: number; deleteCount: number },
  ) {
    if ((this.files.get(path) ?? null) !== expectedHash)
      throw new ExecutionError("FILE_CONFLICT");
    this.files.set(
      path,
      splice && expectedHash !== null
        ? expectedHash.slice(0, splice.offset) +
            content +
            expectedHash.slice(splice.offset + splice.deleteCount)
        : (append ? (expectedHash ?? "") : "") + content,
    );
  }
  async mkdir(_path: string) {}
  async openTerminal() {
    return randomUUID();
  }
  async attachTerminal(
    _id: string,
    onOutput: (data: string) => void,
    onClose: () => void,
  ) {
    return {
      input: (data: string) => onOutput(data),
      resize: () => {},
      disconnect: onClose,
    };
  }
  async closeTerminal(_id: string) {}
  async execute(
    command: string,
    signal: AbortSignal,
    onOutput: (text: string) => Promise<void>,
  ) {
    signal.throwIfAborted();
    this.commands.push(command);
    const r = this.respond(command);
    await onOutput(r.output);
    return r;
  }
}
export {
  workspaceAccess,
  workspaceOwner,
  conversationWorkspaceAccess,
} from "./access.ts";
export {
  RemoteMcp,
  McpError,
  mcpUrl,
  mcpDestination,
  validateTools,
  stdioMcp,
} from "./mcp.ts";
export type { McpTool } from "./mcp.ts";

export type { AskForInput } from "./mcp.ts";
export { ExecutorStdioMcp } from "./stdio-session.ts";

export {
  authorizeMcpOAuth,
  oauthFetch,
  oauthProvider,
  mcpOAuthAuthorization,
  openMcpOAuth,
  sealMcpOAuth,
  persistMcpOAuth,
  revokeMcpOAuth,
} from "./mcp-oauth.ts";
export type { McpOAuthRecord } from "./mcp-oauth.ts";

export { installResource } from "./install-resource.ts";
