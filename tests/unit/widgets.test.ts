import test from "node:test";
import assert from "node:assert/strict";
import {
  answerBlocks,
  copyAnswer,
  resolveSelection,
  sheetText,
  widgetSchema,
  widgetMarkdown,
  standaloneWidget,
  type WidgetRecord,
} from "@runoza/contracts";
import { validateTools } from "@runoza/execution";
import type { Database } from "@runoza/db";
import {
  fitWidgetTools,
  widgetTools,
} from "../../packages/agent/src/widgets.ts";
import { formattedTool } from "../../packages/agent/src/tool-output.ts";
import { checkToolDescriptions } from "../tool-contract.ts";
import { publicationLinks } from "../../packages/agent/src/published-links.ts";
import {
  finalText,
  widgetReferenceLabel,
  branchWidgets,
} from "../../packages/app/src/widget-messages.ts";
test("widget declarations adapt to the actual prompt and preserve the selected mode", () => {
  const menu = (
    context: number,
    mode: "auto" | "requested" | "text",
    hasWidgets = false,
    basePrompt = "Instructions",
  ) => {
    const widgets = widgetTools({} as Database, "fixture", mode).map((tool) =>
      formattedTool(tool, async () => assert.fail("No execution")),
    );
    const result = fitWidgetTools({
      model: "fixture",
      context,
      output: 256,
      basePrompt,
      tools: [],
      widgets,
      mode,
      hasWidgets,
    });
    checkToolDescriptions(result.tools.map((tool) => ({ function: tool })));
    return {
      names: result.tools.map((tool) => tool.name),
      prompt: result.prompt,
      size: JSON.stringify(result.tools).length,
    };
  };
  const full = menu(8192, "auto");
  assert.deepEqual(full.names, [
    "widget_create",
    "widget_read",
    "widget_update",
  ]);
  const compact = menu(3000, "requested");
  assert.deepEqual(compact.names, full.names);
  assert.match(compact.prompt, /explicitly asks/);
  assert.ok(compact.size < full.size);
  assert.deepEqual(menu(8192, "text", true).names, ["widget_read"]);
  assert.deepEqual(
    menu(8192, "auto", false, "Instructions ".repeat(7000)).names,
    [],
  );
  assert.deepEqual(menu(8192, "auto").names, full.names);
});

const spec = widgetSchema.parse({
  title: "Revenue",
  summary: "Three days",
  source: "Report",
  panels: [
    {
      type: "line",
      columns: ["Day", "Amount"],
      unit: "EUR",
      rows: [
        ["Mon", 0],
        ["Tue", null],
        ["Wed", 40],
      ],
    },
  ],
});
const w: WidgetRecord = {
  key: "012345abcdef",
  family: "012345abcdef",
  messageId: "m",
  version: 1,
  created: new Date().toISOString(),
  title: spec.title,
  summary: spec.summary,
  definition: spec,
  markdown: widgetMarkdown(spec, 1),
};
const other = { ...w, key: "abcdef123456", family: "abcdef123456" };
const mark = (k: string) => "[[widget:" + k + "]]";
const a = mark(w.key),
  b = mark(other.key);
const order = (s: string) =>
  answerBlocks(s, [w, other]).map((c) =>
    c.type === "widget" ? c.widget.key : c.text.trim(),
  );
test("selected points keep their labels, units and missing values in the conversation", () => {
  const reference = resolveSelection(w, { key: w.key, panel: 0, rows: [0, 1] });
  assert.equal(
    widgetReferenceLabel(reference),
    "Revenue · Mon · 0 · Tue · — · EUR",
  );
});
test("inline placements use IDs, keep paragraphs and recover skipped or duplicated calls", () => {
  assert.deepEqual(order(b + "\n\nBetween\n\n" + a + "\n" + b + "\nEnd"), [
    other.key,
    "Between",
    w.key,
    "End",
  ]);
  assert.deepEqual(order("Before"), ["Before", w.key, other.key]);
  assert.deepEqual(answerBlocks(a, [w]), [{ type: "widget", widget: w }]);
  assert.equal(copyAnswer("legacy"), "legacy");
  assert.deepEqual(answerBlocks("Intro\n[[widget:0123", [w], true), [
    { type: "text", text: "Intro\n" },
  ]);
  assert.match(copyAnswer(mark("111111111111"), [w]), /unavailable/);
  assert.equal(copyAnswer(a, [w]), w.markdown);
  assert.ok(!copyAnswer(a, [w]).includes("[[widget:"));
});
test("literal markers never execute inside quotes, code, escaped syntax or normal text", () => {
  const ticks = String.fromCharCode(96).repeat(3);
  for (const literal of [
    "> " + a,
    "\\" + a,
    "    " + a,
    "before " + a,
    [ticks + "md", a, ticks].join("\n"),
    ["~~~", a, "~~~"].join("\n"),
    ["`example", a, "end`"].join("\n"),
  ]) {
    assert.deepEqual(answerBlocks(literal, [w], true), [
      { type: "text", text: literal },
    ]);
  }
});
test("historical copy preserves zeros, nulls and units, ignores activity and truncates long tables", () => {
  for (const s of ["| Mon | 0 |", "| Tue | — |", "EUR", "Report"])
    assert.ok(w.markdown.includes(s));
  assert.match(
    widgetMarkdown(
      {
        ...spec,
        panels: [
          {
            type: "table",
            columns: ["a"],
            rows: Array.from({ length: 44 }, () => [1]),
          },
        ],
      },
      1,
    ),
    /\(\+24\)/,
  );
  assert.equal(
    finalText({
      role: "assistant",
      id: "m",
      created_at: w.created,
      parent_id: null,
      content: "working " + a,
      widgets: [w],
      parts: [
        { type: "text", id: "a", text: "working" },
        { type: "tool", actionId: "op", id: "op" },
        { type: "text", id: "b", text: a },
      ],
    }),
    a,
  );
});
test("references resolve against the exact revision and reject foreign rows or fields", () => {
  const s = resolveSelection(w, {
    key: w.key,
    panel: 0,
    rows: [0, 1],
    columns: [1],
  });
  assert.deepEqual(
    JSON.parse(s.excerpt).rows.map((r: { cells: unknown[] }) => r.cells[1]),
    [0, null],
  );
  assert.equal(s.version, 1);
  for (const x of [
    { key: other.key },
    { panel: 5 },
    { rows: [5] },
    { columns: [2] },
    { values: { absent: true } },
    { region: [-1, 0, 1, 1] },
  ])
    assert.throws(() => resolveSelection(w, { key: w.key, ...x }));
  const view = branchWidgets({
    messages: [
      { id: "1", parent_id: null, widgets: [w] },
      { id: "2", parent_id: null, widgets: [other] },
    ],
    conversation: { head_id: "1" },
  });
  assert.deepEqual(
    view.map((x) => x.key),
    [w.key],
  );
});
test("validate one display format, numeric series, form constraints and bounded sizes", () => {
  for (const patch of [
    { html: "x" },
    { panels: [] },
    { panels: [{ type: "bar", columns: ["x", "y"], rows: [[1, "NaN"]] }] },
    { panels: [{ type: "pie", columns: ["a", "b"], rows: [["x", -1]] }] },
    {
      panels: [
        {
          type: "form",
          fields: [
            { name: "a", label: "Days", type: "slider", min: 10, max: 1 },
          ],
        },
      ],
    },
    { panels: [{ type: "table", columns: ["x", "y"], rows: [[1]] }] },
  ])
    assert.equal(widgetSchema.safeParse({ ...spec, ...patch }).success, false);
});
test("spreadsheet copies quote formula strings without turning negative numbers into text", () => {
  assert.equal(
    sheetText([['=HYPERLINK("x")', -10, "foo\nbar"]], true),
    '"\'=HYPERLINK(""x"")","-10","foo bar"',
  );
  assert.equal(sheetText([[" @x", null, 0]]), "' @x\t\t0");
  assert.ok(
    !standaloneWidget({ ...spec, title: "<script>alert(1)</script>" }).includes(
      "<script>alert(1)",
    ),
  );
});
test("return actual publication URLs when the model drops a byte in the slug", () => {
  const link = "https://test.invalid/a/%D0%B7%D0%B0-0123456789abcdefabcd/";
  const bad = link.replace("%D0%B0", "");
  assert.equal(
    publicationLinks("[link](" + bad + ")", new Set([link])),
    "[link](" + link + ")",
  );
  assert.equal(publicationLinks("Done", new Set([link])), "Done\n\n" + link);
  assert.equal(publicationLinks(link, new Set([link])), link);
});
test("only ui resources are eligible for MCP app rendering and private tool metadata stays out of the catalog", () => {
  const tool = { name: "stock", inputSchema: { type: "object" } };
  const [app, plain] = validateTools([
    {
      ...tool,
      _meta: {
        ui: { resourceUri: "ui://reports/stock", visibility: ["app"] },
        private: "secret",
      },
    },
    { ...tool, _meta: { ui: { resourceUri: "https://example.test/" } } },
  ]);
  assert.equal(app.uiUri, "ui://reports/stock");
  assert.equal(app.appOnly, true);
  assert.equal(plain.uiUri, undefined);
  assert.equal("_meta" in app, false);
});

test("standalone reports show submitted inputs as fixed values without a disconnected form action", () => {
  const html = standaloneWidget({
    title: "Report",
    summary: "Trip budget",
    panels: [
      {
        type: "form",
        fields: [{ type: "number", label: "Days", name: "days", value: 7 }],
        action: "Recalculate",
      },
      { type: "metric", text: "42000" },
    ],
  });
  assert.match(html, /<dt>Days<\/dt><dd>7<\/dd>/);
  assert.match(html, /42000/);
  assert.doesNotMatch(html, /<input|Recalculate/);
});
