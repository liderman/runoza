import { skillSummaries } from "@runoza/contracts";
import { describeFields, type FieldSchema } from "./tool-fields.ts";
import { AsyncLocalStorage } from "node:async_hooks";
import { encode, decode } from "@toon-format/toon";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import type { TextContent } from "@earendil-works/pi-ai";
import type { ToolResult } from "./result-budget.ts";

export const outputFormatProperty = {
  type: "string",
  enum: ["toon", "json"],
  default: "toon",
  description: "Use json for a parser. Default preserves plain text.",
};
export type OutputFormat = "toon" | "json";
export const executionScope = new AsyncLocalStorage<{
  depth: number;
  name: string;
}>();
export function outputLimit(depth = executionScope.getStore()?.depth ?? 0) {
  return depth === 0 ? 30_000 : depth === 1 ? 60_000 : 100_000;
}

// The original object can be used by a loader and the conversation renderer.
// The wire representation never needs to be attached to message.details.
const values = new WeakMap<TextContent, unknown>();
function toonOnly(name: string) {
  return (
    name === "skills_search" ||
    name.startsWith("memory_") ||
    name === "chat_search" ||
    name === "chat_read"
  );
}
export function dataBlock(
  value: unknown,
  serialized = JSON.stringify(value),
): TextContent {
  const part: TextContent = { type: "text", text: serialized };
  values.set(part, value);
  return part;
}
export function dataValue(part: TextContent) {
  if (values.has(part)) return values.get(part);
  try {
    return JSON.parse(part.text);
  } catch {
    return undefined;
  }
}
export function decodeObservation(text: string) {
  if (!text.trimStart().startsWith("{")) return decode(text);
  const data = JSON.parse(text);
  return data && Array.isArray(data.notes) && Object.hasOwn(data, "result")
    ? data.result
    : data;
}
export function observationJson(text: string, failed = false) {
  try {
    // Failed device calls carry a plain diagnostic. Colons in a hint (e.g.
    // click:true) are not TOON fields and must never obscure the error code.
    if (!text || (failed && !text.startsWith("{"))) return text;
    const value = decodeObservation(text);
    if (failed && typeof value?.text === "string") return value.text;
    return value && typeof value === "object" ? JSON.stringify(value) : text;
  } catch {
    return text;
  }
}

const bodies: Record<string, string> = {
  read_file: "content",

  files_read: "content",
  skills_resource: "content",
  history_read: "output",
  web_read: "text",
  analyze_image: "analysis",
};
function display(name: string, value: unknown): string {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const row = value as Record<string, unknown>;
    const key = bodies[name];
    const { [key]: body, ...meta } = row;
    if (key && typeof body === "string") {
      if (name === "read_file" && typeof meta.offset === "number")
        meta.endOffset = meta.offset + body.length;
      const header = encode(meta);
      // A complete archived action can still contain the original storage
      // envelope. Partial pages must keep their exact text and cursor.
      const content =
        name === "history_read" &&
        row.offset === 0 &&
        row.nextOffset === null &&
        typeof row.tool === "string" &&
        row.tool !== "history_read"
          ? historyOutput(row.tool, body)
          : body;
      return (header ? header + "\n" : "") + content;
    }
    if (name === "mcp_call" && Array.isArray(row.content)) {
      const { content, ...meta } = row;
      if (meta.isError === false) delete meta.isError;
      if (
        content.length &&
        content.every(
          (p) =>
            p?.type === "text" &&
            typeof p.text === "string" &&
            Object.keys(p).every((k) => k === "text" || k === "type"),
        )
      ) {
        const parts = content.map((p) => {
          if (/^\s*[\[{]/.test(p.text)) {
            try {
              return encode(JSON.parse(p.text));
            } catch {}
          }
          return p.text as string;
        });
        if (row.structuredContent !== undefined && content.length === 1) {
          try {
            if (
              JSON.stringify(JSON.parse(content[0].text)) ===
              JSON.stringify(row.structuredContent)
            )
              return encode(meta);
          } catch {}
        }
        return [encode(meta), ...parts].filter(Boolean).join("\n");
      }
    }
  }
  return encode(value);
}

// Only stored records need the legacy JSON/exit-status adapter. Live tools
// identify structured values with dataBlock. Leave all other text untouched.
export function renderResult(
  name: string,
  result: ToolResult,
  format: OutputFormat,
  stored = false,
): ToolResult {
  const [first, ...rest] = result.content;
  if (!first || first.type !== "text") return result;
  const raw = first.text;
  let value = values.get(first);
  let suffix = "";
  if (
    stored &&
    value === undefined &&
    ![
      "execute",
      "run_subagent",
      "run_skill",
      "send_message",
      "wait_for_agent",
      "send_to_parent",
      "publish_file",
    ].includes(name) &&
    /^\s*[\[{]/.test(raw)
  ) {
    const split = raw.indexOf("\nExit code: ");
    try {
      value = JSON.parse(split < 0 ? raw : raw.slice(0, split));
      if (split >= 0)
        suffix = raw.slice(split).replace(/^\nExit code: 0(?=\n|$)/, "");
    } catch {
      /* A non-JSON response is already text. */
    }
  }
  if (name === "skills_search") {
    // Older runs stored a JSON envelope with version IDs and ranking metadata.
    if (
      stored &&
      value &&
      typeof value === "object" &&
      "skills" in value &&
      Array.isArray(value.skills)
    ) {
      value = skillSummaries(
        value.skills.filter(
          (s) =>
            typeof s?.name === "string" && typeof s.description === "string",
        ),
      );
    }
    format = "toon";
  }
  if (format === "json") {
    const notes = [
      suffix.trim(),
      ...rest.flatMap((p) => (p.type === "text" ? [p.text] : [])),
    ].filter(Boolean);
    const data = value === undefined ? { text: raw } : value;
    return {
      ...result,
      content: [
        {
          type: "text",
          text: JSON.stringify(notes.length ? { result: data, notes } : data),
        },
        ...rest.filter((p) => p.type !== "text"),
      ],
    };
  }
  if (value === undefined || name === "run_skill" || name === "run_subagent")
    return result;
  return {
    ...result,
    content: [{ type: "text", text: display(name, value) + suffix }, ...rest],
  };
}

export function historyOutput(
  name: string,
  text: string,
  format: OutputFormat = "toon",
) {
  const first = renderResult(
    name,
    { content: [{ type: "text", text }], details: {} },
    format,
    true,
  ).content[0];
  return first?.type === "text" ? first.text : text;
}
export function formattedTool(
  tool: AgentTool,
  run: (
    args: Parameters<AgentTool["execute"]>,
    format: OutputFormat,
  ) => ReturnType<AgentTool["execute"]>,
): AgentTool {
  return {
    ...tool,
    parameters: {
      ...tool.parameters,
      properties: {
        ...describeFields(tool.name, tool.parameters as FieldSchema).properties,
        ...(toonOnly(tool.name) ? {} : { outputFormat: outputFormatProperty }),
      },
    },
    execute: (id, input, ...other) => {
      const { outputFormat = "toon", ...args } = input as Record<
        string,
        unknown
      >;
      if (outputFormat !== "json" && outputFormat !== "toon")
        throw Error("INVALID_OUTPUT_FORMAT");
      return run(
        [id, args, ...other],
        toonOnly(tool.name) ? "toon" : outputFormat,
      );
    },
  };
}
