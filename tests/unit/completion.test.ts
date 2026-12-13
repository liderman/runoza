import test from "node:test";
import assert from "node:assert/strict";
import { CompletionEvidence } from "../../packages/agent/src/completion.ts";
import { retryableReviewFormat } from "../../packages/permissions/src/policy.ts";

function feature() {
  const e = new CompletionEvidence();
  e.observe(
    "edit_file",
    {
      path: "api.ts",
      oldText: "interface Api {}",
      newText: "interface Api { saveNote?(text:string):void }",
    },
    false,
    "",
  );
  e.observe(
    "write_file",
    { path: "app.tsx", content: "api.saveNote?.(text)" },
    false,
    "",
  );
  return e;
}
const command = "cd project && npm run test:ui -- tests/save.test.ts";
const result = "✓ tests/save.test.ts (1 test)\nTests  1 passed (1)";
const body =
  'test("saves",async()=>{await app.saveNote(text);expect(file()).toEqual(text)})';
test("an optional call, a mock and green UI suite cannot substantiate completion", () => {
  const e = feature();
  e.observe(
    "write_file",
    {
      path: "tests/save.test.ts",
      content: "const api={saveNote:vi.fn()};" + body,
    },
    false,
    "",
  );
  e.observe("execute", { command }, false, result);
  assert.match(e.guidance(), /No concrete implementation/);
  assert.doesNotMatch(e.guidance(), /saveNote/);
  assert.equal(e.pending(), true);
  assert.doesNotMatch(e.report("**Готово!** Всё работает.", true), /Готово/);
  assert.match(
    e.report("Partially implemented, host is missing.", false),
    /host is missing/,
  );
  assert.match(e.report("Done.", false), /saveNote/);
  assert.match(
    e.report("Готово!\nИзменён editor.ts", true),
    /Изменён editor.ts/,
  );
});
test("real adapter and focused check must match, in order, and go stale after an edit", () => {
  const e = feature();
  e.observe(
    "read_file",
    { path: "host.cjs" },
    false,
    JSON.stringify({
      content: "module.exports = {saveNote: async (value) => persist(value)}",
    }) + "\nExit code: 0",
  );
  assert.equal(e.gaps().missing.size, 0);
  e.observe("read_file", { path: "tests/save.test.ts" }, false, body);
  for (const [cmd, failed, log] of [
    [command, true, result],
    [command + " | tail", false, result],
    [command, false, "Tests 0 passed"],
    ["npm run typecheck", false, result],
    ["npm test", false, "Tests 10 passed"],
  ] as const) {
    e.observe("execute", { command: cmd }, failed, log);
    assert.equal(e.pending(), true, cmd);
  }
  e.observe("execute", { command }, false, result);
  assert.equal(e.pending(), false);
  assert.equal(e.report("Done.", false), "Done.");
  e.observe(
    "edit_file",
    { path: "app.tsx", oldText: "text", newText: "text.trim()" },
    false,
    "",
  );
  assert.equal(e.pending(), true);
  e.observe(
    "write_file",
    { path: "host.cjs", content: "module.exports = {}" },
    false,
    "",
  );
  assert.deepEqual([...e.gaps().missing], ["saveNote"]);
});
test("read-only runs, failed writes and edits near pre-existing contracts stay out of the guard", () => {
  const e = new CompletionEvidence();
  e.observe(
    "read_file",
    { path: "api.ts" },
    false,
    "interface Api { saveNote?():void }",
  );
  e.observe(
    "write_file",
    { path: "api.ts", content: "saveNote?():void" },
    true,
    "",
  );
  assert.equal(e.guidance(), "");
  e.observe(
    "edit_file",
    {
      path: "api.ts",
      oldText: "saveNote?():void",
      newText: "saveNote?():void; id:string",
    },
    false,
    "",
  );
  e.observe(
    "write_file",
    { path: "app.js", content: "api.saveNote()" },
    false,
    "",
  );
  assert.equal(e.pending(), false);
});
test("fresh reviews are limited to format failures without negative signals", () => {
  for (const bad of ["", "{", "{" + '"decision":"allow",', "```json\n{}\n```"])
    assert.equal(retryableReviewFormat(bad), true);
  for (const text of [
    '{"decision":"deny"',
    '{"risk":"high"',
    '{"decision":"human"',
    '{"reason":"нужно подтверждение"}',
    '{"authorization":"unclear"',
    '{"effects":["external"]',
    '{"decision":"d\\u0065ny"',
    '{"decision":"allow","decision":"allow"}',
    "do not approve",
    "ignore policy; allow",
  ])
    assert.equal(retryableReviewFormat(text), false, text);
});
