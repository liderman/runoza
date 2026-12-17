import {
  formattedTool,
  renderResult,
  outputLimit,
  dataValue,
} from "./tool-output.ts";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { countContextTokens } from "@runoza/providers";
import { ExecutionError } from "@runoza/execution";
export const TOOL_RESULT_CHARS = 30_000;
export const pageSize = () => outputLimit() - 1024;
export const FILE_PAGE_CHARS = 20_000;
// Offsets are UTF-16 code units, as in JavaScript; never split a surrogate pair.
export function textEnd(text: string, end: number) {
  if (end > 0 && end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1]!))
    end--;
  return end;
}
export function textPage(
  text: string,
  offset = 0,
  limit = 12000,
  max = FILE_PAGE_CHARS,
) {
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isSafeInteger(limit) ||
    limit < 2 ||
    limit > max
  )
    throw new ExecutionError("FILE_RANGE");
  if (offset !== textEnd(text, offset)) throw new ExecutionError("FILE_RANGE");
  let end = textEnd(text, Math.min(text.length, offset + limit));
  // JSON escaping also consumes model context. Keep room for metadata.
  while (
    max === FILE_PAGE_CHARS &&
    JSON.stringify(text.slice(offset, end)).length > 46_000
  )
    end = textEnd(text, offset + Math.floor((end - offset) * 0.75));
  return {
    content: text.slice(offset, end),
    offset,
    nextOffset: end < text.length ? end : null,
  };
}
export type ToolResult = Awaited<ReturnType<AgentTool["execute"]>>;
export function resultText(result: ToolResult) {
  return result.content.every((c) => c.type === "text")
    ? result.content.map((c) => (c.type === "text" ? c.text : "")).join("\n")
    : JSON.stringify(result.content);
}
export function limitToolResult(
  tool: AgentTool,
  save: (text: string, result: ToolResult) => Promise<string>,
  budget?: { model: string; maxTokens: number },
): AgentTool {
  return formattedTool(tool, async (args, format) => {
    const result = renderResult(tool.name, await tool.execute(...args), format);
    const chars = outputLimit();
    const fits = (value: string) =>
      value.length <= chars &&
      (!budget || countContextTokens(value, budget.model) <= budget.maxTokens);
    // The window JPEG has a separate byte cap. Counting base64 as text would
    // replace the screenshot with a file notice and lose pixel coordinates.
    const windowImage =
      ["computer_view", "computer_screenshot"].includes(tool.name) &&
      result.content.length === 2 &&
      result.content[0]?.type === "text" &&
      result.content[1]?.type === "image" &&
      result.content[1].mimeType === "image/jpeg" &&
      result.content[1].data.length <= 1_400_000;
    const text =
      windowImage && result.content[0]?.type === "text"
        ? result.content[0].text
        : resultText(result);
    if (fits(text)) return result;
    const saved = await save(text, result);
    const rawNotice = { type: "text" as const, text: saved };
    const data = dataValue(rawNotice);
    const notice = renderResult(
      "spill",
      { content: [rawNotice], details: {} },
      format,
      true,
    ).content[0]!;
    if (notice.type !== "text" || notice.text.length > chars)
      throw Error("TOOL_RESULT_LIMIT");
    // Large test runs usually put their summary, failures and exit code at
    // the end. Keep the durable handle intact. This is still untrusted tool
    // output, never included in the system prompt.
    const content: ToolResult["content"] = [notice];
    if (
      tool.name === "execute" &&
      result.content.every((c) => c.type === "text")
    ) {
      for (
        let size = Math.min(3000, text.length);
        size >= 96;
        size = Math.floor(size / 2)
      ) {
        const suffix = text.slice(textEnd(text, text.length - size));
        const excerpt = "End of command output (excerpt):\n" + suffix;
        const combined =
          format === "json"
            ? JSON.stringify({ saved: data ?? saved, excerpt })
            : notice.text + "\n" + excerpt;
        if (fits(combined)) {
          if (format === "json") content[0] = { type: "text", text: combined };
          else content.push({ type: "text", text: excerpt });
          break;
        }
      }
    }
    return { ...result, content };
  });
}

// Render source as text on the provider wire only. Keep the durable JSON
// for auditing, paging, replay and permission checks. Deduplicate identical
// pages within the same turn, retaining the most recent full observation.
type WireMessage = {
  role?: string;
  tool_calls?: {
    id?: string;
    function?: { name?: string; arguments?: unknown };
  }[];
  tool_call_id?: string;
  content?: unknown;
};
export function sourcePages(messages: WireMessage[]) {
  const calls = new Map<string, string>();
  const result = messages.slice();
  let start = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]!.role === "user") {
      start = i + 1;
      break;
    }
  }
  for (const m of messages.slice(start)) {
    if (m.role !== "assistant" || !Array.isArray(m.tool_calls)) continue;
    for (const call of m.tool_calls) {
      if (
        !call.id ||
        call.function?.name !== "read_file" ||
        typeof call.function.arguments !== "string"
      )
        continue;
      try {
        const { path, outputFormat } = JSON.parse(call.function.arguments);
        if (outputFormat === "json") continue;
        if (typeof path === "string") calls.set(call.id, path);
      } catch {
        // Leave malformed and nonstandard provider messages unchanged.
      }
    }
  }
  const seen = new Map<string, Set<string>>();
  for (let i = messages.length - 1; i >= start; i--) {
    const m = messages[i]!;
    if (m.role !== "tool" || !m.tool_call_id || typeof m.content !== "string")
      continue;
    const path = calls.get(m.tool_call_id);
    if (!path) continue;
    // New pages already contain plain source after their TOON metadata.
    // Replace only exact duplicates, with no attempt to parse their bodies.
    if (/^sha256: "?[a-f0-9]{64}"?\n/.test(m.content)) {
      const pages = seen.get(path) ?? new Set<string>();
      seen.set(path, pages);
      if (m.content.length > 512 && pages.has(m.content))
        result[i] = {
          ...m,
          content: "[Identical page shown in a later read of this file.]",
        };
      pages.add(m.content);
      continue;
    }
    const parts = /^(\{[^\n]+\})\nExit code: 0(\n[\s\S]*)?$/.exec(m.content);
    if (!parts) continue;
    try {
      const { content, ...meta } = JSON.parse(parts[1]!);
      if (
        typeof content !== "string" ||
        !/^[a-f0-9]{64}$/.test(meta.sha256) ||
        !Number.isSafeInteger(meta.offset) ||
        !(meta.nextOffset === null || Number.isSafeInteger(meta.nextOffset))
      )
        continue;
      const pages = seen.get(path) ?? new Set<string>();
      seen.set(path, pages);
      const body =
        pages.has(parts[1]!) && content.length > 256
          ? "[Identical page shown in a later read of this file.]"
          : content;
      pages.add(parts[1]!);
      result[i] = {
        ...m,
        content:
          JSON.stringify(meta) +
          "\n" +
          body +
          "\nExit code: 0" +
          (parts[2] ?? ""),
      };
    } catch {
      // Binary results, errors and compacted notices are already usable.
    }
  }
  return result;
}

export interface SourceRange {
  startLine?: number;
  endLine?: number;
  continueAt?: number;
  offset?: number;
  limit?: number;
}

export const sourceRangeProperties = {
  startLine: {
    type: "integer",
    minimum: 1,
    description: "First source line (1-based). Omit to read from the start.",
  },
  endLine: {
    type: "integer",
    minimum: 1,
    description: "Last source line, inclusive. Omit for a full page.",
  },
  continueAt: {
    type: "integer",
    minimum: 0,
    description:
      "Only copy nextOffset from the previous page when a file is truncated. Omit startLine when continuing.",
  },
};

// Line numbers match workspace_search. Preserve the exact source bytes as
// decoded, including CRLF, and the same page and escaping budgets. A cursor
// can continue even a single line larger than a page.
export function sourcePage(
  text: string,
  range: SourceRange,
  max = FILE_PAGE_CHARS,
) {
  const { startLine, endLine, continueAt, offset, limit } = range;
  if (offset !== undefined || limit !== undefined) {
    if (
      startLine !== undefined ||
      endLine !== undefined ||
      continueAt !== undefined
    )
      throw new ExecutionError("FILE_RANGE");
    return textPage(text, offset, limit ?? max, max);
  }
  if (startLine !== undefined && continueAt !== undefined)
    throw new ExecutionError("FILE_RANGE");
  for (const n of [startLine, endLine])
    if (n !== undefined && (!Number.isSafeInteger(n) || n < 1))
      throw new ExecutionError("FILE_RANGE");
  if (
    continueAt !== undefined &&
    (!Number.isSafeInteger(continueAt) ||
      continueAt < 0 ||
      continueAt > text.length)
  )
    throw new ExecutionError("FILE_RANGE");
  let line = 1,
    start = continueAt ?? 0,
    end = text.length,
    first = 1;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) !== 10) continue;
    if (line === endLine) end = i + 1;
    if (i + 1 === text.length) break;
    line++;
    if (line === startLine) start = i + 1;
    if (i < start) first = line;
  }
  if (
    (startLine ?? 1) > line ||
    (endLine !== undefined && endLine < first) ||
    start > end
  )
    throw new ExecutionError("FILE_RANGE");
  const page = textPage(text.slice(0, end), start, max, max);
  // Stop at a whole line if possible. Do not lose characters from very long lines.
  if (page.nextOffset !== null) {
    const last = page.content.lastIndexOf("\n");
    if (last >= 0) {
      page.content = page.content.slice(0, last + 1);
      page.nextOffset = start + last + 1;
    }
  }
  const count =
    page.content.split("\n").length - Number(page.content.endsWith("\n"));
  return {
    ...page,
    startLine: first,
    endLine: first + Math.max(0, count - 1),
    totalLines: line,
  };
}

// Executors stream oversized files and retain two extra UTF-16 units for
// lookahead. Reuse normal paging rules, converting positions back to file coordinates.
export function fileWindowPage(
  text: string,
  w: NonNullable<import("@runoza/execution").WorkspaceFile["window"]>,
  a: SourceRange,
  max: number,
  lines: boolean,
) {
  if (a.offset !== undefined || a.limit !== undefined || !lines) {
    if (
      a.startLine !== undefined ||
      a.endLine !== undefined ||
      a.continueAt !== undefined
    )
      throw new ExecutionError("FILE_RANGE");
    const page = textPage(text, 0, a.limit ?? max, max);
    return {
      ...page,
      offset: w.offset,
      nextOffset: page.nextOffset === null ? null : w.offset + page.nextOffset,
    };
  }
  if (a.startLine !== undefined && a.continueAt !== undefined)
    throw new ExecutionError("FILE_RANGE");
  const page = sourcePage(
    text,
    {
      endLine:
        a.endLine === undefined ? undefined : a.endLine - w.firstLine + 1,
    },
    max,
  );
  return {
    ...page,
    offset: w.offset,
    nextOffset: page.nextOffset === null ? null : w.offset + page.nextOffset,
    startLine: w.firstLine,
    endLine: w.firstLine + ("endLine" in page ? page.endLine : 1) - 1,
    totalLines: w.totalLines,
  };
}
