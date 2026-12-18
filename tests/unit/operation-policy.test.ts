import test from "node:test";
import assert from "node:assert/strict";
import { analyzeShell } from "../../packages/permissions/src/command-effects.ts";
import { evaluateOperation } from "../../packages/permissions/src/operation.ts";
import {
  FileRevisions,
  displayOutput,
} from "../../packages/agent/src/file-revisions.ts";
import { parseReview } from "../../packages/permissions/src/policy.ts";
import { hardBoundary } from "../../packages/permissions/src/risk.ts";

test("evaluate compound shell effects at every stage, including wrappers and redirects", async () => {
  const source =
    "cd lib && env git -C . restore -- file.txt; cat a > result.txt";
  const plan = await analyzeShell(source);
  assert.deepEqual(
    plan.commands.map((c) => c.program),
    ["cd", "git", "cat"],
  );
  assert.deepEqual(plan.redirects, [{ path: "result.txt", access: "write" }]);
  assert.equal(plan.destructive, true);
  for (const command of [
    "cd pkg && git checkout -- src/a.ts",
    "rm -f tmp && echo ok",
    "command git reset --hard",
    "echo $(rm -f file)",
    "find . -delete",
    "git clean -df",
    "git stash",
    "git -C src stash push -m save && make test && git stash pop",
    "git diff; git -c color.ui=false stash -u",
    "git --no-pager stash drop",
    "git --git-dir dir -C src reset --hard",
    "git restore --source HEAD file",
    "git stash list; docker volume rm old",
    "git diff && sh -c 'rm data'",
  ]) {
    const gate = await evaluateOperation({
      tool: "execute",
      input: command,
      operations: null,
      task: "Fix this project",
    });
    assert.equal(gate.boundary, "DESTRUCTIVE_COMMAND", command);
  }
  for (const command of [
    "git stash list; git diff --stat",
    "git stash list; git diff HEAD --stat; git show HEAD:src/a.go | sed -n '1,5p'",
    "find . -name '*.ts' && git stash list | head",
    "git -C src stash show -p",
    "git grep 'reset' -- stash",
    "git show HEAD -- rm",
    "echo 'git stash'",
  ]) {
    const plan = await evaluateOperation({
      tool: "execute",
      task: "Fix this project",
      input: command,
      operations: null,
    });
    assert.equal(plan.boundary, null, command);
  }
  const inert = 'echo "rm -f a"';
  assert.equal(hardBoundary("execute", inert, await analyzeShell(inert)), null);
  assert.ok((await analyzeShell("unclosed 'quote")).uncertain);
  assert.ok((await analyzeShell("cat $TARGET")).uncertain);
});
test("structured read scope is ineligible for mutations, restricted reads and shell", async () => {
  const gate = (tool: string, task: string) =>
    evaluateOperation({
      tool,
      task,
      input: tool === "read_file" ? "src/index.ts" : "pwd",
      operations: ["read"],
    });
  assert.equal(
    (await gate("read_file", "Inspect this project")).projectInspection,
    true,
  );
  for (const task of [
    "Inspect this project except vendor",
    "Only read this file inside this project",
    "Check this file",
  ])
    assert.equal((await gate("read_file", task)).projectInspection, false);
  assert.equal(
    (await gate("execute", "Inspect the project")).projectInspection,
    false,
  );
  const v = {
    decision: "allow",
    risk: "low",
    authorization: "explicit",
    reason_code: "authorized_low_risk",
    effects: {
      read: true,
      write: false,
      network: false,
      execute: false,
      external: false,
    },
  };
  assert.equal(parseReview(JSON.stringify(v), 1, true)?.scopeChoice, "omitted");
  assert.equal(
    parseReview(JSON.stringify({ ...v, scope: "action" }), 1, true)
      ?.scopeChoice,
    "action",
  );
  assert.equal(
    parseReview(
      JSON.stringify({
        ...v,
        scope: "workspace_inspection",
        effects: { ...v.effects, write: true },
      }),
      1,
      true,
    )?.summary.scope,
    undefined,
  );
});
test("a terminal line filter becomes a view of the actual check, never a successful shell filter", async () => {
  const cmd = "cd lib && cargo test --lib 2>&1";
  assert.deepEqual((await analyzeShell(cmd + " | tail -20")).display, {
    command: cmd,
    tail: 20,
  });
  assert.deepEqual((await analyzeShell("go test . | head -n 10")).display, {
    command: "go test .",
    head: 10,
  });
  for (const command of [
    "echo 'go test . | head'",
    "go test . | tail file",
    "go test . | tail -3 && echo x",
    "cat x | head -1",
    "go test | sed -n 1p",
  ])
    assert.equal((await analyzeShell(command)).display, undefined);
  assert.ok(
    (await analyzeShell("cd doc && go test . 2>&1; ls; cat log")).maskedExit,
  );
  assert.equal(
    (await analyzeShell("cargo test; rc=$?; echo done; exit $rc")).maskedExit,
    false,
  );
  const log = "one\ntwo\nthree\nfour\n";
  const pipe = (await analyzeShell("go test . | tail -2")).display;
  assert.equal(
    displayOutput(log, { tail: 2 }, "abc", pipe),
    displayOutput(log, { tail: 2 }, "abc"),
  );
  assert.equal(
    displayOutput(log, { tail: 1 }, "abc", pipe),
    displayOutput(log, { tail: 1 }, "abc"),
  );
  assert.equal(
    displayOutput(log, { head: 1 }, "abc", pipe),
    "three\n[Omitted 3 lines. Full output: history_read actionId=abc]",
  );
  assert.equal(
    displayOutput("one\ntwo\nthree\nfour\n", { head: 1, tail: 1 }, "abc"),
    "one\n[Omitted 2 lines. Full output: history_read actionId=abc]\nfour",
  );
});
test("optimistic revisions are private to the reader", () => {
  const r = new FileRevisions(),
    a = { path: "a.txt" };
  assert.throws(
    () => r.resolve(undefined, "edit_file", a),
    /FILE_READ_REQUIRED/,
  );
  assert.deepEqual(r.resolve(undefined, "write_file", a), {
    ...a,
    expectedHash: null,
  });
  r.seen("child", "a.txt", "rev1");
  r.seen(undefined, "a.txt", "rev2");
  assert.deepEqual(r.resolve("child", "edit_file", a), {
    ...a,
    expectedHash: "rev1",
  });
  assert.deepEqual(r.resolve(undefined, "edit_file", a), {
    ...a,
    expectedHash: "rev2",
  });
  assert.deepEqual(
    r.resolve("child", "edit_file", { ...a, expectedHash: "stale" }),
    { ...a, expectedHash: "stale" },
  );
});

import { WorkEvidence } from "../../packages/agent/src/verification.ts";
test("review guidance follows observed versions without injecting tool output", () => {
  const w = new WorkEvidence(),
    path = "secret.ts",
    sha256 = "a".repeat(64);
  w.observe("edit_file", { path }, JSON.stringify({ sha256 }), false, false);
  w.observe(
    "execute",
    { command: "test-script", checkLabel: "checks" },
    "secret output",
    false,
    false,
  );
  w.observe(
    "execute",
    { command: "git diff" },
    "diff --git a b\n@@ -1 +1 @@",
    false,
    true,
  );
  assert.match(w.guidance(), /summarize now/);
  assert.doesNotMatch(w.guidance(), /secret/);
  const body = JSON.stringify({ sha256: "b".repeat(64) });
  for (let i = 0; i < 3; i++)
    w.observe("read_file", { path }, body, false, false);
  assert.match(w.guidance(), /repeated/);
  w.observe("edit_file", { path }, body, false, false);
  assert.match(w.guidance(), /latest change: 0/);
});

test("scoped requests are reviewed by literal tool and named inputs, independent of ecosystem", async () => {
  const task = "Run ruff --check lib/a.py. Do not edit other files.";
  for (const [input, accepted] of [
    ["ruff --check lib/a.py", true],
    ["ruff --check lib/b.py", false],
    ["ruff --check lib/a.py && echo unexpected", false],
    ["something --check lib/a.py", false],
    ["ruff --fix lib/a.py", false],
  ] as const) {
    const plan = await evaluateOperation({
      tool: "execute",
      task,
      input,
      operations: null,
    });
    assert.equal(plan.boundary, accepted ? null : "READ_ONLY_REQUEST", input);
    if (accepted) assert.equal(plan.requireReview, true);
  }
});
