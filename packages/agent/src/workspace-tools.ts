import type { RE2JS } from "re2js";
import { groupPermission, permissionPattern } from "@runoza/contracts";
import { createHash } from "node:crypto";
import {
  ExecutionError,
  type Executor,
  type SearchHit,
  type SearchPage,
} from "@runoza/execution";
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
  mode?: "literal" | "regex";
  glob?: string;
  before?: number;
  after?: number;
  context?: number;
  limit?: number;
  offset?: number;
}
// Errors can arrive from a local host, a worker, or another package instance.
function fileError(error: unknown) {
  if (!(error instanceof Error)) return "";
  return "code" in error && typeof error.code === "string"
    ? error.code
    : error.message;
}
// As in grep, present overlapping context once. Offsets are still measured
// in matching lines, before grouping. Never stitch together partial lines.
function mergeContext(hits: readonly SearchHit[]) {
  const blocks: SearchHit[] = [];
  for (const hit of hits) {
    const last = blocks.at(-1);
    if (
      !last ||
      hit.clipped ||
      last.clipped ||
      hit.path !== last.path ||
      hit.sha256 !== last.sha256 ||
      last.endLine === undefined ||
      hit.startLine === undefined ||
      hit.endLine === undefined ||
      hit.startLine > last.endLine
    ) {
      blocks.push({ ...hit });
      continue;
    }
    const overlap = last.endLine - hit.startLine + 1;
    const lines = hit.text.split("\n");
    if (lines.length > overlap)
      last.text += "\n" + lines.slice(overlap).join("\n");
    last.endLine = Math.max(last.endLine, hit.endLine);
    (last.matchedLines ??= [last.line]).push(hit.line);
  }
  return blocks;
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
  const { mode = "literal" } = args;
  const before = args.context ?? args.before ?? 0;
  const after = args.context ?? args.after ?? 0;
  signal.throwIfAborted();
  if (
    [args.before, args.after, args.context].some(
      (n) => n !== undefined && (!Number.isSafeInteger(n) || n < 0 || n > 100),
    ) ||
    (mode !== "literal" && mode !== "regex") ||
    typeof query !== "string" ||
    !query ||
    query.includes("\n") ||
    query.length > 1000 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    typeof glob !== "string" ||
    glob.length > 200 ||
    !/^[\p{L}\p{N}_.*? /-]+$/u.test(glob)
  )
    throw new ExecutionError("FILE_SEARCH_INPUT");
  if (
    typeof root !== "string" ||
    root.length > 200 ||
    root.startsWith("/") ||
    root.includes("\\") ||
    root.includes("\0") ||
    root.split("/").some((p) => p === "." || p === ".." || (!p && root !== ""))
  )
    throw new ExecutionError("FILE_PATH");
  // Keep the default literal path native. For regex use the same RE2
  // semantics on all hosts, including older ones, over the paged readers.
  let expression: RE2JS | undefined;
  if (mode === "regex") {
    const { RE2JS } = await import("re2js");
    try {
      expression = RE2JS.compile(query);
    } catch {
      throw new ExecutionError("FILE_SEARCH_PATTERN");
    }
  }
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
    typeof path === "string" &&
    !path
      .split("/")
      .some(
        (part) =>
          ["node_modules", "dist", "build"].includes(part) ||
          part.startsWith(".runoza-"),
      ) &&
    (trustedOnly
      ? groupPermission("read_file", path)
      : permissionPattern("read_file", path));
  const relative = (path: string) =>
    path === root
      ? path.slice(path.lastIndexOf("/") + 1)
      : path.slice(root ? root.length + 1 : 0);
  if (root && !permitted(root)) throw new ExecutionError("FILE_PATH");
  function result(page: SearchPage) {
    // All backends admit at least one match so even a long line can be
    // paged. Allow for escaping and metadata before exposing the first hit.
    const first = page.matches[0];
    if (first && JSON.stringify(first).length + 32 > pageChars) {
      const lines = first.text.split("\n");
      const index = first.line - (first.startLine ?? first.line);
      const line = lines[index];
      const match = expression?.matcher(line);
      const at = match
        ? match.find()
          ? match.start()
          : Math.min(line.length, Math.floor(pageChars / 2))
        : (line?.indexOf(query) ?? -1);
      if (at < 0) throw new ExecutionError("FILE_UNAVAILABLE");
      const clipped = { ...first, clipped: true };
      if (first.startLine !== undefined)
        clipped.startLine = clipped.endLine = first.line;
      let radius = Math.floor(pageChars / 2);
      do {
        clipped.text = line
          .slice(Math.max(0, at - radius), at + query.length + radius)
          .replace(/^[\udc00-\udfff]|[\ud800-\udbff]$/g, "");
        if (!radius) break;
        radius = Math.floor(radius / 2);
      } while (JSON.stringify(clipped).length + 32 > pageChars);
      page = {
        ...page,
        matches: [clipped],
        truncated: page.truncated || page.matches.length > 1,
      };
    }
    return {
      ...page,
      matches: before || after ? mergeContext(page.matches) : page.matches,
      nextOffset: page.truncated ? offset + page.matches.length : null,
      excluded,
    };
  }
  if (!expression && executor.searchPage) {
    const page = await executor.searchPage(
      {
        path: root,
        query,
        glob,
        offset,
        limit,
        trustedOnly,
        pageChars,
        before,
        after,
      },
      signal,
    );
    if (page) {
      if (
        !Array.isArray(page.matches) ||
        page.matches.length > limit ||
        page.matches.some(
          (hit) =>
            !permitted(hit.path) ||
            (root && hit.path !== root && !hit.path.startsWith(root + "/")) ||
            !matchesPath(relative(hit.path)) ||
            !Number.isSafeInteger(hit.line) ||
            hit.line < 1 ||
            typeof hit.text !== "string" ||
            !hit.text.includes(query) ||
            !/^[a-f0-9]{64}$/.test(hit.sha256),
        )
      )
        throw new ExecutionError("FILE_UNAVAILABLE");
      // Older desktop hosts only understand directories and bare hit lines.
      // Use paged reads if such a host could not satisfy the requested scope.
      const needsFallback =
        (root &&
          page.unreadable &&
          !page.scannedFiles &&
          !page.matches.length) ||
        ((before || after) &&
          page.matches.some((hit) => hit.startLine === undefined));
      if (!needsFallback) return result(page);
    }
  }
  const matches: SearchHit[] = [];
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
            ![
              "FILE_UNAVAILABLE",
              "FILE_PATH",
              "LOCAL_EXECUTION_FAILED",
              "FILE_LIST_LIMIT",
              "ENOTDIR",
            ].includes(fileError(error))
          )
            throw error;
          if (
            dir === root &&
            root &&
            pos === 0 &&
            fileError(error) !== "FILE_LIST_LIMIT"
          ) {
            if (matchesPath(relative(root))) yield root;
          } else unreadable++;
          break;
        }
        for (const entry of entries.sort((a, b) =>
          a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
        )) {
          const path = dir ? dir + "/" + entry.name : entry.name;
          if (!permitted(path)) continue;
          if (entry.kind === "directory") queue.push(path);
          else if (entry.kind === "file" && matchesPath(relative(path)))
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
        ![
          "LOCAL_EXECUTION_FAILED",
          "FILE_UNAVAILABLE",
          "FILE_PATH",
          "FILE_SIZE",
        ].includes(fileError(error))
      )
        throw error;
    }
    for (const path of paths) {
      const start = matches.length,
        previousSkipped = skipped,
        previousUsed = used;
      function discard() {
        matches.length = start;
        skipped = previousSkipped;
        used = previousUsed;
        unreadable++;
      }
      let pos = 0,
        revision = "";
      const feed = lineSearch(
        query,
        before,
        after,
        pageChars,
        offset - skipped,
        expression,
      );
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
            ![
              "FILE_UNAVAILABLE",
              "FILE_PATH",
              "FILE_SIZE",
              "FILE_CONFLICT",
              "FILE_RANGE",
              "LOCAL_EXECUTION_FAILED",
            ].includes(fileError(error))
          )
            throw error;
          discard();
          break;
        }
        if (!pos) {
          revision = file.sha256;
          bytes +=
            file.window?.size ?? Buffer.byteLength(file.base64, "base64");
          if (file.content !== null) scannedFiles++;
        } else if (file.sha256 !== revision || !file.content) {
          discard();
          break;
        }
        if (file.content === null) break;
        const final =
          !file.window || pos + file.content.length >= file.window.chars;
        for (const excerpt of feed(file.content, final)) {
          if (!excerpt) {
            skipped++;
            continue;
          }
          const hit = { path, ...excerpt, sha256: revision };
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
        if (final) break;
      }
    }
  }
  return result({
    truncated,
    unreadable,
    scannedBytes: bytes,
    scannedFiles,
    matches,
  });
}

// Keep a bounded lookbehind and delay hits near a chunk boundary until the
// next chunk. The match cursor counts lines once, independently of context.
function lineSearch(
  query: string,
  before: number,
  after: number,
  pageChars: number,
  skip: number,
  expression?: RE2JS,
) {
  const context = before || after;
  const radius = Math.max(
    100,
    Math.floor((pageChars - query.length - 512) / 2),
  );
  const left = context ? radius : 100;
  const right = context ? radius : 500;
  let source = "",
    cursor = 0,
    line = 1,
    found = false;
  function advance(to: number) {
    for (
      let i = source.indexOf("\n", cursor);
      i >= 0 && i < to;
      i = source.indexOf("\n", i + 1)
    ) {
      line++;
      found = false;
    }
    cursor = to;
  }
  function* positions(start: number, stop: number) {
    if (expression) {
      // Evaluate anchors against complete lines. CR belongs to the shown
      // source, but CRLF is a single line ending for pattern matching.
      while (start < stop) {
        const nl = source.indexOf("\n", start);
        const end = nl < 0 ? source.length : nl;
        const line = source.slice(start, end);
        const match = expression.matcher(
          line.endsWith("\r") ? line.slice(0, -1) : line,
        );
        if (match.find()) yield start + match.start();
        start = end + 1;
      }
    } else {
      let at = source.indexOf(query, start);
      while (at >= 0 && at < stop) {
        yield at;
        const newline = source.indexOf("\n", at);
        if (newline < 0 || newline >= stop) break;
        at = source.indexOf(query, newline + 1);
      }
    }
  }
  return function* feed(chunk: string, final: boolean) {
    source += chunk;
    let stop = final ? source.length : source.length - right - query.length;
    if (stop <= cursor) return;
    if (expression && !final) {
      stop = source.lastIndexOf("\n", stop - 1) + 1;
      if (stop <= cursor) return;
    }
    for (const at of positions(cursor, stop)) {
      advance(at);
      if (!found && skip > 0) {
        skip--;
        yield null;
        found = true;
      } else if (!found) {
        const literal = expression ? "" : query;
        const end = at + literal.length;
        const prev = source.slice(Math.max(0, at - left), at).split("\n");
        const next = source.slice(end, end + right).split("\n");
        if (
          final &&
          end + right >= source.length &&
          next.length > 1 &&
          next.at(-1) === ""
        )
          next.pop();
        const head = prev.slice(-before - 1).join("\n");
        const tail = next.slice(0, after + 1).join("\n");
        let text = head + literal + tail;
        if (!context)
          text = text.slice(0, Math.max(500, head.length + literal.length));
        if (/^[\udc00-\udfff]/.test(text)) text = text.slice(1);
        if (/[\ud800-\udbff]$/.test(text)) text = text.slice(0, -1);
        const clipped =
          (at > left && prev.length <= before + 1) ||
          ((end + right < source.length || !final) &&
            next.length <= after + 1) ||
          text.length < head.length + literal.length + tail.length;
        yield {
          line,
          text,
          ...(context
            ? {
                startLine: line - Math.min(before, prev.length - 1),
                endLine: line + Math.min(after, next.length - 1),
              }
            : {}),
          ...(clipped ? { clipped: true } : {}),
        };
        found = true;
      }
    }
    advance(stop);
    const drop = Math.max(0, stop - left - 1);
    source = source.slice(drop);
    cursor = stop - drop;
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
        ". JavaScript may parse it as a continuation of the previous expression. Check the statement boundary."
      );
  }
}
