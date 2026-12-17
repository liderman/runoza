// Keep content (including machine-readable tool results) intact. One timestamp
// header per turn keeps an assistant call contiguous with all its tool replies.
export function addMessageTimes(
  body: Record<string, unknown>,
  history: readonly { role: string; timestamp?: number }[],
) {
  if (!Array.isArray(body.messages)) return;
  const messages: unknown[] = [];
  let i = 0;
  for (const entry of body.messages) {
    const role = entry.role;
    if (role === "user" || role === "assistant") {
      while (i < history.length && history[i]?.role !== role) i++;
      const stamps: string[] = [];
      while (i < history.length) {
        const m = history[i++]!;
        if (m.timestamp !== undefined && Number.isFinite(m.timestamp))
          stamps.push(
            (m.role === "toolResult" ? "tool" : m.role) +
              " " +
              new Date(m.timestamp).toISOString(),
          );
        if (history[i]?.role !== "toolResult") break;
      }
      if (stamps.length)
        messages.push({
          role: "system",
          content: "[Message times · " + stamps.join(", ") + "]",
        });
    }
    messages.push(entry);
  }
  body.messages = messages;
}
