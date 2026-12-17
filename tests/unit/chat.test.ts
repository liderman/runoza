import test from "node:test";
import assert from "node:assert/strict";
import { chatDictionaries } from "../../packages/app/src/chat-locales.ts";
import { validateEndpoint } from "@runoza/providers";
test("chat locale parity and provider endpoint validation", () => {
  assert.deepEqual(
    Object.keys(chatDictionaries.en).sort(),
    Object.keys(chatDictionaries.ru).sort(),
  );
  assert.equal(
    validateEndpoint("http://localhost:4000/v1/", "compatible"),
    "http://localhost:4000/v1",
  );
  for (const endpoint of [
    "file:///tmp/a",
    "https://a:b@example.com/v1",
    "https://example.com/v1?key=secret",
    "http://169.254.169.254/",
  ])
    assert.throws(() => validateEndpoint(endpoint, "compatible"));
  assert.throws(() => validateEndpoint("https://example.com/v1", "openrouter"));
});

import { generatedTitle } from "../../packages/chat/src/assistant-settings.ts";
test("model analysis is never used as a chat title", () => {
  assert.equal(
    generatedTitle(
      "<analysis>\ninternal notes\n</analysis>\n«Управление ZCode»",
    ),
    "Управление ZCode",
  );
  assert.equal(generatedTitle("<analysis>\ninternal notes"), "");
  assert.equal(generatedTitle("<think>draft</think> Test title"), "Test title");
});

import { workingActions } from "../../packages/chat/src/context.ts";
test("long prior command history keeps IDs, failures and fresh results without mutating checkpoint input", () => {
  const actions = Array.from({ length: 80 }, (_, i) => ({
    id: String(i),
    tool: "execute",
    input: "git diff",
    output: "x".repeat(2000),
    output_chars: 2000,
    status: i === 5 ? "failed" : "completed",
  }));
  const view = workingActions(actions);
  assert.deepEqual(
    view.map((a) => a.id),
    actions.map((a) => a.id),
  );
  assert.match(view[0]!.output, /history_read/);
  assert.equal(actions[0]!.output.length, 2000);
  assert.deepEqual(view[5], actions[5]);
  assert.deepEqual(view.slice(-4), actions.slice(-4));
  assert.ok(JSON.stringify(view).length < JSON.stringify(actions).length / 4);
  assert.deepEqual(workingActions(actions.slice(0, 8)), actions.slice(0, 8));
});

import { priorWorkspaceTurns } from "../../packages/chat/src/context.ts";
test("replayed commands preserve JSON selection and distinguish spill notices from literal output", () => {
  const output = JSON.stringify({ path: "runoza-files/results/1.txt" });
  const action = {
    id: "1",
    tool: "execute",
    input: "test",
    output,
    output_chars: output.length,
    status: "failed",
  };
  const messages = priorWorkspaceTurns(
    [
      action,
      { ...action, id: "2", saved_notice: true },
      { ...action, id: "3", result_format: "json" },
    ],
    "fixture",
  )!;
  const result = (i: number) => {
    const m = messages[i]!;
    if (m.role !== "toolResult" || m.content[0]?.type !== "text")
      return assert.fail();
    assert.equal(m.isError, true);
    return m.content[0].text;
  };
  assert.equal(result(1), output);
  assert.equal(result(3), "path: runoza-files/results/1.txt");
  assert.deepEqual(JSON.parse(result(5)), { text: output });
  assert.match(JSON.stringify(messages[4]), /"outputFormat":"json"/);
});
