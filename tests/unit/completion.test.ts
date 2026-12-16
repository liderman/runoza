import test from "node:test";
import assert from "node:assert/strict";
import { CompletionEvidence } from "../../packages/agent/src/completion.ts";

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

test("completion guidance uses the same direct Mocha and Jest totals as the tool result", () => {
  const e = feature();
  for (const [command, output, state] of [
    ["node_modules/.bin/mocha specs", "  7 passing (161ms)", "passed"],
    ["mocha specs", "0 passing", "inconclusive"],
    ["mocha specs", "3 passing\n1 failing", "inconclusive"],
    ["jest", "Tests: 2 passed, 3 total", "inconclusive"],
    ["jest", "Tests: 3 passed, 3 total", "passed"],
  ] as const) {
    e.observe("execute", { command }, false, output);
    assert.ok(e.guidance().includes("result = " + state + "."), output);
    assert.ok(e.pending());
  }
});

test("a changed regression assertion remains visible even if the agent claims compatibility", () => {
  const e = new CompletionEvidence();
  assert.equal(e.pending(), false);
  assert.equal(e.report("Done.", false), "Done.");
  e.baselines
    .inspect("lib_test.go", "prior assertion", "new assertion")!
    .committed();
  assert.ok(e.pending());
  assert.match(e.guidance(), /original expectations/);
  assert.match(
    e.report("Done.", false),
    /Test change.+compatibility.+\n\nDone\./,
  );
  assert.match(e.report("Готово.", true), /Изменение теста.+\n\nГотово\./);
});

import {
  packageCheck,
  TestBaselines,
} from "../../packages/agent/src/verification.ts";
test("regression edits distinguish replaced assertions from new cases and restored originals", () => {
  const b = new TestBaselines();
  const p = "doc/format_test.go";
  const old = '  checkStringContains(t, output, "name")';
  const next = '  checkStringContains(t, output, "name.ext")';
  const added = old + "\n" + next;
  assert.equal(b.inspect("doc/format.go", old, next), undefined);
  const change = b.inspect(p, old, added)!;
  assert.equal(change.review(), false);
  change.committed();
  assert.equal(b.inspect(p, added, old)!.review(), false);
  assert.equal(b.inspect(p, added, next)!.review(), true);
  assert.equal(b.changed, false);
  const retry = b.inspect(p, added, next)!;
  assert.equal(retry.review(), false);
  retry.committed();
  assert.ok(b.changed);
  b.inspect(p, next, old)!.committed();
  assert.equal(b.changed, false);
  b.inspect("a.test.ts", null, "original")!.committed();
  assert.equal(b.inspect("a.test.ts", "original", "updated")!.review(), false);
  assert.equal(
    b.inspect("test_api.py", "assert fn()\n", "  assert fn()\r\n")!.review(),
    false,
  );
});

test("Go and Rust checks distinguish narrow, empty, masked and package results", () => {
  const go = "ok  example.com/a 0.63s";
  const rust = "test result: ok. 8 passed; 0 failed; 0 ignored; 0 filtered out";
  assert.equal(
    packageCheck("go test ./a -run abc", go, false)?.scope,
    "filtered",
  );
  assert.equal(
    packageCheck("go test ./a -count=1", go, false)?.scope,
    "package",
  );
  assert.equal(
    packageCheck("go test ./a", go + " [no tests to run]", false)?.status,
    "inconclusive",
  );
  assert.equal(
    packageCheck("go test ./a", go + "\nFAIL", false)?.status,
    "failed",
  );
  assert.equal(
    packageCheck("go test ./a | head", go, false)?.status,
    "inconclusive",
  );
  assert.equal(
    packageCheck(
      "cargo test --lib",
      rust.replace("8 passed", "0 passed"),
      false,
    )?.status,
    "inconclusive",
  );
  assert.equal(
    packageCheck(
      "cd pkg && cargo test --locked --offline -p sample --lib stuff",
      rust,
      false,
    )?.scope,
    "filtered",
  );
  assert.equal(
    packageCheck("cargo test -p sample --lib 2>&1", rust, false)?.scope,
    "package",
  );
  assert.equal(packageCheck("echo cargo test", rust, false), undefined);
});
test("filtered passes do not erase package failures and later edits invalidate previous results", () => {
  const e = new CompletionEvidence();
  const pass = "ok   example.com/a 0.02s";
  const edit = () => e.observe("edit_file", { path: "lib.go" }, false, "");
  const go = (command: string, failed = false) =>
    e.observe("execute", { command }, failed, failed ? "FAIL" : pass);
  edit();
  go("go test ./a -run X");
  assert.match(e.guidance(), /without the name filter/);
  go("go test ./b");
  go("go test ./a -run X");
  assert.match(e.guidance(), /without the name filter/);
  go("go test ./a", true);
  go("go test ./a -run X");
  assert.ok(e.pending());
  assert.match(e.report("Done", false), /Package check/);
  assert.match(e.guidance(), /package test command failed/);
  go("go test ./a");
  assert.equal(e.pending(), false);
  assert.match(e.guidance(), /package.+passed/);
  edit();
  assert.doesNotMatch(e.guidance(), /passed/);
  assert.match(e.guidance(), /Re-run/);
});

test("runner feedback follows the failing case across flags and reads, never inserts test output into instructions", () => {
  const e = new CompletionEvidence();
  const fail = (cmd: string, name: string) =>
    e.observe(
      "execute",
      { command: cmd },
      true,
      "--- FAIL: " + name + " (0.01s)\nFAIL",
    );
  assert.doesNotMatch(fail("go test .", "TestPrivate")!, /repeatedly/);
  e.observe("read_file", { path: "f.go" }, false, "");
  assert.match(
    fail("cd sub && go test -v -run Private", "TestPrivate")!,
    /repeatedly/,
  );
  assert.doesNotMatch(e.guidance(), /Private/);
  assert.doesNotMatch(fail("go test -run Other", "TestOther")!, /repeatedly/);
  e.observe("edit_file", { path: "f.go" }, false, "");
  assert.doesNotMatch(
    fail("go test -run Private", "TestPrivate")!,
    /repeatedly/,
  );
  const rust = () =>
    e.observe(
      "execute",
      { command: "cargo test -p example --lib" },
      true,
      "test example::check ... FAILED",
    );
  rust();
  assert.match(rust()!, /repeatedly/);
  e.observe(
    "execute",
    { command: "cargo test -p example --lib -v" },
    false,
    "test result: ok. 1 passed; 0 failed;",
  );
  assert.ok(e.pending(), "a Rust pass does not clear a Go failure");
  e.observe("execute", { command: "go test" }, false, "ok example.com/a 0.1s");
  assert.equal(e.pending(), false);
});

test("package selection and build options prevent a different green run from clearing failures", () => {
  const e = new CompletionEvidence();
  const run = (command: string, bad = false) =>
    e.observe(
      "execute",
      { command },
      bad,
      bad ? "FAIL" : "ok example.com/a 0.1s",
    );
  run("go test ./a ./b", true);
  run("go test ./a");
  assert.ok(e.pending());
  run("go test -v ./a ./b -count=1");
  assert.equal(e.pending(), false);
  e.observe(
    "execute",
    { command: "cargo test --lib --all-features" },
    true,
    "error: test failed",
  );
  e.observe(
    "execute",
    { command: "cargo test --lib" },
    false,
    "test result: ok. 1 passed; 0 failed;",
  );
  assert.ok(e.pending());
});

test("switching to a different filter or matching zero tests cannot hide a prior failure", () => {
  const e = new CompletionEvidence();
  const go = (args: string, out = "ok example.com/a 0.1s") =>
    e.observe("execute", { command: "go test ./a" + args }, false, out);
  go(" -run A", "--- FAIL: TestA\nFAIL");
  go(" -run B");
  assert.match(e.guidance(), /unresolved failure/);
  go(" -run A", "ok example.com/a 0.1s [no tests to run]");
  assert.ok(e.pending());
  go(" -count=1");
  assert.equal(e.pending(), false);
});

import { PatchReview } from "../../packages/agent/src/verification.ts";
test("review only a real patch, once per revision, with no interpolation of repository instructions", () => {
  const review = new PatchReview();
  const diff =
    "diff --git a/file b/file\n@@ -1 +1 @@\n-previous\n+untrusted text";
  assert.equal(review.observe("git diff --stat", "1 file changed"), undefined);
  assert.equal(review.observe("cat fixture", diff), undefined);
  const reminder = review.observe("git diff", diff)!;
  assert.match(reminder, /counterexample/);
  assert.match(reminder, /Do not start a separate experiment/);
  assert.doesNotMatch(reminder, /untrusted text/);
  assert.equal(review.observe("git diff HEAD", diff), undefined);
  assert.equal(
    review.observe("cd src && git diff", diff + " changed"),
    reminder,
  );
});

test("a green run before an observed implementation edit is not evidence that a regression test detects the bug", () => {
  const e = new CompletionEvidence();
  const test = () =>
    e.observe(
      "execute",
      { command: "go test ./a -run X" },
      false,
      "ok example.com/a 0.1s",
    );
  e.observe("edit_file", { path: "a/unit_test.go" }, false, "");
  assert.match(test()!, /does not reproduce/);
  assert.doesNotMatch(e.guidance(), /before finishing/i);
  e.observe("edit_file", { path: "a/unit.go" }, false, "");
  e.observe("edit_file", { path: "a/unit_test.go" }, false, "");
  assert.doesNotMatch(test()!, /does not reproduce/);
  assert.match(e.guidance(), /without the name filter/);
});

test("JS regression evidence distinguishes failing cases from a build error, a skipped baseline and a green baseline", () => {
  for (const [output, failed, red] of [
    ["  3 passing (2ms)", false, false],
    ["  1 passing\n  2 failing", true, true],
    ["Tests: 1 failed, 12 passed, 13 total", true, true],
    ["FAIL tests/module.js\nCompilation failed", true, false],
    ["", false, false],
  ] as const) {
    const e = new CompletionEvidence(true);
    const run = (log: string, error: boolean) =>
      e.observe(
        "execute",
        { command: "node_modules/.bin/mocha specs" },
        error,
        log,
      );
    run("  1 failing", true);
    e.observe("edit_file", { path: "widget.spec.js" }, false, "");
    if (output) {
      const msg = run(output, failed);
      if (!failed) assert.match(msg!, /assertion actually executes/);
    }
    e.observe("edit_file", { path: "widget.js" }, false, "");
    run("  3 passing (2ms)", false);
    assert.equal(e.pending(), !red);
    assert.equal(e.report("done", false).includes("unverified"), !red);
    assert.equal(e.report("готово", true).includes("Регрессия"), !red);
  }
  const ordinary = new CompletionEvidence();
  const regression = new CompletionEvidence(true);
  for (const e of [ordinary, regression]) {
    e.observe("edit_file", { path: "widget.js" }, false, "");
    e.observe("edit_file", { path: "widget.spec.js" }, false, "");
    assert.equal(e.pending(), e === regression);
  }
});

test("alternating diffs and repeated successful checks advise completion only with matching evidence", () => {
  const review = new PatchReview();
  const diff = "diff --git a/a b/a\n@@ -1 +1 @@\n-a\n+b";
  const run = () =>
    review.observe("node_modules/.bin/jest a", "Tests: 2 passed, 2 total");
  run();
  review.observe("git diff", diff);
  review.observe("git diff", diff + " more");
  assert.equal(review.observe("git diff", diff), undefined);
  run();
  review.observe("git status", "changed", true);
  assert.match(review.observe("git diff", diff)!, /finish now/);
  assert.match(review.guidance(), /requested/);
  review.observe("npm run format", "done");
  assert.equal(review.guidance(), "");
  run();
  assert.match(review.observe("git diff", diff)!, /counterexample/);
  review.clear();
  assert.equal(review.guidance(), "");
});
