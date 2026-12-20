import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { ActionCycles } from "../../packages/agent/src/loop-guard.ts";
import {
  checkedShellCommand,
  commandTimeout,
} from "../../packages/execution/src/index.ts";

test("successful cycles advise once per sequence and retain earlier result IDs", () => {
  for (const sequence of ["a", "ab", "abc", "abcd"]) {
    const history = new ActionCycles();
    const seen = Array.from(sequence.repeat(8), (key, i) =>
      history.observe(key, String(i)),
    ).filter(Boolean);
    const n = sequence.length;
    assert.deepEqual(seen, [
      { period: n, previous: [String(n - 1), String(2 * n - 1)] },
    ]);
    history.clear();
    assert.equal(history.observe("a", "id"), undefined);
    assert.equal(history.observe("a", "id"), undefined);
    assert.equal(history.observe("b", "new"), undefined);
  }
});
test("shell options have finite millisecond bounds", () => {
  assert.equal(commandTimeout(), 60000);
  assert.equal(commandTimeout({ timeout: 120000 }), 120000);
  for (const timeout of [0, -5, 1.3, 600001, NaN])
    assert.throws(() => commandTimeout({ timeout }), /INVALID_COMMAND_TIMEOUT/);
});
test(
  "the execution host parses a complete command before any side effects",
  { skip: process.platform === "win32" },
  () => {
    const run = (command: string) =>
      spawnSync("/bin/sh", ["-c", checkedShellCommand(command)], {
        encoding: "utf8",
      });
    for (const tail of [
      "</parameter>\n<parameter=timeout>\n90",
      "if",
      "echo '",
    ]) {
      const res = run("printf partial\n" + tail);
      assert.notEqual(res.status, 0);
      assert.equal(res.stdout, "");
      assert.match(res.stderr, /SHELL_SYNTAX/);
    }
    const ok = run(
      "cat <<'EOF'\n</parameter>\n<parameter=timeout>\n$var\nEOF\nprintf '%s' \"'ok'\"; exit 7",
    );
    assert.equal(ok.status, 7);
    assert.equal(ok.stdout, "</parameter>\n<parameter=timeout>\n$var\n'ok'");
  },
);

test("plan changes, explicit waits, and failed actions break a successful cycle", () => {
  const h = new ActionCycles();
  const act = (id: string) =>
    h.feedback(
      "execute",
      { command: "measure", checkLabel: id },
      id,
      false,
      false,
    );
  for (const [tool, failed] of [
    ["plan_update", false],
    ["browser_wait", false],
    ["wait_for_agent", false],
    ["execute", true],
  ] as const) {
    h.clear();
    act("one");
    act("two");
    h.feedback(tool, {}, "change", failed, false);
    assert.equal(act("three"), undefined);
  }
  h.clear();
  act("1");
  h.feedback("plan_update", {}, "2", false, true);
  act("3");
  assert.match(act("4")!, /1, 3/);
  assert.equal(act("5"), undefined);
  for (const id of ["a", "b"])
    assert.equal(h.feedback("plan_update", {}, id, false, true), undefined);
  assert.match(
    h.feedback("plan_update", {}, "c", false, true)!,
    /plan has not changed/,
  );
});
