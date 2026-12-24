// The provider has already generated the assistant prefix. Keep it directly
// after the previous request and append timing metadata after the whole tool
// group. User timestamps still introduce the input they belong to.
export function addMessageTimes(
  body: Record<string, unknown>,
  history: readonly { role: string; timestamp?: number }[],
) {
  if (!Array.isArray(body.messages)) return;
  const messages: unknown[] = [];
  let i = 0;
  for (let j = 0; j < body.messages.length; j++) {
    const entry = body.messages[j];
    const role = entry.role;
    if (role === "assistant") {
      messages.push(entry);
      while (body.messages[j + 1]?.role === "tool")
        messages.push(body.messages[++j]);
    }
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
    if (role !== "assistant") messages.push(entry);
  }
  body.messages = messages;
}
