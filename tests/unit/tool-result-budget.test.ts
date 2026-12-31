import { toolResultBudget as ruFixture } from "./ru-locales.ts";
import test from "node:test";
import assert from "node:assert/strict";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import {
  limitToolResult,
  resultText,
  textPage,
} from "../../packages/agent/src/result-budget.ts";
import {
  searchFile,
  agentFilePath,
} from "../../packages/agent/src/agent-files.ts";
import {
  eligibleForArbiter,
  eligibleForFullAccess,
} from "../../packages/permissions/src/policy.ts";

test("export follows the configured reviewer/full-access eligibility and rejects unsafe paths", () => {
  const value = {
    path: "runoza-files/results/test.txt",
    destination: "result.txt",
    expectedHash: null,
  };
  for (const check of [eligibleForArbiter, eligibleForFullAccess]) {
    assert.equal(check("files_export", JSON.stringify(value)), true);
    for (const [path, allowed] of [
      ["attachment:01234567-89ab-cdef-0123-456789abcdef", true],
      ["attachment:../foo", false],
      ["attachment:example", false],
    ] as const)
      assert.equal(
        check("files_export", JSON.stringify({ ...value, path })),
        allowed,
      );
    assert.equal(
      check(
        "files_export",
        JSON.stringify({ ...value, destination: "../secret" }),
      ),
      false,
    );
    assert.equal(
      check("files_export", JSON.stringify({ ...value, path: "/etc/passwd" })),
      false,
    );
    assert.equal(
      check("files_export", JSON.stringify({ ...value, expectedHash: "bad" })),
      false,
    );
  }
});

test("every tool result crosses the same 30000-character boundary without losing errors or repeating actions", async () => {
  for (const size of [29999, 30000, 30001, 200000]) {
    let calls = 0,
      saves = 0;
    const text = ruFixture.letter.repeat(size);
    const tool: AgentTool = {
      name: "fixture",
      label: "fixture",
      description: "",
      parameters: { type: "object", properties: {} },
      execute: async () => {
        calls++;
        return {
          content: [{ type: "text", text }],
          details: { actionId: "fixture" },
          isError: true,
          terminate: true,
        };
      },
    };
    const wrapped = limitToolResult(tool, async (saved, result) => {
      saves++;
      assert.equal(saved, text);
      assert.equal(result.isError, true);
      return JSON.stringify({
        path: "runoza-files/results/test.txt",
        chars: saved.length,
      });
    });
    const result = await wrapped.execute(
      "id",
      {},
      new AbortController().signal,
    );
    assert.equal(calls, 1);
    assert.equal(saves, Number(size > 30000));
    assert.equal(result.isError, true);
    assert.equal(result.terminate, true);
    assert.deepEqual(result.details, { actionId: "fixture" });
    assert.ok(resultText(result).length <= 30000);
  }
});
test("only successful search results shown in full supply edit revisions", async () => {
  for (const outputFormat of ["toon", "json"]) {
    let visible = 0;
    const tool: AgentTool = {
      name: "workspace_search",
      label: "Search",
      description: "",
      parameters: { type: "object", properties: {} },
      execute: async (id) => ({
        content: [
          { type: "text", text: id === "big" ? "x".repeat(30001) : "result" },
        ],
        details: {},
        isError: id === "error",
      }),
    };
    const wrapped = limitToolResult(
      tool,
      async () => '{"path":"saved"}',
      undefined,
      () => visible++,
    );
    for (const id of ["big", "error", "ok"]) {
      await wrapped.execute(id, { outputFormat });
      assert.equal(visible, Number(id === "ok"));
    }
  }
});

test("multiblock and non-text results are archived completely", async () => {
  const content = [
    { type: "image" as const, data: "a".repeat(60000), mimeType: "image/png" },
    { type: "text" as const, text: "tail-marker" },
  ];
  let saved = "";
  const tool: AgentTool = {
    name: "fixture",
    label: "fixture",
    description: "",
    parameters: { type: "object", properties: {} },
    execute: async () => ({ content, details: {} }),
  };
  const result = await limitToolResult(tool, async (text) => {
    saved = text;
    return "saved";
  }).execute("id", {}, new AbortController().signal);
  assert.deepEqual(JSON.parse(saved), content);
  assert.equal(resultText(result), "saved");
});
test("bounded pages reconstruct Unicode and escaped control characters without gaps", () => {
  const original = ruFixture.escaped.repeat(15000) + "TAIL";
  for (const limit of [2, 101, 20000]) {
    let offset = 0,
      restored = "";
    do {
      const page = textPage(original, offset, limit);
      assert.ok(JSON.stringify(page).length < 50000);
      restored += page.content;
      if (page.nextOffset === null) break;
      assert.ok(page.nextOffset > offset);
      offset = page.nextOffset;
    } while (true);
    assert.equal(restored, original);
  }
  assert.throws(() => textPage("😀", 1), /FILE_RANGE/);
  assert.throws(() => textPage("x", -1), /FILE_RANGE/);
  assert.throws(() => textPage("x", 0, 50001), /FILE_RANGE/);
});
test("literal search is bounded on huge single-line JSON and has usable continuation offsets", () => {
  const text = '"' + ("x".repeat(30000) + "NEEDLE😀").repeat(45) + '"';
  const offsets: number[] = [];
  let offset = 0;
  do {
    const result = searchFile(text, "NEEDLE", offset, 20);
    assert.ok(JSON.stringify(result).length < 50000);
    for (const match of result.matches) {
      assert.equal(text.slice(match.offset, match.offset + 6), "NEEDLE");
      offsets.push(match.offset);
    }
    if (result.nextOffset === null) break;
    assert.ok(result.nextOffset > offset);
    offset = result.nextOffset;
  } while (true);
  assert.equal(new Set(offsets).size, 45);
  for (const path of [
    "/etc/passwd",
    "runoza-files/../secret",
    "runoza-files/a\\b",
    "runoza-files//x",
    "runoza-files/",
  ])
    assert.throws(() => agentFilePath(path), /FILE_PATH/);
});
test("window image stays in the vision result, independent of base64 text length", async () => {
  const data = "a".repeat(155000);
  const tool: AgentTool = {
    name: "computer_view",
    description: "",
    label: "View",
    parameters: { type: "object", properties: {} },
    execute: async () => ({
      content: [
        { type: "text", text: "Window" },
        { type: "image", mimeType: "image/jpeg", data },
      ],
      details: {},
    }),
  };
  const result = await limitToolResult(tool, async () =>
    assert.fail("Unexpected file fallback"),
  ).execute("id", {});
  assert.equal(result.content[1]?.type, "image");
});

test("oversized command output keeps failure diagnostics with the archive handle", async () => {
  const output =
    "x".repeat(51000) +
    "🔎".repeat(2000) +
    "\nFAILED: old behavior\nExit code: 1";
  let calls = 0;
  const tool: AgentTool = {
    name: "execute",
    label: "command",
    description: "",
    parameters: { type: "object", properties: {} },
    execute: async () => ({
      content: [{ type: "text", text: output }],
      details: {},
      isError: true,
    }),
  };
  const wrapped = limitToolResult(
    tool,
    async (text) => {
      assert.equal(text, output);
      calls++;
      return "saved result";
    },
    { model: "local", maxTokens: 512 },
  );
  const result = await wrapped.execute("id", {});
  assert.equal(calls, 1);
  assert.equal(result.isError, true);
  assert.equal(result.content.length, 2);
  assert.match(
    resultText(result),
    /^saved result[\s\S]*FAILED: old behavior\nExit code: 1$/,
  );
  assert.equal(resultText(result).includes("�"), false);
  assert.ok(resultText(result).length < 1200);
});

import { sourcePages } from "../../packages/agent/src/result-budget.ts";
test("render actual source and retain every requested page without altering the journal or crossing user turns", () => {
  const page = (id: string, text: string, path = "src/a.ts") => [
    {
      role: "assistant",
      tool_calls: [
        {
          id,
          function: { name: "read_file", arguments: JSON.stringify({ path }) },
        },
      ],
    },
    {
      role: "tool",
      tool_call_id: id,
      content:
        JSON.stringify({
          sha256: "f".repeat(64),
          offset: 0,
          nextOffset: null,
          content: text,
        }) + "\nExit code: 0\nNotice",
    },
  ];
  const body = 'const a = "quote";\n\t' + "abc".repeat(200);
  const old = page("old", body);
  const other = {
    role: "tool",
    tool_call_id: "other",
    content: old[1]!.content,
  };
  const messages = [
    ...old,
    { role: "user", content: "again" },
    ...page("a", body),
    ...page("b", body, "src/b.ts"),
    ...page("c", "changed"),
    ...page("d", body),
    other,
  ];
  const before = JSON.stringify(messages);
  const shown = sourcePages(messages);
  assert.equal(JSON.stringify(messages), before);
  assert.equal(shown[1], old[1]);
  assert.ok(String(shown[4]!.content).includes(body));
  assert.ok(String(shown[6]!.content).includes(body));
  assert.ok(String(shown[8]!.content).includes("changed"));
  assert.ok(
    String(shown[10]!.content).includes(body) &&
      String(shown[10]!.content).endsWith("Exit code: 0\nNotice"),
  );
  assert.equal(shown.at(-1), other);
});

import { sourcePage } from "../../packages/agent/src/result-budget.ts";
test("line reads use inclusive search coordinates, preserve CRLF and keep legacy offsets distinct", () => {
  const file = "first\r\n😀 two\r\nthree\nlast";
  assert.deepEqual(sourcePage(file, { startLine: 2, endLine: 3 }), {
    content: "😀 two\r\nthree\n",
    startLine: 2,
    endLine: 3,
    totalLines: 4,
    offset: 7,
    nextOffset: null,
  });
  assert.equal(
    sourcePage(file, { startLine: 4, endLine: 100 }).content,
    "last",
  );
  assert.equal(sourcePage(file, { endLine: 1 }).content, "first\r\n");
  assert.deepEqual(
    sourcePage(file, { offset: 7, limit: 2 }),
    textPage(file, 7, 2),
  );
  assert.equal(sourcePage("", {}).content, "");
  assert.equal(sourcePage("one\n", { startLine: 1 }).content, "one\n");
  for (const range of [
    { startLine: 0 },
    { startLine: 2, endLine: 1 },
    { startLine: 5 },
    { continueAt: 8 },
    { continueAt: 3, startLine: 1 },
    { startLine: 2, limit: 20 },
    { endLine: 0 },
    { continueAt: 7, endLine: 1 },
  ])
    assert.throws(() => sourcePage(file, range), /FILE_RANGE/);
});
test("source cursor guarantees progress across long lines, page boundaries and escaped text", () => {
  const text =
    "line 1\n" + "😀".repeat(14500) + "\r\n" + "\t".repeat(26000) + "\nend";
  let continueAt = 0,
    all = "";
  for (let n = 0; n < 12; n++) {
    const page = sourcePage(text, { continueAt });
    assert.ok(page.content.length > 0 && page.content.length <= 20000);
    assert.ok(JSON.stringify(page).length < 50000);
    all += page.content;
    if (page.nextOffset === null) break;
    assert.ok(page.nextOffset > continueAt);
    continueAt = page.nextOffset;
  }
  assert.equal(all, text);
});

import {
  renderResult,
  dataBlock,
} from "../../packages/agent/src/tool-output.ts";
test("return overlapping ranges in full without altering earlier pages", () => {
  const text = "line 1\n" + "x".repeat(400) + "\n" + "y".repeat(400) + "\nend";
  const read = (id: string, range: object, revision = "a") => {
    const result = renderResult(
      "read_file",
      {
        details: {},
        content: [
          dataBlock({
            sha256: revision.repeat(64),
            size: text.length,
            chars: text.length,
            ...sourcePage(text, range),
          }),
        ],
      },
      "toon",
    );
    return [
      {
        role: "assistant",
        tool_calls: [
          {
            id,
            function: {
              name: "read_file",
              arguments: JSON.stringify({ path: "a", ...range }),
            },
          },
        ],
      },
      {
        role: "tool",
        tool_call_id: id,
        content: (result.content[0] as { text: string }).text,
      },
    ];
  };
  const first = read("1", { endLine: 2 });
  const wire = sourcePages([
    ...first,
    ...read("2", { startLine: 3 }),
    ...read("3", { startLine: 2, endLine: 3 }),
    ...read("4", { startLine: 2, refresh: true }),
    ...read("5", { startLine: 2 }, "b"),
  ]);
  assert.equal(wire[1], first[1]);
  assert.ok(String(wire[5]!.content).includes("x".repeat(400)));
  assert.ok(String(wire[7]!.content).includes("x".repeat(400)));
  assert.ok(String(wire[9]!.content).includes("x".repeat(400)));
});
