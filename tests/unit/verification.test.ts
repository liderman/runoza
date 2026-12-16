import { encode } from "@toon-format/toon";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { secretBox } from "@runoza/auth";
import type { Database } from "@runoza/db";
import type { GenerationHooks } from "@runoza/providers";
import Fastify from "fastify";
import {
  runCaptchaSkill,
  readCaptchaSkill,
} from "../../packages/agent/src/captcha.ts";

test("captcha skill clears the check without taking over the task", async () => {
  const skill = await readCaptchaSkill();
  assert.match(skill, /Do not perform the user's task/);
  assert.match(skill, /Verification cleared - you can continue\./);
  assert.match(skill, /Verification blocked - /);
  assert.match(skill, /Never report prices, results or any other part/);
  // The helper must not inherit a stray document or solve the task itself.
  assert.doesNotMatch(skill, /Just replace the file/);
  assert.doesNotMatch(skill, /```/);
});

test("verification subagent receives the main agent tool set", async () => {
  const provider = Fastify();
  const imageId = randomUUID();
  const anotherImageId = randomUUID();
  const question = "Which series has the highest value on this chart?";
  const approvedArgs = { imageId, question, zoom: 2 };
  const analysis = "The blue series peaks at 12 requests per second.";
  const analyzed: unknown[] = [];
  const offeredTools: string[][] = [];
  const toolResults: string[] = [];
  const vision: AgentTool = {
    name: "analyze_image",
    label: "Analyze image",
    description: "Analyze an image.",
    parameters: { type: "object", properties: {} },
    execute: async (_callId, args) => {
      analyzed.push(args);
      return { content: [{ type: "text", text: analysis }], details: {} };
    },
  };
  const browserClick = { ...vision, name: "browser_click" };
  const computerSnapshot = { ...vision, name: "computer_snapshot" };
  const webSearch = { ...vision, name: "web_search" };
  const mcpCall = { ...vision, name: "mcp_call" };
  provider.post("/v1/chat/completions", async (request, reply) => {
    const body = request.body as {
      model: string;
      messages: { role: string; content: string }[];
      tools?: { function: { name: string } }[];
    };
    const tools = body.tools?.map(({ function: tool }) => tool.name) ?? [];
    offeredTools.push(tools);
    const received = body.messages.filter(({ role }) => role === "tool");
    toolResults.push(...received.map(({ content }) => content));
    const callTools = tools.includes("analyze_image") && !received.length;
    const delta = callTools
      ? {
          tool_calls: [
            { ...approvedArgs, imageId: anotherImageId },
            approvedArgs,
          ].map((args, index) => ({
            index,
            id: `image_${index}`,
            type: "function",
            function: {
              name: "analyze_image",
              arguments: JSON.stringify(args),
            },
          })),
        }
      : { content: received.at(-1)?.content ?? "No user image available." };
    const frame = (part: object, finish_reason: string | null) =>
      "data: " +
      JSON.stringify({
        id: "verification-fixture",
        object: "chat.completion.chunk",
        created: 1,
        model: body.model,
        choices: [{ index: 0, delta: part, finish_reason }],
      }) +
      "\n\n";
    return reply
      .type("text/event-stream")
      .send(
        frame(delta, null) +
          frame({}, callTools ? "tool_calls" : "stop") +
          "data: [DONE]\n\n",
      );
  });
  const endpoint = await provider.listen({ host: "127.0.0.1", port: 0 });
  try {
    const key = "ab".repeat(32);
    const providerId = randomUUID();
    const row = {
      enabled: true,
      id: providerId,
      model: "verification-fixture",
      kind: "compatible",
      base_url: endpoint + "/v1",
      secret_ciphertext: secretBox(key).seal(
        "fixture",
        "provider:" + providerId,
      ),
    };
    const db = {
      getExecutor: () => ({
        transformQuery: (query: unknown) => query,
        compileQuery: (query: unknown) => query,
        executeQuery: async () => ({ rows: [row] }),
      }),
    } as unknown as Database;
    const generation: GenerationHooks = {
      beforeRequest: async () => {},
      begin: async () => randomUUID(),
      finish: async () => {},
      toolSeen: async () => {},
      canRecover: async () => false,
    };
    const options = {
      db,
      org: randomUUID(),
      override: undefined,
      context: "Analyze the chart attached by the user.",
      tools: [vision, browserClick, computerSnapshot, webSearch, mcpCall],
      key,
      signal: AbortSignal.timeout(10000),
      generation,
      account: () => {},
      loadSkill: async () => "Synthetic verification skill.",
    };
    assert.equal(
      await runCaptchaSkill({ ...options, imageIds: [imageId] }),
      analysis,
    );
    assert.equal(await runCaptchaSkill(options), analysis);
    assert.deepEqual(analyzed, [
      { ...approvedArgs, imageId: anotherImageId },
      approvedArgs,
      { ...approvedArgs, imageId: anotherImageId },
      approvedArgs,
    ]);
    assert.deepEqual(toolResults, [analysis, analysis, analysis, analysis]);
    assert.deepEqual(offeredTools, [
      [
        "analyze_image",
        "browser_click",
        "computer_snapshot",
        "web_search",
        "mcp_call",
      ],
      [
        "analyze_image",
        "browser_click",
        "computer_snapshot",
        "web_search",
        "mcp_call",
      ],
      [
        "analyze_image",
        "browser_click",
        "computer_snapshot",
        "web_search",
        "mcp_call",
      ],
      [
        "analyze_image",
        "browser_click",
        "computer_snapshot",
        "web_search",
        "mcp_call",
      ],
    ]);
  } finally {
    await provider.close();
  }
});

test("verification subagent sees only the active tab, without query or fragment", async () => {
  const provider = Fastify();
  const toolResults: string[] = [];
  const inventory = {
    activeTabId: "tab-active",
    tabs: [
      {
        id: "tab-active",
        title: "Verification",
        url: "https://shop.example/check?token=omit#fragment",
      },
      { id: "tab-other", title: "Unrelated", url: "https://other.example/" },
    ],
  };
  const tabList: AgentTool = {
    name: "browser_tab_list",
    label: "List tabs",
    description: "List tabs.",
    parameters: { type: "object", properties: {} },
    execute: async () => ({
      content: [{ type: "text", text: JSON.stringify(inventory) }],
      details: {},
    }),
  };
  provider.post("/v1/chat/completions", async (request, reply) => {
    const body = request.body as {
      model: string;
      messages: { role: string; content: string }[];
    };
    const received = body.messages.filter(({ role }) => role === "tool");
    toolResults.push(...received.map(({ content }) => content));
    const delta = received.length
      ? { content: "Verification cleared - you can continue." }
      : {
          tool_calls: [
            {
              index: 0,
              id: "tabs_0",
              type: "function",
              function: { name: "browser_tab_list", arguments: "{}" },
            },
          ],
        };
    const frame = (part: object, finish_reason: string | null) =>
      "data: " +
      JSON.stringify({
        id: "verification-fixture",
        object: "chat.completion.chunk",
        created: 1,
        model: body.model,
        choices: [{ index: 0, delta: part, finish_reason }],
      }) +
      "\n\n";
    return reply
      .type("text/event-stream")
      .send(
        frame(delta, null) +
          frame({}, received.length ? "stop" : "tool_calls") +
          "data: [DONE]\n\n",
      );
  });
  const endpoint = await provider.listen({ host: "127.0.0.1", port: 0 });
  try {
    const key = "ab".repeat(32);
    const providerId = randomUUID();
    const row = {
      enabled: true,
      id: providerId,
      model: "verification-fixture",
      kind: "compatible",
      base_url: endpoint + "/v1",
      secret_ciphertext: secretBox(key).seal(
        "fixture",
        "provider:" + providerId,
      ),
    };
    const db = {
      getExecutor: () => ({
        transformQuery: (query: unknown) => query,
        compileQuery: (query: unknown) => query,
        executeQuery: async () => ({ rows: [row] }),
      }),
    } as unknown as Database;
    const generation: GenerationHooks = {
      beforeRequest: async () => {},
      begin: async () => randomUUID(),
      finish: async () => {},
      toolSeen: async () => {},
      canRecover: async () => false,
    };
    assert.equal(
      await runCaptchaSkill({
        db,
        org: randomUUID(),
        override: undefined,
        context: "The product page asked to confirm a human.",
        tools: [tabList],
        key,
        signal: AbortSignal.timeout(10000),
        generation,
        account: () => {},
        loadSkill: async () => "Synthetic verification skill.",
      }),
      "Verification cleared - you can continue.",
    );
    assert.deepEqual(toolResults, [
      encode({
        tab: { title: "Verification", url: "https://shop.example/check" },
      }),
    ]);
  } finally {
    await provider.close();
  }
});
