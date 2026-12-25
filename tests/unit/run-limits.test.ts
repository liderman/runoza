import test from "node:test";
import assert from "node:assert/strict";
import {
  defaultLimits,
  defaultMainSteps,
  validBrowserInput,
} from "@runoza/contracts";
import {
  turnPolicy,
  finishPayload,
} from "../../packages/agent/src/turn-budget.ts";
import {
  ToolScheduler,
  parallelTool,
} from "../../packages/agent/src/tool-scheduling.ts";

test("main and child budget thresholds, final dispatch and ordered ISO metadata", () => {
  assert.equal(defaultLimits.codeMinutes, 360);
  const duration = defaultLimits.codeMinutes * 60000;
  assert.equal(defaultMainSteps, 2000);
  assert.equal(defaultLimits.subagentSteps, 300);
  assert.equal(turnPolicy(479, 600, null, defaultLimits).text, "");
  assert.match(
    turnPolicy(480, 600, null, defaultLimits).text,
    /Step 480 of 600/,
  );
  assert.equal(turnPolicy(601, 0, null, defaultLimits).text, "");
  for (const child of [false, true]) {
    const warning = duration * (child ? 0.2 : 0.1);
    const end = child ? duration * 0.1 : 0;
    assert.equal(
      turnPolicy(1, 600, warning + 1, defaultLimits, child).text,
      "",
    );
    assert.match(
      turnPolicy(1, 600, warning, defaultLimits, child).text,
      /nearly exhausted/,
    );
    assert.equal(
      turnPolicy(1, 600, end + 1, defaultLimits, child).final,
      false,
    );
    assert.equal(turnPolicy(1, 600, end, defaultLimits, child).final, true);
  }
  const entries = [
    { role: "user", content: "Hi" },
    { role: "assistant", content: "call" },
    { role: "tool", content: '{"number":1}' },
  ];
  const body = { messages: [...entries], tool_choice: "auto" };
  finishPayload(
    body,
    entries.map(({ role }, i) => ({
      role: role === "tool" ? "toolResult" : role,
      timestamp: i,
    })),
    turnPolicy(1, 1, null, defaultLimits),
  );
  assert.equal(body.tool_choice, "none");
  assert.match(body.messages[0]!.content, /1970-01-01T00:00:00.000Z/);
  assert.deepEqual(body.messages.slice(2, 4), entries.slice(1));
  assert.match(body.messages[4]!.content, /assistant .*001Z, tool .*002Z/);
  assert.match(body.messages.at(-1)!.content, /Step limit reached.*forbidden/);
});
test("independent reads overlap, mutations and later reads respect ordering even after rejection", async () => {
  const q = new ToolScheduler(),
    trace: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const a = q.dispatch("read_file", async () => {
    trace.push("a");
    await gate;
    trace.push("b");
  });
  const b = q.dispatch("workspace_list", async () => {
    trace.push("overlap");
    release();
  });
  const c = q.dispatch("write_file", async () => {
    trace.push("write");
    throw Error("failed");
  });
  const d = q.dispatch("files_read", async () => {
    trace.push("after");
  });
  await Promise.all([a, b, assert.rejects(c, /failed/), d]);
  assert.deepEqual(trace, ["a", "overlap", "b", "write", "after"]);
  assert.equal(parallelTool("run_skill"), true);
  for (const tool of [
    "execute",
    "write_file",
    "browser_click",
    "computer_click",
    "send_message",
    "mcp_call",
  ])
    assert.equal(parallelTool(tool), false);
});
test("hover and native option selection require a snapshot and valid control", () => {
  const target = { snapshot: "a".repeat(36), ref: 1 };
  assert.ok(validBrowserInput("browser_hover", target));
  assert.ok(!validBrowserInput("browser_hover", { ...target, ref: 101 }));
  assert.ok(
    validBrowserInput("browser_select_option", { ...target, label: "Blue" }),
  );
  assert.ok(
    !validBrowserInput("browser_select_option", { ...target, label: " " }),
  );
});

test("only literal shell inspections can share a read lock", async () => {
  for (const command of [
    "pwd",
    "ls -la",
    "cat notes.txt",
    "grep -n word notes.txt | head -5",
    "sed -n '2,5p' notes.txt",
  ]) {
    assert.equal(parallelTool("execute", { command }), true, command);
  }
  for (const command of [
    "",
    "git diff",
    "touch a",
    "cat x > y",
    "cat $(pwd)",
    "sed -i s/a/b/ x",
    "cat x && rm x",
    "cat a;pwd",
    "go test",
    "find . -delete",
  ]) {
    assert.equal(parallelTool("execute", { command }), false, command);
  }
  assert.equal(parallelTool("execute", { command: "ls -la" }, true), true);
  assert.equal(
    parallelTool("execute", { command: "cat a 2>/dev/null" }, true),
    false,
  );
  const scheduler = new ToolScheduler();
  const order: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const read = scheduler.dispatch(
    "execute",
    async () => {
      await gate;
      order.push("read");
    },
    { command: "cat a" },
  );
  const other = scheduler.dispatch("workspace_search", async () => {
    order.push("search");
    release();
  });
  const write = scheduler.dispatch(
    "execute",
    async () => {
      order.push("write");
    },
    { command: "touch marker" },
  );
  const last = scheduler.dispatch(
    "execute",
    async () => {
      order.push("last");
    },
    { command: "cat marker" },
  );
  await Promise.all([read, other, write, last]);
  assert.deepEqual(order, ["search", "read", "write", "last"]);
});
