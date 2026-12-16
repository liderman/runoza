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
  maxBytes?: number;
}
/** Bounded traversal through the executor API; symlinks are never followed. */
export async function workspaceSearch(
  executor: Executor,
  args: SearchInput,
  signal: AbortSignal,
  trustedOnly = false,
) {
  const { path: root, query, glob = "*", limit = 30, maxBytes = 262144 } = args;
  if (
    !query ||
    query.length > 1000 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1024 ||
    maxBytes > 1048576 ||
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
  const matches: {
    path: string;
    line: number;
    text: string;
    sha256: string;
  }[] = [];
  const queue = [root];
  let bytes = 0,
    visited = 0,
    scannedFiles = 0,
    truncated = false;
  async function* candidates() {
    traversal: while (queue.length) {
      signal.throwIfAborted();
      if (visited >= 200) {
        truncated = true;
        break;
      }
      visited++;
      const dir = queue.shift()!;
      let entries;
      try {
        entries = await executor.listFiles(dir, signal);
      } catch (error) {
        signal.throwIfAborted();
        if (!(error instanceof ExecutionError)) throw error;
        truncated = true;
        continue;
      }
      for (const entry of entries.sort((a, b) =>
        a.name.localeCompare(b.name),
      )) {
        if (
          [".git", "node_modules", ".runoza", "dist", "build"].includes(
            entry.name,
          ) ||
          entry.name.startsWith(".runoza-")
        )
          continue;
        const path = dir ? `${dir}/${entry.name}` : entry.name;
        if (
          trustedOnly
            ? !groupPermission("read_file", path)
            : !permissionPattern("read_file", path)
        )
          continue;
        if (entry.kind === "directory") {
          if (path.split("/").length < 20 && queue.length < 200)
            queue.push(path);
          else truncated = true;
          continue;
        }
        if (
          entry.kind !== "file" ||
          !matchesPath(path.slice(root ? root.length + 1 : 0))
        )
          continue;
        if (visited >= 200 || matches.length >= limit) {
          truncated = true;
          break traversal;
        }
        visited++;
        if (entry.size > maxBytes - bytes) {
          truncated = true;
          continue;
        }
        yield { path, size: entry.size };
      }
    }
  }
  // Preserve sorted breadth-first order. Only already-filtered candidate
  // paths go to the server. Desktop and older executors keep single reads.
  const entries = candidates();
  traversal: while (true) {
    const paths: { path: string; size: number }[] = [];
    const width = executor.readSearchFiles ? 20 : 1;
    while (paths.length < width) {
      signal.throwIfAborted();
      const entry = await entries.next();
      if (entry.done) break;
      paths.push(entry.value);
    }
    if (!paths.length) break;
    let batch;
    if (executor.readSearchFiles) {
      try {
        batch = await executor.readSearchFiles(
          paths.map((p) => p.path),
          maxBytes - bytes,
          signal,
        );
      } catch (error) {
        signal.throwIfAborted();
        if (!(error instanceof ExecutionError)) throw error;
      }
    }
    for (const { path, size } of paths) {
      signal.throwIfAborted();
      if (!batch && size > maxBytes - bytes) {
        truncated = true;
        continue;
      }
      if (matches.length >= limit) {
        truncated = true;
        break traversal;
      }
      let file;
      try {
        file = batch ? batch.get(path) : await executor.readFile(path, signal);
        if (!file) {
          truncated = true;
          continue;
        }
      } catch (error) {
        signal.throwIfAborted();
        if (!(error instanceof ExecutionError)) throw error;
        truncated = true;
        continue;
      }
      bytes += Buffer.from(file.base64, "base64").length;
      if (bytes > maxBytes) {
        truncated = true;
        break traversal;
      }
      if (file.content === null) continue;
      scannedFiles++;
      const lines = file.content.split("\n");
      for (let i = 0; i < lines.length; i++)
        if (lines[i]!.includes(query)) {
          if (matches.length >= limit) {
            truncated = true;
            break traversal;
          }
          const at = lines[i]!.indexOf(query),
            start = Math.max(0, at - 100);
          matches.push({
            path,
            line: i + 1,
            text: lines[i]!.slice(
              start,
              Math.max(start + 500, at + query.length),
            ),
            sha256: file.sha256,
          });
        }
    }
  }
  return {
    matches,
    truncated,
    scannedBytes: bytes,
    scannedFiles,
    excluded: ["symlinks", ".git", "node_modules", ".runoza", "dist"],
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
