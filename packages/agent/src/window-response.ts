import { isDeepStrictEqual } from "node:util";
import {
  isComputerTool,
  computerTools,
  validComputerInput,
  type ComputerTool,
} from "@runoza/contracts";

// Describe state explicitly. Numeric AXValue can be mistaken for an element
// index, especially when the previous request changed the same control.
export function windowEvidence(result: unknown, inputAttempted: boolean) {
  if (
    !result ||
    typeof result !== "object" ||
    !("elements" in result) ||
    !Array.isArray(result.elements)
  )
    return result;
  return {
    ...result,
    elements: result.elements.map((row) => {
      if (
        row?.role !== "AXCheckBox" ||
        ![0, 1, true, false].includes(row.value)
      )
        return row;
      return { ...row, checked: Boolean(row.value) };
    }),
    ...(inputAttempted
      ? {}
      : {
          inputStatus:
            "Observation only. No UI input has been attempted in this request. Compare the current state with the request. Do not claim a change based on reading, or repeat an action if the requested state is already present.",
        }),
  };
}

// Some compatible models stream a second copy of tool arguments as prose.
// Hold only a potential JSON prefix, then compare it to the actual tool call.
export function isWindowArgumentEcho(
  text: string,
  parts: readonly { type: string; name?: string; arguments?: unknown }[],
) {
  try {
    const value: unknown = JSON.parse(text);
    return parts.some(
      (p) =>
        p.type === "toolCall" &&
        p.name &&
        isComputerTool(p.name) &&
        isDeepStrictEqual(value, p.arguments),
    );
  } catch {
    return false;
  }
}

// A model can also quote the entire previous observation before answering.
// Only strip complete leading snapshots and internal confirmation envelopes.
// A bare object with user data, markdown or braces inside strings is preserved.
export function stripWindowEchoes(
  text: string,
  parts: Parameters<typeof isWindowArgumentEcho>[1],
) {
  // Some compatible models prefix a tool turn with a placeholder.
  if (
    parts.some((p) => p.type === "toolCall" && p.name && isComputerTool(p.name))
  )
    text = text.replace(/^\s*\[No response\]\s*/iu, "");
  let start = 0,
    depth = 0,
    quoted = false,
    escaped = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') quoted = false;
      continue;
    }
    if (!depth && c !== "{" && !/\s/u.test(c!)) break;
    if (c === '"') quoted = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      const chunk = text.slice(start, i + 1);
      if (!isWindowArgumentEcho(chunk, parts)) {
        try {
          const obj = JSON.parse(chunk);
          if (
            obj.reason === "confirmation_required" &&
            typeof obj.action === "string" &&
            isComputerTool(obj.action) &&
            typeof obj.step?.id === "string" &&
            typeof obj.ask?.question === "string" &&
            Array.isArray(obj.ask.choices)
          ) {
            start = i + 1;
            continue;
          }
          if (
            typeof obj.window !== "string" ||
            typeof obj.snapshot !== "string" ||
            !/^[0-9a-f-]{36}$/iu.test(obj.snapshot) ||
            !(
              (Array.isArray(obj.elements) &&
                typeof obj.truncated === "boolean") ||
              (Array.isArray(obj.ocr) &&
                Number.isInteger(obj.width) &&
                Number.isInteger(obj.height))
            )
          )
            break;
        } catch {
          break;
        }
      }
      start = i + 1;
    }
  }
  return start ? text.slice(start).trimStart() : text;
}

// A bare window/snapshot identifier is a protocol error during a window
// operation. Restrict detection to complete supported argument shapes.
export function isUndispatchedWindowArgs(text: string, observed = false) {
  try {
    const value = JSON.parse(text);
    // This is a model-generated text message after a successful observation.
    // Real transport errors never enter the response-text path.
    if (
      observed &&
      typeof value?.error === "string" &&
      Object.keys(value).length === 1 &&
      /^(?:too many requests\b|rate limit exceeded\b|service unavailable\b)/iu.test(
        value.error,
      )
    )
      return true;
    // Some compatible models emit a JSON-RPC error as their final answer
    // without calling anything. Match only known desktop tool identifiers.
    const error = (
      Array.isArray(value) && value.length === 1 ? value[0] : value
    )?.error;
    if (
      Number.isInteger(error?.code) &&
      typeof error.message === "string" &&
      typeof error.data?.id === "string" &&
      isComputerTool(error.data.id.replace(/^runoza-computer\//u, ""))
    )
      return true;
    if (
      !value ||
      typeof value !== "object" ||
      !(
        "snapshot" in value ||
        "id" in value ||
        ("app" in value && "purpose" in value)
      )
    )
      return false;
    return (Object.keys(computerTools) as ComputerTool[]).some((name) =>
      validComputerInput(name, value),
    );
  } catch {
    return false;
  }
}
