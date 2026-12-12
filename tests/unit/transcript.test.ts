import test from "node:test";
import assert from "node:assert/strict";
import {
  appendTranscript,
  assistantAnswerText,
  assistantTranscript,
  recordedActionHeader,
  type MessagePart,
} from "../../packages/contracts/src/index.ts";
test("transcript: stable IDs, adjacent deltas, tools split thoughts, legacy stays legacy", () => {
  let seq = 0;
  const id = () => String(++seq);
  let parts: MessagePart[] | null = [];
  parts = appendTranscript(parts, "thinking", "", "Plan", id);
  parts = appendTranscript(parts, "thinking", "Plan", "Plan carefully", id);
  assert.equal(parts!.length, 1);
  assert.equal(parts![0]!.id, "1");
  parts!.push({ id: "tool", type: "tool", actionId: "action" });
  parts = appendTranscript(parts, "text", "", "Result", id);
  parts = appendTranscript(
    parts,
    "thinking",
    "Plan carefully",
    "Plan carefully. Verify",
    id,
  );
  parts = appendTranscript(parts, "text", "Result", "Result. Final", id);
  assert.deepEqual(
    parts!.map((p) => p.type),
    ["thinking", "tool", "text", "thinking", "text"],
  );
  assert.deepEqual(
    appendTranscript(parts, "text", "Result. Final", "Result. Final", id),
    parts,
  );
  assert.equal(appendTranscript(null, "text", "", "Legacy", id), null);
  assert.throws(
    () => appendTranscript([], "text", "before", "changed", id),
    /Non-monotonic/,
  );
});

test("action-history echoes never enter a cumulative answer, including split headers", () => {
  const answer = "Verified result.\n";
  const generated =
    answer + recordedActionHeader + '\n[{"id":"fixture","output":"partial';
  let visible = "";
  for (let length = 1; length <= generated.length; length++) {
    const next = assistantAnswerText(generated.slice(0, length), true);
    assert.ok(next.startsWith(visible));
    assert.ok(answer.startsWith(next));
    visible = next;
  }
  assert.equal(assistantAnswerText(generated), answer);
  const ordinary = "Recorded results are available under the run.";
  assert.equal(assistantAnswerText(ordinary, true), ordinary);
});

test("existing responses hide the echoed suffix while preserving their tool entries", () => {
  const content = "Answer " + recordedActionHeader + '\n[{"id":"fixture"}]';
  const parts: MessagePart[] = [
    { id: "one", type: "text", text: content.slice(0, 40) },
    { id: "tool", type: "tool", actionId: "action" },
    { id: "two", type: "text", text: content.slice(40) },
  ];
  assert.deepEqual(assistantTranscript(content, parts), {
    content: "Answer ",
    parts: [{ ...parts[0], text: "Answer " }, parts[1]],
  });
  assert.deepEqual(assistantTranscript(content, null), {
    content: "Answer ",
    parts: null,
  });
});

import { windowHistoryHeader } from "../../packages/contracts/src/index.ts";
test("Assistant replies do not leak the internal window history summary", () => {
  const text = "Сделано. ";
  const echo = windowHistoryHeader + "computer_click (completed)]";
  for (let i = 1; i <= echo.length; i++)
    assert.equal(assistantAnswerText(text + echo.slice(0, i), true), text);
  assert.equal(assistantAnswerText(text + echo), text);
  assert.equal(
    assistantAnswerText(text + "[Previous Mac]"),
    text + "[Previous Mac]",
  );
});
