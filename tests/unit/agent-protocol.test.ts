import { escapedToolContent } from "../fixtures/locales.ts";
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
  const content = escapedToolContent;
  for (const [name, key] of Object.entries({
    read_file: "content",
    files_read: "content",
    skills_resource: "content",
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
  assert.throws(
    () => childContext(msgs, (ms) => ms.length <= 5),
    /CONTEXT_LIMIT/,
  );
  msgs.push(
    ...Array.from({ length: 8 }, () => ({ role: "user", content: "recent" })),
  );
  const compacted = childContext(msgs, (ms) => ms.length <= 12);
  assert.equal(compacted[0], msgs[0]);
  assert.deepEqual(compacted.slice(2), msgs.slice(4));
});

test("failed text stays literal even if it looks like JSON, structured errors have one encoding", () => {
  const text = '{"error":"raw \\n text"}';
  const failure = {
    content: [{ type: "text" as const, text }],
    isError: true,
    details: {},
  };
  assert.equal(resultText(renderResult("read_file", failure, "toon")), text);
  assert.deepEqual(
    JSON.parse(resultText(renderResult("read_file", failure, "json"))),
    { text },
  );
  const data = {
    error: "FILE_PATH",
    message: 'Check "folder"\nRetry with a relative path.',
  };
  for (const format of ["toon", "json"] as const) {
    const rendered = renderResult(
      "files_read",
      { ...failure, content: [dataBlock(data)] },
      format,
    );
    assert.ok(rendered.isError);
    const value = resultText(rendered);
    assert.deepEqual(
      format === "toon" ? decode(value) : JSON.parse(value),
      data,
    );
    assert.equal(
      historyOutput("files_read", JSON.stringify(data), format),
      value,
    );
  }
});
test("skill guidance favors the requested outcome, named delegation only when allowed", () => {
  for (const child of [false, true]) {
    const prompt = teamInstructions(true, true, child);
    assert.match(prompt, /Prefer the most specific skill/);
    assert.match(prompt, /file extension alone is not enough/);
    assert.match(prompt, /call run_skill\(name, input\) directly/);
    assert.doesNotMatch(prompt, /skills_read|versionId/);
    assert.match(
      prompt,
      /skills_search when the user asks .*no listed skill fits/,
    );
    assert.doesNotMatch(
      teamInstructions(true, false, child),
      /most specific skill|skills_read|skills_search|skills_install|run_skill/,
    );
  }
});

test("a skill child gets execution guidance instead of a fresh selection prompt", () => {
  const prompt = teamInstructions(true, true, true, { runningSkill: true });
  assert.match(prompt, /skill is already active/);
  assert.doesNotMatch(prompt, /Prefer the most specific skill|skills_install/);
  assert.doesNotMatch(
    teamInstructions(false, true, true, { runningSkill: true }),
    /run_skill/,
  );
});
test("prompts match the tools available at this depth and explain dependencies and routing", () => {
  const primary = teamInstructions(true, true, false, {
    mcp: "call",
    batch: true,
  });
  for (const name of [
    "run_subagent(task)",
    "send_message(name, message)",
    "ask the child to use send_to_parent",
    "wait_for_agent",
    "run_skill(name, input)",
    "skills_search",
    "tools_search",
    "read_batch",
    "mcp_search",
    "mcp_schema",
    "mcp_call",
    "parallel",
    "prerequisites",
    "denials",
    "uncertain",
  ])
    assert.ok(primary.includes(name), name);
  assert.doesNotMatch(primary, /send_to_parent\(/);
  const leaf = teamInstructions(false, true, true, { mcp: "metadata" });
  assert.match(leaf, /send_to_parent\(message\)/);
  assert.match(leaf, /ordinary text/);
  assert.doesNotMatch(leaf, /skills_read/);
  assert.doesNotMatch(
    leaf,
    /run_skill|run_subagent|send_message|wait_for_agent|mcp_call|read_batch/,
  );
  assert.doesNotMatch(
    teamInstructions(false, false, false, { discover: false }),
    /tools_search|skills_search|run_skill|run_subagent/,
  );
});

import { allBrowserTools, computerTools } from "@runoza/contracts";
import { checkToolDescriptions } from "../tool-contract.ts";
import { createReadBatchTool } from "../../packages/agent/src/read-batch.ts";

test("device schemas and nested batch fields have descriptions without modifying input validation", () => {
  const tools = Object.entries({ ...allBrowserTools, ...computerTools }).map(
    ([name, schema]) => ({
      ...schema,
      name,
      label: name,
      execute: async () => ({ content: [], details: {} }),
    }),
  );
  const original = JSON.stringify(tools);
  const batch = createReadBatchTool({
    tools: [],
    signal: new AbortController().signal,
    authorize: async () => {},
  });
  checkToolDescriptions(
    [...tools, batch].map((tool) => ({
      function: limitToolResult(tool, async () => assert.fail()),
    })),
  );
  assert.equal(JSON.stringify(tools), original);
});

test("whole historical reads unwrap the recorded data while partial pages and stdout stay literal", () => {
  const text = 'literal "value"\n\\second';
  const output = JSON.stringify({ content: text, sha256: "sha" });
  function read(tool: string, nextOffset: number | null) {
    return historyOutput(
      "history_read",
      JSON.stringify({ tool, offset: 0, nextOffset, output }),
    );
  }
  assert.ok(read("read_file", null).endsWith(text));
  assert.ok(read("read_file", 42).endsWith(output));
  assert.ok(read("execute", null).endsWith(output));
  assert.equal(
    historyOutput(
      "mcp_call",
      JSON.stringify({ isError: false, content: [{ type: "text", text }] }),
    ),
    text,
  );
});

test("skill search stays in TOON when restoring old JSON history", () => {
  const rows = [{ name: "slides", description: "Create, review or restyle" }];
  const legacy = JSON.stringify({
    skills: [{ ...rows[0], id: "secret-id", versionId: "v1", likes: 12 }],
    total: 1,
  });
  const restored = historyOutput("skills_search", legacy, "json");
  assert.deepEqual(decode(restored), rows);
  assert.equal(historyOutput("skills_search", restored, "toon"), restored);
});
