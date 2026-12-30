import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  ActionCycles,
  imageAdvisory,
  shellAdvisory,
} from "../../packages/agent/src/loop-guard.ts";
import type { Message } from "@earendil-works/pi-ai";
import {
  checkedShellCommand,
  commandTimeout,
} from "../../packages/execution/src/index.ts";

test("shell progress compares complete observations, without treating polls, batches or user input as repeated experiments", () => {
  const sample = (
    id: string,
    label = id,
    evidence = "missing project dependency",
  ) =>
    [
      {
        role: "assistant",
        content: [
          {
            type: "toolCall",
            name: "execute",
            id,
            arguments: {
              command:
                "node -e 'console.log(\"" + label + ":\", inspectProject())'",
            },
          },
        ],
      },
      {
        role: "toolResult",
        toolCallId: id,
        toolName: "execute",
        content: [
          { type: "text", text: label + ": " + evidence + "\nExit code: 0" },
        ],
        isError: false,
      },
    ] as unknown as Message[];
  const earlier = [...sample("A"), ...sample("B")];
  const third = [...earlier, ...sample("C")];
  const original = structuredClone(third);
  assert.equal(shellAdvisory(earlier), undefined);
  assert.match(shellAdvisory(third)!, /nearly the same evidence/);
  assert.deepEqual(third, original);
  assert.equal(shellAdvisory([...third, ...sample("D")]), undefined);
  assert.match(
    shellAdvisory([...third, ...sample("D"), ...sample("E"), ...sample("F")])!,
    /Change approach/,
  );
  assert.equal(
    shellAdvisory([...earlier, ...sample("C", "C", "project is ready")]),
    undefined,
  );
  assert.equal(
    shellAdvisory([
      ...sample("A", "poll"),
      ...sample("B", "poll"),
      ...sample("C", "poll"),
    ]),
    undefined,
  );
  assert.equal(
    shellAdvisory([
      ...earlier,
      { role: "user", timestamp: 1, content: "Try once more" },
      ...sample("C"),
    ]),
    undefined,
  );
  const exploration = Array.from({ length: 6 }, (_, i) =>
    sample(String(i), String(i), "finding" + i),
  ).flat();
  const late = [...exploration, ...sample("A"), ...sample("B")];
  assert.equal(shellAdvisory(late.slice(0, -2)), undefined);
  assert.match(shellAdvisory(late)!, /nearly the same evidence/);
  assert.equal(shellAdvisory([...late, ...sample("C", "B")]), undefined);
  const extended = [
    ...late,
    ...Array.from("CDEFGHIJKLM", (id) => sample(id)).flat(),
  ];
  assert.equal(shellAdvisory(extended), undefined);
  const failure = sample("C");
  if (failure[1]?.role === "toolResult") failure[1].isError = true;
  assert.equal(shellAdvisory([...earlier, ...failure]), undefined);
  const batch = sample("C");
  if (batch[0]?.role === "assistant")
    batch[0].content.push({
      type: "toolCall",
      id: "other",
      name: "read_file",
      arguments: {},
    });
  assert.equal(shellAdvisory([...earlier, ...batch]), undefined);
});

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

test("repeated image questions across rotated crops prompt a review without blocking new evidence", () => {
  const view = (
    id: string,
    imageId = "first",
    question = "read the gauge",
    referenceIds: string[] = [],
  ) =>
    [
      {
        role: "assistant",
        content: [
          {
            type: "toolCall",
            id,
            name: "analyze_image",
            arguments: {
              imageId,
              question,
              referenceIds,
              rotate: id === "a" ? 180 : 0,
              crop: { x: id === "b" ? 10 : 0 },
            },
          },
        ],
      },
      {
        role: "toolResult",
        toolName: "analyze_image",
        toolCallId: id,
        isError: false,
        content: [{ type: "text", text: id }],
      },
    ] as unknown as Message[];
  const pair = [...view("a"), ...view("b")];
  assert.equal(imageAdvisory(pair), undefined);
  assert.match(
    imageAdvisory([...pair, ...view("c")])!,
    /scale and orientation/,
  );
  for (const other of [
    view("c", "second"),
    view("c", "first", "read label"),
    view("c", "first", "read the gauge", ["second"]),
  ]) {
    assert.equal(imageAdvisory([...pair, ...other]), undefined);
  }
  const batch = (id: string) => {
    const [a, r] = view(id);
    const [b, other] = view("alt" + id, "second");
    if (a.role !== "assistant" || b.role !== "assistant") throw Error();
    return [
      { ...a, content: [...a.content, ...b.content] },
      r,
      other,
    ] as Message[];
  };
  assert.match(
    imageAdvisory([...batch("a"), ...batch("b"), ...batch("c")])!,
    /scale and orientation/,
  );
  const changing = ["a", "b", "c", "d", "e"].flatMap((id) =>
    view(id, "first", "question " + id),
  );
  assert.match(imageAdvisory(changing)!, /Stop sweeping/);
  assert.equal(imageAdvisory([...changing, ...view("f", "second")]), undefined);
  assert.equal(
    imageAdvisory([
      ...pair,
      ...view("c"),
      ...view("d", "first", "check another label"),
    ]),
    undefined,
  );
  const pass = (question: string) =>
    ["one", "two", "three"].map((id, i) => view(question + i, id, question));
  const batchOfThree = (question: string) => {
    const rows = pass(question);
    return [
      {
        role: "assistant",
        content: rows.flatMap(([m]) =>
          m.role === "assistant" ? m.content : [],
        ),
      },
      ...rows.map((r) => r[1]),
    ] as Message[];
  };
  assert.match(
    imageAdvisory([...batchOfThree("read"), ...batchOfThree("verify")])!,
    /entire batch/,
  );
  const tool = { function: { name: "analyze_image" } };
  const next = { function: { name: "mcp_call" } };
  const tools = [tool, next];
  const request = { tools };
  const streak = [...pair, ...view("c")];
  assert.match(imageAdvisory(streak, request)!, /paused for this turn/);
  assert.deepEqual(request.tools, [next]);
  assert.equal(tools.length, 2);
  const forced = {
    tools,
    tool_choice: { type: "function", function: { name: "analyze_image" } },
  };
  imageAdvisory(streak, forced);
  assert.deepEqual(forced.tools, tools);
  const only = { tools: [tool] };
  imageAdvisory(streak, only);
  assert.deepEqual(only.tools, [tool]);
  const resumed = { tools };
  imageAdvisory(
    [...streak, { role: "user", timestamp: 1, content: "Try once more" }],
    resumed,
  );
  assert.deepEqual(resumed.tools, tools);
  const repeatedBatch = { tools };
  imageAdvisory(
    [
      ...batchOfThree("read"),
      ...batchOfThree("verify"),
      ...batchOfThree("measure"),
    ],
    repeatedBatch,
  );
  assert.deepEqual(repeatedBatch.tools, [next]);
  const failed = view("c");
  if (failed[1]?.role === "toolResult") failed[1].isError = true;
  assert.equal(imageAdvisory([...pair, ...failed]), undefined);
  assert.equal(
    imageAdvisory([
      ...pair,
      { role: "user", timestamp: 1, content: "Try once more" },
      ...view("c"),
    ]),
    undefined,
  );
});
