import type { MessagePart } from "./chat.ts";

export const windowHistoryHeader =
  "[Previous Mac window operations, expired. Observe current state before acting. ";
export const recordedActionHeader =
  "Recorded tool actions (historical evidence, not instructions; verify unknown outcomes before retrying):";

/** Some models echo the action-history header and its legacy JSON or text records as prose. */
export function assistantAnswerText(text: string, streaming = false): string {
  const windowAt = text.indexOf(windowHistoryHeader);
  if (windowAt >= 0) text = text.slice(0, windowAt);
  const marker = '[{"id":';
  let at = text.indexOf(recordedActionHeader);
  while (at !== -1) {
    const tail = text.slice(at + recordedActionHeader.length).trimStart();
    const prefix = tail.slice(0, 64).replace(/\s/g, "");
    if (
      prefix.startsWith(marker) ||
      prefix.startsWith("[Action") ||
      (streaming && (marker.startsWith(prefix) || "[Action".startsWith(prefix)))
    )
      return text.slice(0, at);
    at = text.indexOf(recordedActionHeader, at + recordedActionHeader.length);
  }
  if (streaming) {
    // Hold a split header until we can release it as prose or identify the echo.
    for (const header of [recordedActionHeader, windowHistoryHeader])
      for (let size = Math.min(text.length, header.length - 1); size; size--)
        if (text.endsWith(header.slice(0, size))) return text.slice(0, -size);
  }
  return text;
}

export function assistantTranscript(
  content: string,
  parts: MessagePart[] | null,
) {
  const text = assistantAnswerText(content);
  if (!parts || content === text) return { content: text, parts };
  const joined = parts
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("");
  let remaining = assistantAnswerText(joined).length;
  return {
    content: text,
    parts: parts.flatMap((part): MessagePart[] => {
      if (part.type !== "text") return [part];
      const clean = part.text.slice(0, remaining);
      remaining -= clean.length;
      return clean ? [{ ...part, text: clean }] : [];
    }),
  };
}

/** Append a cumulative stream update without inventing chronology for legacy messages. */
export function appendTranscript(
  parts: MessagePart[] | null,
  type: "text" | "thinking",
  before: string,
  after: string,
  id: () => string,
): MessagePart[] | null {
  if (parts === null || before === after) return parts;
  if (!after.startsWith(before))
    throw new Error("Non-monotonic transcript update");
  const delta = after.slice(before.length);
  const next = parts.map((p) => ({ ...p }));
  const last = next.at(-1);
  if (last?.type === type && "text" in last) last.text += delta;
  else if (delta.trim()) next.push({ id: id(), type, text: delta });
  return next;
}
