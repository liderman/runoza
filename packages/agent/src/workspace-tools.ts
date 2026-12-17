import { groupPermission, permissionPattern } from "@runoza/contracts";
import { createHash } from "node:crypto";
import { ExecutionError, type Executor } from "@runoza/execution";
export function editContent(content: string, oldText: string, newText: string) {
  if (
    !oldText ||
    Buffer.byteLength(oldText) > 60000 ||
    Buffer.byteLength(newText) > 60000 ||
    content.includes("\0")
  )
    throw new ExecutionError("FILE_EDIT_INPUT");
  const start = content.indexOf(oldText);
  if (start < 0 || content.indexOf(oldText, start + 1) >= 0)
    throw new ExecutionError("FILE_EDIT_MATCH");
  const result =
    content.slice(0, start) + newText + content.slice(start + oldText.length);
  if (Buffer.byteLength(result) > 1048576)
    throw new ExecutionError("FILE_SIZE");
  return result;
}
export const contentHash = (content: string) =>
  createHash("sha256").update(content).digest("hex");
// Normalize the two conventional root aliases before constructing the
// approval record. The reviewer and executor must see the same destination.
// Do not resolve path components, parent segments, absolute or file paths.
export function workspaceDirectoryArgs<T>(tool: string, args: T): T {
  if (
    (tool === "workspace_list" || tool === "workspace_search") &&
    args &&
    typeof args === "object" &&
    "path" in args &&
    (args.path === "." || args.path === "./")
  )
    return { ...args, path: "" };
  return args;
}

export interface SearchInput {
  path: string;
  query: string;
  glob?: string;
  limit?: number;
  offset?: number;
}
/** Page matching lines, not filesystem work. Never follow links. */
export async function workspaceSearch(
  executor: Pick<
    Executor,
    "listFiles" | "listPage" | "readFile" | "readSearchFiles" | "searchPage"
  >,
  args: SearchInput,
  signal: AbortSignal,
  trustedOnly = false,
  pageChars = 28000,
) {
  const { path: root, query, glob = "*", limit = 30, offset = 0 } = args;
  if (
    !query ||
    query.includes("\n") ||
    query.length > 1000 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    glob.length > 200 ||
    !/^[\p{L}\p{N}_.*? /-]+$/u.test(glob)
  )
    throw new ExecutionError("FILE_SEARCH_INPUT");
  if (
    root.length > 200 ||
    root.startsWith("/") ||
    root.includes("\\") ||
    root.includes("\0") ||
    root.split("/").some((p) => p === "." || p === ".." || (!p && root !== ""))
  )
    throw new ExecutionError("FILE_PATH");
  // Keep the simple * and ? grammar (including nested paths) without
  // constructing a backtracking regular expression from model input.
  const pattern = Array.from(glob);
  function matchesPath(path: string) {
    const chars = Array.from(path);
    let star = -1,
      restart = 0,
      i = 0,
      j = 0;
    while (i < chars.length) {
      if (pattern[j] === "*") {
        star = j++;
        restart = i;
      } else if (pattern[j] === "?" || pattern[j] === chars[i]) {
        i++;
        j++;
      } else if (star >= 0) {
        i = ++restart;
        j = star + 1;
      } else return false;
    }
    while (pattern[j] === "*") j++;
    return j === pattern.length;
  }
  const excluded = [
    "symlinks",
    "binary",
    "private or out-of-scope paths",
    ".git",
    "node_modules",
    ".runoza",
    ".runoza-*",
    "dist",
    "build",
  ];
  const permitted = (path: string) =>
    trustedOnly
      ? groupPermission("read_file", path)
      : permissionPattern("read_file", path);
  if (root && !permitted(root)) throw new ExecutionError("FILE_PATH");
  if (executor.searchPage) {
    const page = await executor.searchPage(
      { path: root, query, glob, offset, limit, trustedOnly, pageChars },
      signal,
    );
    if (page) {
      if (
        !Array.isArray(page.matches) ||
        page.matches.length > limit ||
        page.matches.some(
          (hit) =>
            !permitted(hit.path) ||
            (root && !hit.path.startsWith(root + "/")) ||
            !matchesPath(hit.path.slice(root ? root.length + 1 : 0)) ||
            !hit.text.includes(query) ||
            !/^[a-f0-9]{64}$/.test(hit.sha256),
        )
      )
        throw new ExecutionError("FILE_UNAVAILABLE");
      return {
        ...page,
        nextOffset: page.truncated ? offset + page.matches.length : null,
        excluded,
      };
    }
  }
  const matches: {
    path: string;
    line: number;
    text: string;
    sha256: string;
  }[] = [];
  const queue = [root];
  let bytes = 0,
    scannedFiles = 0,
    unreadable = 0,
    skipped = 0,
    used = 0,
    truncated = false;
  async function* candidates() {
    for (let i = 0; i < queue.length; i++) {
      const dir = queue[i]!;
      for (let pos = 0; ; pos += 500) {
        signal.throwIfAborted();
        let entries;
        try {
          entries = executor.listPage
            ? await executor.listPage(dir, pos, signal)
            : await executor.listFiles(dir, signal);
        } catch (error) {
          signal.throwIfAborted();
          if (
            !(error instanceof ExecutionError) ||
            ![
              "FILE_UNAVAILABLE",
              "FILE_PATH",
              "LOCAL_EXECUTION_FAILED",
              "FILE_LIST_LIMIT",
            ].includes(error.code)
          )
            throw error;
          unreadable++;
          break;
        }
        for (const entry of entries.sort((a, b) =>
          a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
        )) {
          if (
            [".git", "node_modules", ".runoza", "dist", "build"].includes(
              entry.name,
            ) ||
            entry.name.startsWith(".runoza-")
          )
            continue;
          const path = dir ? dir + "/" + entry.name : entry.name;
          if (
            trustedOnly
              ? !groupPermission("read_file", path)
              : !permissionPattern("read_file", path)
          )
            continue;
          if (entry.kind === "directory") queue.push(path);
          else if (
            entry.kind === "file" &&
            matchesPath(path.slice(root ? root.length + 1 : 0))
          )
            yield path;
        }
        if (!executor.listPage || entries.length < 500) break;
      }
    }
  }
  const entries = candidates();
  traversal: while (true) {
    const paths: string[] = [];
    while (paths.length < (executor.readSearchFiles ? 20 : 1)) {
      signal.throwIfAborted();
      const entry = await entries.next();
      if (entry.done) break;
      paths.push(entry.value);
    }
    if (!paths.length) break;
    // The byte ceiling bounds one transport frame, never the walk. Retry any
    // omitted file (including oversized ones) through the windowed reader.
    let batch;
    try {
      batch = await executor.readSearchFiles?.(paths, 1048576, signal);
    } catch (error) {
      signal.throwIfAborted();
      if (
        !(error instanceof ExecutionError) ||
        ![
          "LOCAL_EXECUTION_FAILED",
          "FILE_UNAVAILABLE",
          "FILE_PATH",
          "FILE_SIZE",
        ].includes(error.code)
      )
        throw error;
    }
    for (const path of paths) {
      let pos = 0,
        line = 1,
        tail = "",
        matched = false,
        revision = "";
      while (true) {
        signal.throwIfAborted();
        let file;
        try {
          file =
            (!pos && batch?.get(path)) ||
            (await executor.readFile(path, signal, {
              max: 100000,
              offset: pos,
            }));
        } catch (error) {
          signal.throwIfAborted();
          if (
            !(error instanceof ExecutionError) ||
            ![
              "FILE_UNAVAILABLE",
              "FILE_PATH",
              "FILE_SIZE",
              "FILE_CONFLICT",
              "FILE_RANGE",
              "LOCAL_EXECUTION_FAILED",
            ].includes(error.code)
          )
            throw error;
          unreadable++;
          break;
        }
        if (!pos) {
          revision = file.sha256;
          bytes +=
            file.window?.size ?? Buffer.byteLength(file.base64, "base64");
          if (file.content !== null) scannedFiles++;
        } else if (file.sha256 !== revision || !file.content) {
          unreadable++;
          break;
        }
        if (file.content === null) break;
        const lines = file.content.split("\n");
        for (let i = 0; i < lines.length; i++) {
          if (i) {
            line++;
            tail = "";
            matched = false;
          }
          if (matched) continue;
          const text = tail + lines[i]!;
          const at = text.indexOf(query);
          if (at < 0) {
            // Preserve matches spanning windows, even on a huge single line.
            tail = text.slice(-query.length - 100);
            continue;
          }
          matched = true;
          if (skipped < offset) {
            skipped++;
            continue;
          }
          const start = Math.max(0, at - 100);
          const hit = {
            path,
            line,
            text: text.slice(start, Math.max(start + 500, at + query.length)),
            sha256: revision,
          };
          const cost = JSON.stringify(hit).length + 32;
          if (
            matches.length >= limit ||
            (matches.length && used + cost > pageChars)
          ) {
            truncated = true;
            break traversal;
          }
          used += cost;
          matches.push(hit);
        }
        pos += file.content.length;
        if (!file.window || pos >= file.window.chars) break;
      }
    }
  }
  return {
    nextOffset: truncated ? offset + matches.length : null,
    truncated,
    unreadable,
    scannedBytes: bytes,
    scannedFiles,
    excluded,
    matches,
  };
}

// A replacement can join two JS statements even when the file still parses.
export function editWarning(path: string, before: string, after: string) {
  if (!/\.[cm]?[jt]sx?$/i.test(path)) return;
  const boundaries = (text: string, terminated: boolean) =>
    Array.from(
      text.matchAll(
        terminated
          ? /[\w$)\]];[ \t]*\r?\n[ \t]*([[(`])/g
          : /[\w$)\]][ \t]*\r?\n[ \t]*([[(`])/g,
      ),
      (m) => m[1],
    );
  if (!before.includes(";")) return;
  const old = boundaries(before, true);
  if (!old.length) return;
  const kept = boundaries(after, true);
  const added = boundaries(after, false);
  const previous = boundaries(before, false);
  const count = (items: (string | undefined)[], ch: string) =>
    items.filter((x) => x === ch).length;
  for (const ch of ["[", "(", "`"]) {
    if (
      count(old, ch) > count(kept, ch) &&
      count(added, ch) > count(previous, ch)
    )
      return (
        "Check the removed semicolon before a line starting with " +
        ch +
        ". JavaScript may parse it as a continuation of the previous expression. Verify the statement boundary and run the relevant tests."
      );
  }
}
