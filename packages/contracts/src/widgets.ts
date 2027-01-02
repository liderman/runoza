import { z } from "zod";

export type WidgetMode = "auto" | "requested" | "text";
const scalar = z.union([
  z.number(),
  z.string().max(2048),
  z.boolean(),
  z.null(),
]);
const label = z.string().trim().min(1).max(160);
const item = z
  .object({
    name: z
      .string()
      .regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/)
      .refine((n) => !["constructor", "prototype"].includes(n)),
    label,
    type: z.enum(["text", "number", "slider", "select", "checkbox"]),
    options: z.array(label).min(1).max(80).optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    step: z.number().positive().optional(),
    required: z.boolean().optional(),
    value: scalar.optional(),
  })
  .strict()
  .superRefine((f, c) => {
    if (
      (f.type === "select" && !f.options) ||
      (f.type === "slider" && (f.min === undefined || f.max === undefined)) ||
      (f.min ?? -Infinity) >= (f.max ?? Infinity)
    )
      c.addIssue({
        code: "custom",
        message: "Check select options and min < max",
      });
  });
export const panelSchema = z
  .object({
    type: z.enum([
      "bar",
      "line",
      "area",
      "pie",
      "scatter",
      "table",
      "metric",
      "form",
      "text",
    ]),
    title: label.optional(),
    text: z.string().max(3000).optional(),
    unit: label.optional(),
    columns: z.array(label).min(1).max(20).optional(),
    rows: z.array(z.array(scalar).max(20)).min(1).max(2000).optional(),
    fields: z.array(item).min(1).max(16).optional(),
    action: label.optional(),
    group: label.optional(),
    filters: z.array(z.number().int().min(0).max(19)).max(4).optional(),
  })
  .strict()
  .superRefine((p, c) => {
    const issue = (message: string) => c.addIssue({ code: "custom", message });
    if (p.type === "form") {
      if (
        !p.fields ||
        new Set(p.fields.map((f) => f.name)).size !== p.fields.length
      )
        issue("Provide unique form fields");
      return;
    }
    if (p.type === "text" || p.type === "metric") {
      if (!p.text) issue("Provide text");
      return;
    }
    if (
      !p.rows ||
      !p.columns ||
      p.rows.some((r) => r.length !== p.columns!.length) ||
      p.filters?.some((i) => i >= p.columns!.length)
    ) {
      issue("Provide columns and equally wide rows");
      return;
    }
    if (
      p.type !== "table" &&
      (p.columns.length < 2 ||
        p.rows.some((r) =>
          r.slice(1).some((v) => typeof v !== "number" && v !== null),
        ))
    )
      issue("Each chart row needs a label then numeric values or null");
    if (p.type === "pie" && p.rows.some((r) => Number(r[1]) < 0))
      issue("Pie values cannot be negative");
  });
export const widgetSchema = z
  .object({
    title: label,
    summary: z.string().trim().min(1).max(1500),
    source: z.string().max(500).optional(),
    panels: z.array(panelSchema).min(1).max(10).optional(),
    html: z.string().trim().min(1).max(220000).optional(),
  })
  .strict()
  .refine(
    (w) => !!w.html !== !!w.panels,
    "Provide panels OR a self-contained HTML fragment",
  );
export type WidgetSpec = z.infer<typeof widgetSchema>;
export type WidgetPanel = z.infer<typeof panelSchema>;
export type WidgetMeta = {
  key: string;
  version: number;
  family: string;
  title: string;
  summary: string;
  markdown: string;
  messageId: string;
  created: string;
  external?: boolean;
};
export type WidgetDefinition = WidgetSpec & {
  app?: {
    connection: string;
    tool: string;
    input: Record<string, unknown>;
    result: Record<string, unknown>;
    uri: string;
  };
};
export type WidgetRecord = WidgetMeta & { definition: WidgetDefinition };
export const widgetViewSchema = z
  .object({
    filters: z
      .record(z.string().regex(/^(?:[0-9]|1[0-9])$/), z.string().max(2048))
      .optional(),
    sort: z.number().int().min(-20).max(20).optional(),
    values: z
      .record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/), scalar)
      .optional(),
    controls: z
      .array(z.union([z.boolean(), z.string().max(128)]))
      .max(40)
      .optional(),
  })
  .strict();
export const widgetViewsSchema = z.record(
  z.string().regex(/^[0-9]$/),
  widgetViewSchema,
);
export type ViewState = z.infer<typeof widgetViewSchema>;
export type WidgetViews = z.infer<typeof widgetViewsSchema>;
export const selectionSchema = z
  .object({
    key: z.string().regex(/^[0-9a-f]{12}$/),
    panel: z.number().int().min(0).max(9).optional(),
    rows: z.array(z.number().int().min(0).max(1999)).max(100).optional(),
    columns: z.array(z.number().int().min(0).max(19)).max(20).optional(),
    view: widgetViewsSchema.optional(),
    filters: z.record(z.string().max(8), z.string().max(2048)).optional(),
    note: z.string().max(3000).optional(),
    values: z.record(z.string().max(48), scalar).optional(),
    region: z.array(z.number().min(0).max(1)).length(4).optional(),
  })
  .strict();
export type WidgetSelection = z.infer<typeof selectionSchema>;
export type WidgetReference = WidgetSelection & {
  title: string;
  version: number;
  excerpt: string;
};
export type WidgetComment = {
  id: string;
  parent: string | null;
  author: string;
  created: string;
  selection: WidgetSelection;
  body: string;
  resolved: boolean;
};
export const widgetRequestSchema = {
  memoryMode: { type: "string", enum: ["read", "write", "off"] },
  widgetMode: { type: "string", enum: ["auto", "requested", "text"] },
  widgetSelections: { type: "array", maxItems: 6, items: { type: "object" } },
};
export function resolveSelection(
  w: WidgetRecord,
  selection: WidgetSelection,
): WidgetReference {
  const s = selectionSchema.parse(selection);
  if (s.key !== w.key) throw Error("INVALID_WIDGET");
  const p = w.definition.panels?.[s.panel ?? 0];
  if (s.panel !== undefined && !p) throw Error("INVALID_WIDGET_PANEL");
  if (s.view && w.external) throw Error("INVALID_WIDGET_VIEW");
  for (const [index, state] of Object.entries(s.view ?? {})) {
    const panel = w.definition.panels?.[+index];
    if (!panel && (!w.definition.html || index !== "0"))
      throw Error("INVALID_WIDGET_PANEL");
    if (
      Object.keys(state.values ?? {}).some(
        (k) => !panel?.fields?.some((f) => f.name === k),
      ) ||
      Object.keys(state.filters ?? {}).some((k) => !panel?.columns?.[+k]) ||
      Math.abs(state.sort ?? 0) > (panel?.columns?.length ?? 0)
    )
      throw Error("INVALID_WIDGET_FIELD");
  }
  const rows = (s.rows ?? []).map((i) => {
    const row = p?.rows?.[i];
    if (!row) throw Error("INVALID_WIDGET_ROW");
    return { index: i, cells: row };
  });
  if (
    s.columns?.some((i) => !p?.columns?.[i]) ||
    Object.keys(s.values ?? {}).some(
      (k) => !p?.fields?.some((f) => f.name === k),
    )
  )
    throw Error("INVALID_WIDGET_FIELD");
  const excerpt = JSON.stringify({
    title: w.title,
    version: w.version,
    source: w.definition.source,
    summary: w.summary,
    panel: p?.title,
    columns: p?.columns,
    unit: p?.unit,
    rows,
    total: p?.rows?.length,
    selectedColumns: s.columns?.map((k) => p?.columns?.[k]),
    fields: p?.fields?.map((f) => [f.name, f.label]),
  });
  if (excerpt.length + JSON.stringify(s).length > 12000)
    throw Error("WIDGET_SELECTION_LIMIT");
  return { ...s, title: w.title, version: w.version, excerpt };
}
const cell = (v: unknown) =>
  String(v ?? "—")
    .replaceAll("\\", "\\\\")
    .replaceAll("|", "\\|")
    .replace(/[\r\n]+/g, " ")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/([!_*`\[\]])/g, "\\$1");
export function widgetMarkdown(w: WidgetSpec, version: number) {
  const result = [`**${cell(w.title)} · v${version}**`, cell(w.summary)];
  for (const p of w.panels ?? []) {
    if (p.title || p.unit)
      result.push([p.title, p.unit].filter(Boolean).map(cell).join(" · "));
    if (p.text) result.push(cell(p.text));
    if (p.rows && p.columns) {
      const row = (v: unknown[]) => "| " + v.map(cell).join(" | ") + " |";
      const items = [row(p.columns), row(p.columns.map(() => "---"))];
      let n = 0;
      for (const r of p.rows) {
        const line = row(r);
        if (n >= 20 || items.join("").length + line.length > 3000) break;
        items.push(line);
        n++;
      }
      result.push(items.join("\n"));
      if (n < p.rows.length) result.push(`… (+${p.rows.length - n})`);
    }
    if (p.fields)
      result.push(
        p.fields
          .map(
            (f) =>
              "- " +
              cell(f.label) +
              (f.value !== undefined ? " · " + cell(f.value) : ""),
          )
          .join("\n"),
      );
  }
  if (w.source) result.push(cell(w.source));
  const output = result.join("\n\n");
  return output.length > 7500
    ? [result[0], result[1], "…", w.source && cell(w.source)]
        .filter(Boolean)
        .join("\n\n")
    : output;
}

export type AnswerBlock =
  | { type: "text"; text: string }
  | { type: "widget"; widget: WidgetMeta };
export function answerBlocks(
  text: string,
  widgets: WidgetMeta[],
  streaming = false,
): AnswerBlock[] {
  const blocks: AnswerBlock[] = [];
  const remaining = new Map(widgets.map((w) => [w.key, w]));
  let buffer = "",
    fence = "",
    inline = "";
  const flush = () => {
    if (buffer.trim()) blocks.push({ type: "text", text: buffer });
    buffer = "";
  };
  const lines = text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  for (const line of lines) {
    const token = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (token && token.startsWith(fence) && line.trim() === token) fence = "";
      buffer += line;
      continue;
    }
    if (token && !inline) {
      fence = token;
      buffer += line;
      continue;
    }
    const match =
      !inline && /^ {0,3}\[\[widget:([a-f0-9]{12})\]\][ \t]*\r?\n?$/.exec(line);
    if (match) {
      const widget = remaining.get(match[1]);
      if (widget) {
        flush();
        blocks.push({ type: "widget", widget });
        remaining.delete(widget.key);
      } else if (!streaming && !widgets.some((w) => w.key === match[1]))
        buffer += "[Widget unavailable]\n";
      continue;
    }
    if (
      streaming &&
      !line.endsWith("\n") &&
      /^ {0,3}(?:\[|\[\[|\[\[w(?:i(?:d(?:g(?:e(?:t(?::[a-z0-9\]]*)?)?)?)?)?)?)$/.test(
        line,
      )
    )
      continue;
    if (!line.trim()) inline = "";
    else
      for (const tick of line.matchAll(/(?<!\\)`+/g))
        inline = inline === tick[0] ? "" : inline || tick[0];
    buffer += line;
  }
  flush();
  if (!streaming)
    for (const widget of remaining.values())
      blocks.push({ type: "widget", widget });
  return blocks;
}
export function copyAnswer(text: string, widgets: WidgetMeta[] = []) {
  return widgets.length || text.includes("[[widget:")
    ? answerBlocks(text, widgets)
        .map((b) => (b.type === "text" ? b.text.trim() : b.widget.markdown))
        .join("\n\n")
    : text;
}
export function sheetText(rows: unknown[][], csv = false) {
  return rows
    .map((row) =>
      row
        .map((v) => {
          const text = String(v ?? "").replace(/[\t\r\n]+/g, " ");
          const safe =
            typeof v === "string" && /^\s*[=+\-@＝＋－＠]/u.test(text)
              ? "'" + text
              : text;
          return csv ? '"' + safe.replaceAll('"', '""') + '"' : safe;
        })
        .join(csv ? "," : "\t"),
    )
    .join("\r\n");
}
