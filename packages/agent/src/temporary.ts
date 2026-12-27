import { createHash } from "node:crypto";
import { planEdit } from "./file-edit.ts";
import { workspaceSearch, type SearchInput } from "./workspace-tools.ts";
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

export function tempEnvironment(id: string) {
  return (
    "Environment: conversation scratch path $RUNOZA_TMPDIR (PowerShell $env:RUNOZA_TMPDIR). The host assigns the directory named runoza-" +
    id +
    ". Shared with this chat's subagents and later turns on this host. Use this directory for disposable files with read_file, write_file, edit_file, workspace_list, workspace_search or execute. For scratch files pass the literal path $RUNOZA_TMPDIR/example.txt to write_file to create a new file. This creates missing parent directories. Use that variable in commands too. Do not guess /tmp or ../tmp paths. Keep permanent changes in the workspace. Leave temporary files here for system cleanup."
  );
}

type Input = Partial<TempRequest> &
  SourceRange & {
    deleteCount?: number;
    oldText?: string;
    newText?: string;
    command?: string;
  };
export function temporaryTools(
  conversation: string,
  acquire: () => Promise<Executor>,
  signal: AbortSignal,
) {
  let directory: string | undefined;
  // Only a complete file written by this run is evidence for a reviewer.
  // Never read arbitrary operands, older conversations or partial writes.
  const produced = new Map<string, string>();
  async function reviewSource(operand: string) {
    const path = relative(operand);
    if (!path) return;
    const sha256 = produced.get(path);
    if (!sha256) return;
    const file = (await access({ action: "read", path, window: { max: 8192 } }))
      .result as WorkspaceFile;
    if (
      file.sha256 !== sha256 ||
      !file.content ||
      createHash("sha256").update(file.content).digest("hex") !== sha256
    )
      return;
    return { path: operand, sha256, content: file.content };
  }
  const access = async (request: TempRequest) => {
    const executor = await acquire();
    if (!executor.temporary) throw new ExecutionError("TEMP_UNAVAILABLE");
    const response = await executor.temporary(conversation, request, signal);
    directory = response.directory;
    return response;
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
      if (input.offset !== undefined || input.deleteCount !== undefined) {
        if (
          !Number.isSafeInteger(input.deleteCount ?? 0) ||
          (input.deleteCount ?? 0) < 0 ||
          input.append ||
          !input.expectedHash
        )
          throw new ExecutionError("FILE_RANGE");
        request.splice = { offset, deleteCount: input.deleteCount ?? 0 };
      }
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
    if (action === "write" || action === "delete") {
      produced.delete(path);
      if (
        action === "write" &&
        !request.append &&
        !request.splice &&
        request.content &&
        Buffer.byteLength(request.content) <= 8192 &&
        result &&
        "sha256" in result &&
        result.sha256 &&
        createHash("sha256").update(request.content).digest("hex") ===
          result.sha256
      )
        produced.set(path, result.sha256);
    }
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
  function relative(raw: string) {
    const value = raw.replaceAll("\\", "/");
    for (const root of [
      "$RUNOZA_TMPDIR",
      "$env:RUNOZA_TMPDIR",
      "${RUNOZA_TMPDIR}",
      "%RUNOZA_TMPDIR%",
      directory?.replaceAll("\\", "/"),
    ]) {
      if (!root) continue;
      if (value === root) return "";
      if (value.startsWith(root + "/")) return value.slice(root.length + 1);
    }
  }
  async function route(name: string, path: string, a: Input) {
    if (
      path.length > 512 ||
      /[\\:\x00-\x1f]/.test(path) ||
      (path &&
        path.split("/").some((part) => !part || part === "." || part === ".."))
    )
      throw new ExecutionError("FILE_PATH");
    if (name === "edit_file") {
      if (
        !a.expectedHash ||
        typeof a.oldText !== "string" ||
        typeof a.newText !== "string"
      )
        throw new ExecutionError("FILE_EDIT_INPUT");
      const file = (await access({ action: "read", path }))
        .result as WorkspaceFile;
      if (file.sha256 !== a.expectedHash)
        throw new ExecutionError("FILE_CONFLICT");
      if (file.content === null) throw new ExecutionError("FILE_EDIT_INPUT");
      const edit = planEdit(file.content, a.oldText, a.newText);
      return perform({
        action: "write",
        path,
        offset: edit.offset,
        deleteCount: edit.deleteCount,
        expectedHash: a.expectedHash,
        content: edit.newText,
      });
    }
    if (name === "workspace_search") {
      const list = async (path: string, offset = 0) =>
        (await access({ action: "list", path, offset }))
          .result as WorkspaceEntry[];
      const local = {
        listFiles: (path: string) => list(path),
        listPage: (path: string, offset: number) => list(path, offset),
        readFile: async (
          path: string,
          _signal: AbortSignal,
          window?: TempRequest["window"],
        ) =>
          (await access({ action: "read", path, window }))
            .result as WorkspaceFile,
      };
      const result = await workspaceSearch(
        local,
        { ...(a as SearchInput), path },
        signal,
        false,
        pageSize(),
      );
      return {
        ...result,
        matches: result.matches.map((m) => ({
          ...m,
          path: "$RUNOZA_TMPDIR/" + m.path,
        })),
      };
    }
    if (name === "workspace_list")
      return perform({ action: "list", path, offset: a.offset });
    return perform({
      ...a,
      action: name === "read_file" ? "read" : "write",
      path,
    });
  }
  function direct(name: string, args: unknown) {
    const a = args as Input;
    if (name === "execute") {
      // Translate only entire, literal commands into scoped file operations.
      // No shell code is executed through this path.
      const m =
        /^\s*(rm(?:[ \t]+-f)?|rmdir|mkdir(?:[ \t]+-p)?|cat|ls)\s+(?:--\s+)?("?)([^\r\n";&|<>]+)\2\s*$/.exec(
          a.command ?? "",
        );
      if (!m) return;
      const path = relative(m[3]!);
      if (path === undefined || !/^[a-zA-Z0-9_./-]*$/.test(path)) return;
      return perform({
        action:
          m[1] === "ls"
            ? "list"
            : m[1]!.split(/\s/)[0] === "rm" || m[1] === "rmdir"
              ? "delete"
              : m[1] === "cat"
                ? "read"
                : "mkdir",
        path,
      });
    }
    if (
      ![
        "read_file",
        "write_file",
        "edit_file",
        "workspace_list",
        "workspace_search",
      ].includes(name) ||
      typeof a.path !== "string"
    )
      return;
    if (/^(?:\.\.[\\/])+(?:tmp|temp)[\\/]/i.test(a.path))
      throw new ExecutionError("TEMP_PATH");
    const path = relative(a.path);
    if (path !== undefined) return route(name, path, a);
    if (
      a.path
        .replaceAll("\\", "/")
        .split("/")
        .includes("runoza-" + conversation)
    )
      return (
        directory ? Promise.resolve() : access({ action: "path", path: "" })
      ).then(() => {
        const resolved = relative(a.path!);
        if (resolved === undefined) throw new ExecutionError("TEMP_PATH");
        return route(name, resolved, a);
      });
  }
  return {
    direct,
    perform,
    reviewSource,
    get directory() {
      return directory;
    },
  };
}
