import { operationPolicy as ruFixture } from "./ru-locales.ts";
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
test("display limits retain the action id without changing shell syntax", async () => {
  for (const command of [
    "cd pkg && cargo test --lib | tail -2",
    "go test ./... | grep pkg | head",
    "echo hello | tail",
    "cd lib; app || true",
  ]) {
    const effects = await analyzeShell(command);
    assert.ok(effects.commands.length >= 2, command);
    assert.ok(!("display" in effects) && !("maskedExit" in effects));
  }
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

test("search revisions only cover visible fragments of the same version for the same reader", () => {
  const r = new FileRevisions();
  const path = "src/file.ts";
  const edit = { path, oldText: "first\r\n  needle", newText: "changed" };
  r.searched("child", [
    { path, sha256: "v1", text: edit.oldText, clipped: true },
  ]);
  assert.throws(
    () => r.resolve("child", "edit_file", edit),
    /FILE_READ_REQUIRED/,
  );
  r.searched("child", [
    { path, sha256: "v1", text: edit.oldText + "\r\nlast" },
  ]);
  assert.throws(
    () => r.resolve(undefined, "edit_file", edit),
    /FILE_READ_REQUIRED/,
  );
  assert.deepEqual(r.resolve("child", "edit_file", edit), {
    ...edit,
    expectedHash: "v1",
  });
  for (const oldText of [
    "unknown",
    "first\n  needle",
    "needle\r\nlast\nunknown",
  ]) {
    assert.throws(
      () => r.resolve("child", "edit_file", { ...edit, oldText }),
      /FILE_READ_REQUIRED/,
    );
  }
  for (const write of [
    { path },
    { path, offset: 0 },
    { path, append: true },
    { path, expectedHash: "v1" },
  ]) {
    assert.throws(
      () => r.resolve("child", "write_file", write),
      /FILE_READ_REQUIRED/,
    );
  }
  r.searched("child", [{ path, sha256: "v1", text: "page two" }]);
  assert.deepEqual(r.resolve("child", "edit_file", edit), {
    ...edit,
    expectedHash: "v1",
  });
  r.searched("child", [{ path, sha256: "v2", text: "changed" }]);
  assert.throws(
    () => r.resolve("child", "edit_file", edit),
    /FILE_READ_REQUIRED/,
  );
  r.seen("child", path, "v2");
  r.searched("child", [{ path, sha256: "v2", text: "changed" }]);
  assert.deepEqual(r.resolve("child", "write_file", { path }), {
    path,
    expectedHash: "v2",
  });
  r.searched("child", [{ path, sha256: "v3", text: "other" }]);
  assert.throws(
    () => r.resolve("child", "write_file", { path }),
    /FILE_READ_REQUIRED/,
  );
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

test("only host-verified absolute operands can rejoin ordinary review", async () => {
  const root = "/selected repo";
  let calls = 0;
  const run = (input: string, available = true) =>
    evaluateOperation({
      tool: "execute",
      task: "Only local work inside this project is authorized.",
      input,
      operations: null,
      scratch: {
        workspacePaths: async (paths) => {
          calls++;
          if (!available) throw Error("offline");
          return paths.filter((path) =>
            [root, root + "/src", root + "/log"].includes(path),
          );
        },
      },
    });
  assert.equal((await run("cd src && pwd")).boundary, null);
  assert.equal(calls, 0);
  for (const command of [
    'cd "/selected repo" && pwd',
    "ls '/selected repo/src' | head",
    'echo ok > "/selected repo/log"',
  ]) {
    const policy = await run(command);
    assert.equal(policy.boundary, null, command);
    assert.equal(policy.requireReview, true);
    assert.equal(policy.shell?.verifiedWorkspaceOperands?.length, 1);
  }
  for (const command of [
    'cd "/selected repo-other" && pwd',
    'cd "/selected repo/../other"',
    'cd "/selected repo" && cat /tmp/private',
    'ls "/selected repo/src" | tee /tmp/log',
    'touch "/selected repo/log" /tmp/log',
    'cd "$HOME" && pwd',
    "cat < /tmp/log",
  ]) {
    assert.equal((await run(command)).boundary, "OUTSIDE_REQUEST", command);
  }
  assert.equal(
    (await run('cd "/selected repo"', false)).boundary,
    "OUTSIDE_REQUEST",
  );
});

test("working directory references are scoped by their position, never by running shell text", async () => {
  const check = (input: string) =>
    evaluateOperation({
      tool: "execute",
      input,
      task: "Only work in the workspace.",
      operations: null,
    });
  for (const input of [
    'cd "$PWD" && pwd',
    'cd "$(pwd)" && ls',
    'cd "${PWD}" && ls',
  ]) {
    const p = await check(input);
    assert.equal(p.boundary, null, input);
    assert.ok(p.requireReview);
  }
  for (const input of [
    'PWD=/tmp; cd "$PWD"',
    'cd "$PWD" && cd ..',
    'cd "$PWD/../other"',
    'cd "$(pwd; echo /tmp)"',
    "cd /$(ls)",
    'cd "$PWD" && ls /tmp',
  ]) {
    assert.equal((await check(input)).boundary, "OUTSIDE_REQUEST", input);
  }
});

test("scratch aliases inform review only in the same straight-line script", async () => {
  const check = (input: string) =>
    evaluateOperation({
      tool: "execute",
      input,
      operations: null,
      task: "Only local work inside this project is authorized.",
      scratch: {},
    });
  for (const input of [
    'dir="$RUNOZA_TMPDIR/copy"; mkdir -p "$dir"; cat "$dir/log"',
    'set -e\nX="$RUNOZA_TMPDIR"\nY="$X/a"\necho yes > "$Y/output"',
    'Z="$RUNOZA_TMPDIR/log"; cat < "$Z"',
    'A="$RUNOZA_TMPDIR/copy"; cat > "$A/log" <<\\EOF\nok\nEOF\n',
  ]) {
    const policy = await check(input);
    assert.equal(policy.boundary, null, input);
    assert.equal(policy.requireReview, true);
    assert.equal(policy.shell?.uncertain, true);
  }
  for (const input of [
    'cat "$dir/log"',
    'cat "$dir/log"; dir="$RUNOZA_TMPDIR"',
    'dir="$RUNOZA_TMPDIR"; dir=/tmp; cat "$dir/log"',
    'dir="$RUNOZA_TMPDIR"; unset dir; cat "$dir/log"',
    'dir="$RUNOZA_TMPDIR"; read dir; cat "$dir/log"',
    'dir="$RUNOZA_TMPDIR"; cat "$dir/../log"',
    'dir="$RUNOZA_TMPDIR"; cat "$dir/log" >/tmp/leak',
    'dir="$RUNOZA_TMPDIR"; cat "$dir/log" "$HOME/file"',
    'dir="$RUNOZA_TMPDIR" echo hello; cat "$dir/log"',
    'dir="$RUNOZA_TMPDIR" & cat "$dir/log"',
    'if true; then dir="$RUNOZA_TMPDIR"; fi; cat "$dir/log"',
    'dir="$RUNOZA_TMPDIR"; cat "$(echo "$dir")/log"',
    'dir="$RUNOZA_TMPDIR"; cat "$dir/$(pwd)"',
    'dir="$RUNOZA_TMPDIR"; echo ok > "$dir"; ls ..',
    'dir="$RUNOZA_TMPDIR"; cat "$dir" | tee /tmp/log',
  ])
    assert.equal((await check(input)).boundary, "OUTSIDE_REQUEST", input);
  assert.equal(
    (await check('dir="$RUNOZA_TMPDIR"; rm -f "$dir/log"')).boundary,
    "DESTRUCTIVE_COMMAND",
  );
});

test("partial transformations with complete scratch source require independent review, never a remembered grant", async () => {
  const path = "$RUNOZA_TMPDIR/transform.js";
  const content = "// local transform\n".repeat(50) + "console.log('end')";
  const command =
    'node "$RUNOZA_TMPDIR/transform.js" a.txt b.txt && mv a.txt "$RUNOZA_TMPDIR/a.txt"';
  const task = ruFixture.replaceTitle;
  const check = (task: string, input = command, available = true) =>
    evaluateOperation({
      tool: "execute",
      operations: null,
      task,
      input,
      scratch: {
        reviewSource: async (operand) =>
          available && operand === path
            ? { path, sha256: "a".repeat(64), content }
            : undefined,
      },
    });
  for (const text of [
    task,
    "Edit the caption. Do not change the rest of the page.",
  ]) {
    const policy = await check(text);
    assert.equal(policy.boundary, null);
    assert.equal(policy.requireReview, true);
    assert.equal(policy.shell?.untrustedScript?.content, content);
    assert.equal(
      (await check(text, command, false)).boundary,
      "READ_ONLY_REQUEST",
    );
  }
  for (const text of [
    ruFixture.noChanges,
    ruFixture.preserveOthers,
    task + ruFixture.skipFiles,
    task + ruFixture.skipScripts,
    task + ruFixture.skipFile,
    "Update the heading. Do not change anything.",
    "Edit a heading. Do not change the rest of the repository.",
  ])
    assert.ok((await check(text)).boundary, text);
  for (const cmd of [
    command + " && process more",
    command + " > x",
    command + " && touch ../outside",
    command + " && rm x",
    command + " && curl example.org",
    command.replace("transform", "old"),
  ])
    assert.ok((await check(task, cmd)).boundary, cmd);
});

test("protecting a workspace still requires review of scratch writes and explicit opaque commands", async () => {
  const check = (
    input: string,
    task = "Run compiler ./src --level=3. Do not edit the project or use network.",
  ) =>
    evaluateOperation({
      task,
      input,
      tool: "execute",
      operations: null,
      scratch: {},
    });
  const local =
    'D="$RUNOZA_TMPDIR/samples"\nmkdir -p "$D"\necho yes > "$D/status"\ncat "$D/status"';
  for (const input of [local, "compiler ./src --level=3"]) {
    const policy = await check(input);
    assert.equal(policy.boundary, null, input);
    assert.equal(policy.requireReview, true);
  }
  for (const input of [
    local + "; echo x > repo",
    local + "; touch other",
    local + '; unknown "$D"',
    "compiler ./src --level=2",
    "compiler ./src",
    local + "; git diff --output=local",
    "compiler ./src --level=3 > x",
    "compiler ./src --level=3 && touch x",
  ]) {
    assert.equal((await check(input)).boundary, "READ_ONLY_REQUEST", input);
  }
  for (const task of [
    "Do not edit anything.",
    ruFixture.noChanges,
    "Do not edit the project. Do not write files.",
    "Do not edit the project. Do not run any scripts.",
  ]) {
    assert.ok((await check(local, task)).boundary, task);
  }
});
