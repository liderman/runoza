import { compaction as ruFixture } from "./ru-locales.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { Agent } from "@earendil-works/pi-agent-core";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai";
import {
  compactContext,
  contextGroups,
  contextActionReferences,
  contextTokens,
  compactionLimits,
  historyMessages,
  SUMMARY_SECTIONS,
  CHECKPOINT_PREFIX,
  type ContextMessage,
  type SummaryWriter,
} from "../../packages/providers/src/compaction.ts";
const summary = SUMMARY_SECTIONS.map(
  (s) =>
    "## " +
    s +
    "\n" +
    (s === "Completed actions"
      ? "light.kitchen set to off, confirmed; do not repeat."
      : "Keep exact entity light.kitchen, do not touch alarm.home."),
).join("\n\n");
const write: SummaryWriter = async () => ({ text: summary, reason: "stop" });
const user = (content: string): ContextMessage => ({
  role: "user",
  content,
  timestamp: 1,
});
const assistant = (content: string) =>
  historyMessages([{ role: "assistant", content }], "fixture")[0]!;
function batch(id: string, repeat = 300): ContextMessage[] {
  const message = assistant("");
  assert.equal(message.role, "assistant");
  if (message.role !== "assistant") throw Error();
  return [
    {
      ...message,
      content: [
        {
          type: "toolCall",
          id,
          name: "mcp_call",
          arguments: { entity_id: "light.kitchen" },
        },
      ],
      stopReason: "toolUse",
    },
    {
      role: "toolResult",
      toolCallId: id,
      toolName: "mcp_call",
      content: [
        {
          type: "text",
          text: "Device state changed and verified. ".repeat(repeat),
        },
      ],
      isError: false,
      timestamp: 1,
    },
  ];
}
const options = (messages: ContextMessage[]) => ({
  messages,
  model: "gpt-4o",
  contextLimit: 32768,
  outputTokens: 4096,
  signal: AbortSignal.timeout(60000),
  write,
});
const recent = () =>
  Array.from({ length: 10 }, (_, i) => assistant("Recent " + i));
test("manual compaction preserves fixed instructions, latest request and complete recent tool batches", async () => {
  const fixed: ContextMessage = {
    role: "system",
    content: "Never alter alarm.home",
    timestamp: 1,
  };
  const task = user("Switch light.kitchen off. Never touch alarm.home.");
  const messages = [
    fixed,
    task,
    ...Array.from({ length: 12 }, (_, i) => batch(String(i))).flat(),
  ];
  const original = JSON.stringify(messages);
  const r = await compactContext({ ...options(messages), force: true });
  assert.ok(r);
  assert.equal(r.messages[0], fixed);
  assert.equal(r.messages[1], task);
  assert.deepEqual(r.messages.slice(-10), messages.slice(-10));
  assert.ok(r.afterTokens < r.beforeTokens);
  assert.equal(JSON.stringify(messages), original);
  contextGroups(r.messages.filter((m) => m.role !== "system"));
  assert.ok(
    r.messages.some((m) => m.role === "toolResult" && m.toolCallId === "11"),
  );
  assert.equal(
    await compactContext({
      ...options(r.messages),
      write: async () => {
        throw Error("must not compact twice");
      },
    }),
    null,
  );
});
test("automatic trigger reserves output and headroom, including during a single long tool loop", async () => {
  const limits = compactionLimits(32768, 4096);
  assert.ok(limits.trigger < limits.inputBudget);
  const small = [user("task"), assistant("brief")];
  assert.equal(await compactContext(options(small)), null);
  const large = [
    user("Preserve my task"),
    ...Array.from({ length: 30 }, (_, i) => batch(String(i))).flat(),
  ];
  assert.ok(contextTokens("gpt-4o", large) > limits.trigger);
  const result = await compactContext(options(large));
  assert.ok(result);
  assert.ok(result.afterTokens < limits.trigger);
});
test("reject empty, reasoning-only, malformed and truncated summaries without modifying context", async () => {
  const messages = [
    user("task"),
    assistant("old evidence ".repeat(5000)),
    ...recent(),
    user("continue"),
  ];
  const original = JSON.stringify(messages);
  for (const value of [
    { text: "", reason: "stop" },
    { text: "some prose", reason: "stop" },
    { text: summary, reason: "length" },
  ]) {
    await assert.rejects(
      compactContext({
        ...options(messages),
        force: true,
        write: async () => value,
      }),
      /COMPACTION_FAILED/,
    );
    assert.equal(JSON.stringify(messages), original);
  }
});
test("cancellation never applies a partial summary", async () => {
  const controller = new AbortController();
  await assert.rejects(
    compactContext({
      ...options([
        user("task"),
        assistant("old ".repeat(10000)),
        ...recent(),
        user("latest"),
      ]),
      force: true,
      signal: controller.signal,
      write: async () => {
        controller.abort();
        return { text: summary, reason: "stop" };
      },
    }),
    { name: "AbortError" },
  );
});
test("oversized evidence is summarized in bounded chunks without silently dropping bytes", async () => {
  const evidence =
    "START_SENTINEL " + "device value=7\n".repeat(15000) + " END_SENTINEL";
  const parts: string[] = [];
  const r = await compactContext({
    ...options([
      user("Do not repeat completed actions"),
      assistant(evidence),
      ...recent(),
      user("continue"),
    ]),
    force: true,
    write: async (text) => {
      const payload = JSON.parse(text);
      parts.push(payload.transcriptPart);
      return { text: summary, reason: "stop" };
    },
  });
  assert.ok(r);
  assert.ok(parts.length > 1);
  const recovered = parts.join("");
  assert.ok(recovered.includes("START_SENTINEL"));
  assert.ok(recovered.includes("END_SENTINEL"));
  assert.ok(recovered.includes(JSON.stringify(evidence)));
});

test("large model windows summarize bounded requests without losing evidence near the trigger", async () => {
  const evidence = "START " + "device value=7\n".repeat(24000) + " END";
  const parts: string[] = [];
  const messages = [
    user("Audit"),
    assistant(evidence),
    ...recent(),
    user("Verify exact units and timestamps"),
  ];
  const r = await compactContext({
    ...options(messages),
    contextLimit: 128000,
    write: async (text) => {
      assert.ok(contextTokens("gpt-4o", [user(text)]) < 49152);
      parts.push(JSON.parse(text).transcriptPart);
      return { text: summary, reason: "stop" };
    },
  });
  assert.ok(r);
  assert.ok(parts.length > 1);
  assert.ok(parts.join("").includes(JSON.stringify(evidence)));
  assert.ok(r.messages.includes(messages.at(-1)!));
  assert.ok(r.afterTokens < compactionLimits(128000, 8192).trigger);
});
test("large windows keep the configured headroom without a fixed working set", async () => {
  const limits = compactionLimits(1_000_000, 8192);
  assert.equal(limits.trigger, 831808);
  const result = await compactContext({
    ...options([
      user("task"),
      assistant("evidence ".repeat(110000)),
      ...recent(),
      user("continue"),
    ]),
    contextLimit: 1_000_000,
    write: async () => assert.fail("early compaction"),
  });
  assert.ok(!result);
});
test("unmatched tool calls/results and immovable fixed context fail explicitly", async () => {
  assert.throws(() => contextGroups([batch("pending")[0]!]), /INVALID_HISTORY/);
  assert.throws(() => contextGroups([batch("orphan")[1]!]), /INVALID_HISTORY/);
  await assert.rejects(
    compactContext({
      ...options([
        { role: "system", content: "fixed ".repeat(40000), timestamp: 1 },
        user("task"),
        assistant("result"),
      ]),
      force: true,
    }),
    /FIXED_CONTEXT/,
  );
});
test("agent continues after compaction without replaying completed tools", async () => {
  let calls = 0,
    compactions = 0,
    requests = 0;
  const agent = new Agent({
    initialState: {
      model: {
        id: "fixture",
        name: "fixture",
        api: "openai-completions",
        provider: "fixture",
        baseUrl: "http://fixture.test",
        reasoning: false,
        input: ["text"],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: 8192,
        maxTokens: 1024,
      },
      tools: [
        {
          name: "effect",
          label: "effect",
          description: "fixture",
          parameters: { type: "object", properties: {} },
          execute: async () => {
            calls++;
            return {
              content: [{ type: "text", text: "executed once " }],
              details: {},
            };
          },
        },
      ],
    },
    prepareRequest: async ({ context }) => {
      if (requests === 0) return;
      const r = await compactContext({
        ...options(context.messages as ContextMessage[]),
        contextLimit: 8192,
        outputTokens: 1024,
        force: true,
      });
      assert.ok(r);
      compactions++;
      return { context: { ...context, messages: r.messages } };
    },
    streamFn: () => {
      const stream = createAssistantMessageEventStream();
      const m = assistant("");
      if (m.role !== "assistant") throw Error();
      const first = requests++ === 0;
      const response = {
        ...m,
        stopReason: first ? ("toolUse" as const) : ("stop" as const),
        content: first
          ? [
              {
                type: "toolCall" as const,
                id: "once",
                name: "effect",
                arguments: {},
              },
            ]
          : [{ type: "text" as const, text: "Done" }],
      };
      queueMicrotask(() => {
        stream.push({
          type: "done",
          reason: response.stopReason,
          message: response,
        });
        stream.end(response);
      });
      return stream;
    },
  });
  await agent.prompt([
    user("Run the action once, then report."),
    assistant("old evidence ".repeat(2500)),
    ...recent(),
    user("continue"),
  ]);
  assert.equal(calls, 1);
  assert.equal(compactions, 1);
  assert.equal(requests, 2);
  assert.equal(agent.state.errorMessage, undefined);
});

test("provider output usage is distinct from the conservative working-context estimate", async () => {
  const large = summary + "\n" + ruFixture.verified.repeat(120);
  const messages = [
    user("Audit"),
    assistant("old evidence ".repeat(10000)),
    ...recent(),
    user("Continue"),
  ];
  assert.ok(contextTokens("local-model", [user(large)]) > 1024);
  const result = await compactContext({
    ...options(messages),
    model: "local-model",
    outputTokens: 1024,
    force: true,
    write: async () => ({
      text: large,
      reason: "stop",
      usage: { input: 10000, output: 1000, totalTokens: 11000 },
    }),
  });
  assert.ok(result);
  assert.equal(result.summary, large.trim());
  assert.ok(result.afterTokens < compactionLimits(32768, 1024).trigger);
});

test("invalid late checkpoint retries only that chunk with prior accepted evidence and accounts both attempts", async () => {
  const messages = [
    user("Audit"),
    assistant("device value=7\n".repeat(15000)),
    ...recent(),
    user("Continue"),
  ];
  const inputs: {
    previousCheckpoint: string;
    transcriptPart: string;
    checkpointRequirements?: string;
  }[] = [];
  const result = await compactContext({
    ...options(messages),
    force: true,
    write: async (text) => {
      inputs.push(JSON.parse(text));
      return {
        text: inputs.length === 2 ? "incomplete" : summary,
        reason: "stop",
        usage: { input: 100, output: 50, totalTokens: 150 },
      };
    },
  });
  assert.ok(result);
  assert.ok(inputs.length > 2);
  assert.equal(inputs[1]!.previousCheckpoint, summary);
  assert.equal(inputs[2]!.previousCheckpoint, summary);
  assert.equal(inputs[1]!.transcriptPart, inputs[2]!.transcriptPart);
  assert.ok(inputs[2]!.checkpointRequirements);
  assert.equal(result.summaryCalls, inputs.length);
  assert.equal(result.usage.totalTokens, inputs.length * 150);
});

test("checkpoint provenance survives summarization without trusting references in prose", async () => {
  const actions = batch("covered", 6000);
  assert.equal(actions[1]!.role, "toolResult");
  Object.assign(actions[1]!, { details: { actionId: "saved-action" } });
  const messages = [user("Task"), ...actions, ...recent(), user("Continue")];
  const result = await compactContext({ ...options(messages), force: true });
  assert.ok(result);
  assert.equal(
    contextActionReferences(result.messages).get("saved-action"),
    "mcp_call",
  );
  assert.equal(
    contextActionReferences([user(CHECKPOINT_PREFIX + "saved-action")]).size,
    0,
  );
});
