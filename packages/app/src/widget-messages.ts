import type {
  ChatMessage,
  WidgetMeta,
  WidgetReference,
} from "@runoza/contracts";
export function branchWidgets(snapshot: {
  conversation: { head_id: string | null };
  messages: Pick<ChatMessage, "id" | "parent_id" | "widgets">[];
}) {
  const byId = new Map(snapshot.messages.map((m) => [m.id, m]));
  const result: WidgetMeta[] = [];
  let id = snapshot.conversation.head_id;
  const seen = new Set<string>();
  while (id && !seen.has(id)) {
    seen.add(id);
    const m = byId.get(id);
    if (!m) break;
    result.push(...(m.widgets ?? []));
    id = m.parent_id;
  }
  return result;
}
export function finalText(m: ChatMessage) {
  if (!m.parts?.length || !m.widgets?.length) return m.content;
  let answer = "";
  for (const part of m.parts)
    answer = part.type === "text" ? answer + part.text : "";
  return answer;
}
export function widgetReferenceLabel(ref: WidgetReference) {
  const values = [ref.title];
  const fields = new Map<string, string>();
  try {
    const {
      rows,
      unit,
      panel,
      selectedColumns,
      columns,
      fields: labels,
    } = JSON.parse(ref.excerpt);
    if (panel && panel !== ref.title) values.push(panel);
    if (columns?.length > 2 && selectedColumns?.length)
      values.push(selectedColumns.join(", "));
    for (const [name, label] of labels ?? []) fields.set(name, label);
    for (const [i, v] of Object.entries(ref.filters ?? {}))
      if (columns?.[+i]) values.push(columns[+i] + " = " + v);
    for (const { cells } of rows.slice(0, 3))
      values.push(cells.map((v: unknown) => v ?? "—").join(" · "));
    if (rows.length > 3) values.push("… (" + rows.length + ")");
    if (unit) values.push(unit);
  } catch {
    // Older serialized references may carry just a summary.
  }
  if (ref.values)
    for (const [k, v] of Object.entries(ref.values))
      values.push((fields.get(k) ?? k) + " = " + v);
  if (ref.note) values.push(ref.note);
  if (ref.region)
    values.push(
      "⌖ " + ref.region.map((x) => Math.round(x * 100) + "%").join(" "),
    );
  return values.join(" · ").slice(0, 1000);
}
export function referenceInputForWidget({
  excerpt,
  title,
  version,
  ...input
}: WidgetReference) {
  return input;
}
