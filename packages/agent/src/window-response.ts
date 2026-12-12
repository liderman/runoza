import { isDeepStrictEqual } from "node:util";
import {
  isComputerTool,
  computerTools,
  validComputerInput,
  type ComputerTool,
} from "@runoza/contracts";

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
// Only strip complete leading JSON objects with the private snapshot shape.
// A bare object with user data, markdown or braces inside strings is preserved.
export function stripWindowEchoes(
  text: string,
  parts: Parameters<typeof isWindowArgumentEcho>[1],
) {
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
export function isUndispatchedWindowArgs(text: string) {
  try {
    const value = JSON.parse(text);
    if (
      !value ||
      typeof value !== "object" ||
      !("snapshot" in value || "id" in value)
    )
      return false;
    return (Object.keys(computerTools) as ComputerTool[]).some((name) =>
      validComputerInput(name, value),
    );
  } catch {
    return false;
  }
}
