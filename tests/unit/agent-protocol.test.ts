import { test } from "node:test";
import assert from "node:assert/strict";
import { decode } from "@toon-format/toon";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import {
  limitToolResult,
  pageSize,
  resultText,
  sourcePage,
} from "../../packages/agent/src/result-budget.ts";
import {
  dataBlock,
  executionScope,
  historyOutput,
  observationJson,
  renderResult,
} from "../../packages/agent/src/tool-output.ts";
import {
  childContext,
  teamInstructions,
} from "../../packages/agent/src/delegation.ts";
import { windowRefreshHint } from "../../packages/agent/src/device-scope.ts";
import { codingConfig } from "../../packages/agent/src/prompt.ts";
import { pinnedContext } from "../../packages/agent/src/agent-team-store.ts";
import { parseSkillDocument } from "../../packages/resources/src/skill-packages.ts";

test("the model gets raw source and intact line cursors, and script callers get parseable data", async () => {
  const content = '{"q":"literal \\n"}\nline two\r\n"東京"';
  for (const [name, key] of Object.entries({
    read_file: "content",
    files_read: "content",
    skills_resource: "content",
    skills_read: "instructions",
    history_read: "output",
  })) {
    const object = { sha256: "abc", nextOffset: 202, [key]: content };
    const tool: AgentTool = {
      name,
      label: name,
      description: "",
      parameters: { type: "object", properties: { path: { type: "string" } } },
      execute: async (_id, input) => {
        assert.deepEqual(input, { path: "file" });
        return { content: [dataBlock(object)], details: { actionId: "one" } };
      },
    };
    const wrapped = limitToolResult(tool, async () => assert.fail("no spill"));
    const props = (wrapped.parameters as any).properties;
    assert.equal(props.outputFormat.default, "toon");
    assert.equal(props.path.type, "string");
    const text = resultText(await wrapped.execute("a", { path: "file" }));
    assert.ok(text.endsWith(content));
    assert.match(text, /nextOffset: 202/);
    assert.equal(text, historyOutput(name, JSON.stringify(object)));
    assert.deepEqual(
      JSON.parse(
        resultText(
          await wrapped.execute("b", { path: "file", outputFormat: "json" }),
        ),
      ),
      object,
    );
  }
});
test("MCP text, structured content and tabular lists retain their data, arbitrary stdout remains text", () => {
  const object = {
    rows: [
      { a: 1, b: "x" },
      { a: 2, b: "y" },
    ],
  };
  const string = JSON.stringify(object);
  assert.equal(historyOutput("execute", string), string);
  assert.equal(
    historyOutput(
      "mcp_call",
      JSON.stringify({ content: [{ type: "text", text: "A\nB" }] }),
    ),
    "A\nB",
  );
  for (const [name, text] of [
    ["mcp_call", JSON.stringify({ content: [{ type: "text", text: string }] })],
    ["workspace_search", string + "\nExit code: 0"],
    ["external", string],
  ]) {
    const toon = historyOutput(name, text);
    assert.ok(toon.includes("rows[2]{a,b}:"));
    assert.deepEqual(decode(toon), object);
  }
  const mcp = {
    structuredContent: object,
    content: [{ type: "text", text: string }],
  };
  assert.deepEqual(decode(historyOutput("mcp_call", JSON.stringify(mcp))), {
    structuredContent: object,
  });
  assert.deepEqual(
    JSON.parse(historyOutput("mcp_call", JSON.stringify(mcp), "json")),
    mcp,
  );
  const device = {
    snapshot: "snap",
    effect: "valueVerified",
    elements: [{ fill: true, label: "7", role: "AXTextField" }],
  };
  assert.deepEqual(
    JSON.parse(
      observationJson(
        historyOutput("computer_snapshot", JSON.stringify(device)),
      ),
    ),
    device,
  );
  const hint = renderResult(
    "workspace_list",
    {
      content: [dataBlock(object), { type: "text", text: "next page" }],
      details: {},
    },
    "json",
  );
  assert.deepEqual(JSON.parse(resultText(hint)), {
    result: object,
    notes: ["next page"],
  });
});
test("device error codes survive hints containing colons and JSON output with notes", () => {
  const hint = windowRefreshHint("computer_click", false);
  for (const format of ["toon", "json"] as const) {
    const reply = renderResult(
      "computer_click",
      {
        content: [
          { type: "text", text: hint },
          { type: "text", text: "retry warning" },
        ],
        details: {},
        isError: true,
      },
      format,
    ).content[0]!;
    assert.equal(reply.type, "text");
    assert.equal(observationJson(reply.text, true), hint);
  }
});
test("concurrent agents apply the correct limit to text, pages, oversized output and JSON notices", async () => {
  await Promise.all(
    [30000, 60000, 100000, 100000, 100000].map((n, depth) =>
      executionScope.run({ depth, name: String(depth) }, async () => {
        const data = "x".repeat(n);
        const page = sourcePage(data, {}, pageSize());
        assert.equal(page.nextOffset, n - 1024);
        const tool: AgentTool = {
          name: "execute",
          label: "command",
          description: "",
          parameters: { type: "object" },
          execute: async (_, args) => ({
            content: [
              { type: "text", text: data + (args as { tail: string }).tail },
            ],
            details: {},
          }),
        };
        let spills = 0;
        const wrapped = limitToolResult(tool, async (value) => {
          spills++;
          assert.ok(value.includes(data));
          return '{"path":"x"}';
        });
        assert.equal(
          resultText(await wrapped.execute("1", { tail: "" })),
          data,
        );
        const spilled = resultText(await wrapped.execute("2", { tail: "!" }));
        assert.ok(spilled.startsWith("path: x"));
        assert.ok(spilled.endsWith("!"));
        const machine = JSON.parse(
          resultText(
            await wrapped.execute("3", { tail: "!", outputFormat: "json" }),
          ),
        );
        assert.equal(machine.saved.path, "x");
        assert.equal(spills, 2);
      }),
    ),
  );
});
test("depth, pinned schema intersection, and context shortening preserve the assignment", () => {
  assert.equal(codingConfig({}).maxSubagentDepth, 4);
  assert.equal(
    codingConfig({ RUNOZA_MAX_SUBAGENT_DEPTH: "0" }).maxSubagentDepth,
    0,
  );
  assert.equal(
    codingConfig({ RUNOZA_MAX_SUBAGENT_DEPTH: "2" }).maxSubagentDepth,
    2,
  );
  assert.equal(
    codingConfig({ RUNOZA_MAX_SUBAGENT_DEPTH: "-1" }).maxSubagentDepth,
    4,
  );
  const prompt = teamInstructions(false, true, true);
  assert.doesNotMatch(prompt, /run_subagent|run_skill/);
  assert.match(prompt, /send_to_parent/);
  const pins = pinnedContext([
    {
      id: "s",
      name: "server",
      allowed_tools: ["one"],
      pinnedSchemas: [
        { name: "one", inputSchema: { type: "object" } },
        { name: "two", inputSchema: {} },
      ],
    },
  ]);
  assert.match(pins, /one/);
  assert.doesNotMatch(pins, /two/);
  const manifest = parseSkillDocument(
    "---\nname: scan\ndescription: read\nallowed-tools: read_file mcp__server__one, read_file\n---\nRead.",
  );
  assert.deepEqual(manifest.manifest.allowedTools, [
    "read_file",
    "mcp__server__one",
  ]);
  const msgs: any[] = [
    { role: "user", content: "assignment" },
    { role: "assistant" },
    { role: "toolResult" },
    { role: "toolResult" },
    { role: "assistant" },
    { role: "toolResult" },
  ];
  const compacted = childContext(msgs, (ms) => ms.length <= 5);
  assert.equal(compacted[0], msgs[0]);
  assert.deepEqual(compacted.slice(2), msgs.slice(4));
});
