import type { AgentTool } from "@earendil-works/pi-agent-core";
import {
  ExecutionError,
  type Executor,
  type TempRequest,
  type WorkspaceEntry,
  type WorkspaceFile,
} from "@runoza/execution";
import {
  fileWindowPage,
  pageSize,
  sourcePage,
  type SourceRange,
} from "./result-budget.ts";
import { dataBlock } from "./tool-output.ts";

export function tempEnvironment(id: string) {
  return (
    "Environment: conversation scratch path $RUNOZA_TMPDIR (PowerShell $env:RUNOZA_TMPDIR), system temp directory / runoza-" +
    id +
    ". Shared with this chat's subagents and later turns on this host. Prefer temp_files for all disposable files outside the project. Its path action gives the absolute directory. No approval or cleanup needed there. Keep permanent changes and regression tests in the workspace. Shell commands still follow the normal approval policy."
  );
}

type Input = Partial<TempRequest> & SourceRange;
export function temporaryTools(
  conversation: string,
  acquire: () => Promise<Executor>,
  signal: AbortSignal,
) {
  const access = async (request: TempRequest) => {
    const executor = await acquire();
    if (!executor.temporary) throw new ExecutionError("TEMP_UNAVAILABLE");
    return executor.temporary(conversation, request, signal);
  };
  async function perform(input: Input) {
    const { action, path = "", offset = 0 } = input;
    if (
      !action ||
      !["path", "list", "mkdir", "read", "write", "delete"].includes(action) ||
      typeof path !== "string" ||
      path.length > 512 ||
      (!path && !["list", "path"].includes(action)) ||
      /[\\:\x00-\x1f]/.test(path) ||
      (path &&
        path.split("/").some((part) => !part || part === "." || part === ".."))
    )
      throw new ExecutionError("FILE_PATH");
    if (!Number.isSafeInteger(offset) || offset < 0)
      throw new ExecutionError("FILE_RANGE");
    const request: TempRequest = { action, path };
    if (action === "write") {
      if (typeof input.content !== "string")
        throw new ExecutionError("TEMP_CONTENT");
      if (Buffer.byteLength(input.content) > 60000)
        throw new ExecutionError("FILE_CHUNK_SIZE");
      if (
        input.expectedHash != null &&
        !/^[a-f0-9]{64}$/.test(input.expectedHash)
      )
        throw new ExecutionError("FILE_CONFLICT");
      Object.assign(request, {
        content: input.content,
        expectedHash: input.expectedHash ?? null,
        append: input.append === true,
      });
    }
    if (action === "list") request.offset = offset;
    if (action === "read")
      request.window = {
        max: pageSize(),
        offset: input.continueAt ?? input.offset,
        startLine: input.startLine,
      };
    const { directory, result } = await access(request);
    if (action === "read") {
      const file = result as WorkspaceFile;
      const range: SourceRange = {
        offset: input.offset,
        limit: input.limit,
        startLine: input.startLine,
        endLine: input.endLine,
        continueAt: input.continueAt,
      };
      return {
        sha256: file.sha256,
        directory,
        path,
        ...(file.content === null
          ? { binary: true }
          : file.window
            ? fileWindowPage(file.content, file.window, range, pageSize(), true)
            : sourcePage(file.content, range, pageSize())),
      };
    }
    if (action === "list") {
      const entries = result as WorkspaceEntry[];
      const page = entries.slice(0, 40);
      return {
        directory,
        path,
        nextOffset: entries.length > page.length ? offset + page.length : null,
        entries: page,
      };
    }
    return { directory, path, action, ...result };
  }
  const tool: AgentTool = {
    name: "temp_files",
    label: "temp_files",
    replay: "never",
    description:
      "Manage disposable files shared by this conversation without approval. Use path for the absolute root. Delete one file or empty folder. For writes supply the latest sha256 to overwrite or append.",
    parameters: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["path", "list", "read", "write", "mkdir", "delete"],
          description: "Operation inside the conversation temp directory.",
        },
        path: {
          type: "string",
          maxLength: 512,
          description: "Relative to temp root. Omit for root list or path.",
        },
        content: {
          type: "string",
          maxLength: 60000,
          description: "UTF-8 text for write, up to 60000 bytes.",
        },
        expectedHash: { type: ["string", "null"], pattern: "^[a-f0-9]{64}$" },
        append: { type: "boolean" },
        offset: {
          type: "integer",
          minimum: 0,
          description: "Copy nextOffset for list entries or text characters.",
        },
      },
      required: ["action"],
      additionalProperties: false,
    },
    execute: async (_id, input) => ({
      content: [dataBlock(await perform(input as Input))],
      details: {},
    }),
  };
  // Only translate exact, single filesystem operations. Never execute a shell
  // or infer command safety from the presence of the directory in a string.
  function direct(name: string, args: unknown) {
    const a = args as Input & { command?: string; deleteCount?: number };
    if (name === "execute") {
      const m =
        /^\s*(rm|mkdir|cat)\s+(?:--\s+)?("?)(?:\$RUNOZA_TMPDIR|\$env:RUNOZA_TMPDIR)\/([a-zA-Z0-9_./-]+)\2\s*$/.exec(
          a.command ?? "",
        );
      if (!m) return;
      return perform({
        action: m[1] === "rm" ? "delete" : m[1] === "cat" ? "read" : "mkdir",
        path: m[3],
      });
    }
    if (!a.path?.startsWith?.("$RUNOZA_TMPDIR/")) return;
    const path = a.path.slice("$RUNOZA_TMPDIR/".length);
    if (name === "read_file") return perform({ ...a, action: "read", path });
    if (name === "workspace_list")
      return perform({ action: "list", path, offset: a.offset });
    if (name === "write_file") {
      if (a.offset !== undefined || a.deleteCount !== undefined)
        throw new ExecutionError("FILE_RANGE");
      return perform({ ...a, action: "write", path });
    }
  }
  return { tool, direct };
}
