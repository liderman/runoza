import {
  checkInstructionLanguage,
  checkSystemMessages,
} from "../tool-contract.ts";
import { decode } from "@toon-format/toon";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createDatabase, migrate, migrator, sql } from "@runoza/db";
import { newSession, secretBox } from "@runoza/auth";
import { desktopLease, type EnvironmentProvider } from "@runoza/execution";
import { executeRun } from "@runoza/chat";
import { recordedActionHeader } from "@runoza/contracts";
import { historyMessages, type ContextMessage } from "@runoza/providers";
import { PiAgentRuntime } from "@runoza/agent";
import {
  attemptAutomaticApproval,
  offersNavigation,
} from "@runoza/permissions";
import type { StorageService } from "@runoza/storage";
import Fastify from "fastify";
import { createApp } from "../../apps/server/src/app.ts";
test("desktop linking, ownership, queue fencing, offline and revocation", async () => {
  const root = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const name = "desktop_" + randomUUID().replaceAll("-", "");
  await root.query("CREATE DATABASE " + name);
  const uri = new URL(process.env.TEST_DATABASE_URL!);
  uri.pathname = "/" + name;
  const db = createDatabase(uri.href);
  const origin = "http://localhost:53019";
  const key = "cd".repeat(32);
  const model = Fastify();
  const app = createApp(async () => {}, false, {
    db,
    config: {
      publicOrigin: origin,
      encryptionKey: "ab".repeat(32),
      providerEncryptionKey: key,
      bootstrapToken: "x".repeat(32),
      allowInsecureOidc: false,
    },
  });
  try {
    await migrate(db);
    const org = (
      await sql<{
        id: string;
      }>`INSERT INTO organizations(name) VALUES ('Desktop test') RETURNING id`.execute(
        db,
      )
    ).rows[0]!.id;
    await sql`INSERT INTO feature_flags(organization_id,flags) VALUES (${org}::uuid,'{"chat":true,"code":true}')`.execute(
      db,
    );
    const user = (
      await sql<{
        id: string;
      }>`INSERT INTO users(email,name) VALUES ('desktop@test.example','Desktop') RETURNING id`.execute(
        db,
      )
    ).rows[0]!.id;
    await sql`INSERT INTO memberships(organization_id,user_id,role) VALUES (${org}::uuid,${user}::uuid,'org_admin')`.execute(
      db,
    );
    const session = await newSession(db, user);
    const headers = {
      origin,
      cookie: "runoza_session=" + session.raw,
      "x-csrf-token": session.csrf,
    };
    async function call(
      path: string,
      payload: Record<string, unknown> = {},
      h: Record<string, string> = { origin },
      status = 200,
    ) {
      const r = await app.inject({
        method: "POST",
        url: "/api/v1" + path,
        payload,
        headers: h,
      });
      assert.equal(r.statusCode, status, r.body);
      return r.json();
    }
    const link = await call("/desktop/link", { name: "Test Mac" });
    assert.equal(
      (await call("/desktop/exchange", { id: link.id, secret: link.secret }))
        .pending,
      true,
    );
    await call("/desktop/approve", { code: link.code }, { origin }, 401);
    await call("/desktop/approve", { code: link.code }, headers);
    const device = await call("/desktop/exchange", {
      id: link.id,
      secret: link.secret,
    });
    await call(
      "/desktop/exchange",
      { id: link.id, secret: link.secret },
      { origin },
      401,
    );
    const dh = { origin, authorization: "Bearer " + device.token };
    const workspace = randomUUID();
    await call(
      "/desktop/workspaces",
      { id: workspace, name: "Selected folder" },
      dh,
    );
    const conv = await call(
      "/conversations",
      { title: "Local test" },
      headers,
      200,
    );
    await call(
      "/conversations/" + conv.id + "/target",
      { workspaceId: workspace },
      headers,
    );
    const lease = await desktopLease(db, conv.id);
    const pending = lease.executor.execute(
      "printf test",
      AbortSignal.timeout(10000),
      async () => {},
    );
    let jobs: any[] = [];
    for (let i = 0; i < 30 && !jobs.length; i++) {
      await new Promise((r) => setTimeout(r, 50));
      jobs = (await call("/desktop/poll", {}, dh)).jobs;
    }
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].operation, "execute");
    assert.equal((await call("/desktop/poll", {}, dh)).jobs.length, 0);
    await call(
      "/desktop/jobs/" + jobs[0].id + "/result",
      { result: { output: "test", exitCode: 0 } },
      dh,
    );
    assert.equal((await pending).output, "test");
    const cookie = device.cookieName + "=" + device.cookie;
    const identity = await app.inject({
      url: "/api/v1/auth/me",
      headers: { cookie },
    });
    const desktopHeaders = {
      origin,
      cookie,
      "x-csrf-token": identity.json().csrfToken,
    };
    const browserChat = await call(
      "/conversations",
      { title: "Browser test" },
      desktopHeaders,
    );
    await sql`INSERT INTO conversation_preferences(user_id,conversation_id,settings) VALUES (${user}::uuid,${browserChat.id}::uuid,'{"approvalMode":"full"}')`.execute(
      db,
    );
    const provider = randomUUID();
    const grantId = randomUUID();
    const snapshot = randomUUID();
    const tabId = randomUUID();
    const tabInventory = {
      activeTabId: tabId,
      tabs: [{ id: tabId, url: "https://example.test/", title: "Fixture" }],
    };
    const calls = [
      ["browser_tab_list", {}, { activeTabId: null, tabs: [] }],
      ["browser_tab_open", { url: "https://example.test/" }, tabInventory],
      ["browser_tab_select", { tabId }, tabInventory],
      [
        "browser_navigate",
        { url: "https://example.test/" },
        { url: "https://example.test/", title: "Fixture" },
      ],
      [
        "browser_snapshot",
        {},
        {
          snapshot,
          text: "Visible fixture",
          elements: [{ ref: 1, name: "Test", role: "textbox" }],
        },
      ],
      ["browser_fill", { snapshot, ref: 1, text: "Example" }, { filled: true }],
      [
        "browser_snapshot",
        {},
        {
          snapshot,
          text: "Visible fixture",
          elements: [
            { ref: 1, name: "Test", role: "textbox" },
            { ref: 2, name: "Submit", role: "button" },
          ],
        },
      ],
      ["browser_click", { snapshot, ref: 2 }, { clicked: true }],
      [
        "browser_screenshot",
        {},
        { jpeg: "/9j/2Q==", preview: "/9j/2Q==", width: 440, height: 510 },
      ],
      ["browser_tab_close", { tabId }, { activeTabId: null, tabs: [] }],
    ] as const;
    const computerGrant = randomUUID(),
      windowSnapshot = randomUUID();
    const visualSnapshot = randomUUID(),
      sharedId = randomUUID();
    const nextSnapshot = randomUUID();
    const dragSnapshot = randomUUID();
    const followUpCalls = [
      ["skills_read", { versionId: "builtin:runoza-browser" }, null],
      ["skills_search", { query: "browser" }, null],
      [
        "browser_snapshot",
        {},
        {
          snapshot: nextSnapshot,
          title: "Second page",
          text: "Fresh page evidence",
          elements: [{ ref: 1, name: "Search", role: "textbox" }],
        },
      ],
      [
        "browser_fill",
        { snapshot: nextSnapshot, ref: 1, text: "Next query" },
        { filled: true },
      ],
      [
        "browser_wait",
        { condition: "text", value: "Ready" },
        { snapshot: nextSnapshot, matched: true, elements: [{ ref: 1 }] },
      ],
      [
        "browser_press",
        { snapshot: nextSnapshot, ref: 1, key: "Enter" },
        { pressed: true },
      ],
      ["browser_scroll", { direction: "down" }, { scrolled: true }],
      // The earlier snapshot was consumed by Enter. No approval or device
      // job should be created for this stale drag.
      ["browser_drag", { snapshot: nextSnapshot, fromRef: 1, toRef: 2 }, null],
      [
        "browser_snapshot",
        {},
        { snapshot: dragSnapshot, elements: [{ ref: 1 }, { ref: 2 }] },
      ],
      [
        "browser_drag",
        { snapshot: dragSnapshot, fromRef: 1, toRef: 2 },
        { dragged: true },
      ],
      [
        "computer_snapshot",
        {},
        {
          snapshot: windowSnapshot,
          window: "Fixture",
          elements: [
            { ref: 1, role: "AXButton", title: "Example", click: true },
          ],
        },
      ],
      [
        "computer_click",
        { snapshot: windowSnapshot, ref: 1 },
        { dispatched: true },
      ],
      [
        "computer_windows",
        {},
        { windows: [{ id: sharedId, label: "Fixture", active: true }] },
      ],
      ["computer_select", { id: sharedId }, { label: "Fixture" }],
      ["computer_focus", {}, { active: true }],
      [
        "computer_view",
        {},
        {
          window: "Fixture",
          snapshot: visualSnapshot,
          jpeg: "/9j/2Q==",
          width: 800,
          height: 640,
          ocr: [{ text: "Fixture line", x: 40, y: 18 }],
        },
      ],
      [
        "computer_drag",
        { snapshot: visualSnapshot, x: 15, y: 60, toX: 220, toY: 510 },
        { dispatched: true },
      ],
      [
        "computer_view",
        {},
        {
          window: "Fixture",
          snapshot: randomUUID(),
          jpeg: "/9j/2Q==",
          width: 800,
          height: 640,
          ocr: [],
        },
      ],
    ] as const;
    const verifiedSnapshot = randomUUID();
    const nativeCalls = [
      [
        "computer_request_access",
        { app: "Fixture", purpose: "Inspect heading" },
        { control: true, label: "Fixture", count: 1 },
      ],
      [
        "computer_snapshot",
        {},
        {
          window: "Fixture",
          snapshot: windowSnapshot,
          elements: [
            { ref: 1, role: "AXButton", title: "Settings", click: true },
          ],
        },
      ],
      [
        "computer_click",
        { snapshot: windowSnapshot, ref: 1 },
        { dispatched: true },
      ],
      [
        "computer_snapshot",
        {},
        {
          window: "Fixture",
          snapshot: verifiedSnapshot,
          elements: [{ ref: 1, role: "AXHeading", title: "Opened" }],
        },
      ],
    ] as const;
    let captchaTest = false,
      resumeTest = false,
      modelDetectsVerification = false,
      repeatVerification = false;
    const skillFixture = "Synthetic skill for the verification test.";
    const skillResult = "First line.\n\nSecond line (test result 42).";
    const revisedSkillResult = "Reply for the corrected tab.";
    const initialContext =
      "Open the product page. Human verification appeared at https://shop.example/products.";
    const revisedContext =
      "Open the product page. The verification actually appeared after a redirect to https://shop.example/check.";
    const activeTab = randomUUID();
    const invocation = "Run the captcha skill with this context:\n\n";
    type ModelRequest = {
      model: string;
      messages: { role: string; content: string; tool_call_id?: string }[];
      tools: { function: { name: string } }[];
      tool_choice?: { function: { name: string } };
    };
    const helperRequests: ModelRequest[] = [];
    const captchaRequests: ModelRequest[] = [];
    const resumeTools: string[][] = [];
    let nativeOnly = false;
    let pause: "stale" | "screen" | undefined;
    let round = 0;
    let followUp = false;
    let skippedFollowUpTools = false;
    let keepsSkippingTools = false;
    model.post("/v1/chat/completions", async (req, reply) => {
      const body = req.body as ModelRequest;
      const { tools, tool_choice } = body;
      checkSystemMessages(body);
      checkInstructionLanguage(JSON.stringify(tools), "device tools");
      if (captchaTest) {
        const helper = body.model === "captcha-fixture";
        const step = captchaRequests.length;
        let next: string[] = [];
        let content = "Verification required.";
        if (helper) {
          assert.equal(
            req.headers.authorization,
            "Bearer verification-fixture",
          );
          helperRequests.push(body);
          const prompt = body.messages.find((m) => m.role === "user")?.content;
          assert.ok(
            prompt === invocation + initialContext ||
              prompt === invocation + revisedContext,
          );
          if (repeatVerification && prompt === invocation + initialContext) {
            if (body.messages.at(-1)?.role === "user") {
              next = ["browser_tab_list", "computer_windows"];
            } else {
              const results = body.messages.filter(
                ({ role }) => role === "tool",
              );
              assert.equal(results.length, 2);
              assert.deepEqual(decode(results[0]!.content), {
                tab: {
                  title: "Verification",
                  url: "https://shop.example/check",
                },
              });
              assert.match(results[1]!.content, /Shared fixture window/);
            }
          }
          content =
            prompt === invocation + revisedContext
              ? revisedSkillResult
              : skillResult;
        } else if (resumeTest) {
          resumeTools.push(tools.map((t) => t.function.name));
          if (resumeTools.length === 1) next = ["browser_snapshot"];
          else content = "Fresh page inspected.";
        } else {
          captchaRequests.push(body);
          if (step === 0)
            next = modelDetectsVerification
              ? ["browser_snapshot"]
              : ["browser_snapshot", "browser_screenshot"];
          else if (
            step === 1 &&
            tools.some((tool) => tool.function.name === "verification_process")
          )
            next = ["verification_process"];
          else if (step === 2 && repeatVerification)
            next = ["verification_process"];
          else if (step >= 2)
            content = body.messages
              .slice()
              .reverse()
              .find((m) => m.role === "tool")!.content;
        }
        const delta = next.length
          ? {
              tool_calls: next.map((name, index) => ({
                index,
                id: (helper ? "helper_" : "test_") + step + "_" + index,
                type: "function",
                function: {
                  name,
                  arguments:
                    name === "verification_process"
                      ? JSON.stringify({
                          context: step === 1 ? initialContext : revisedContext,
                        })
                      : "{}",
                },
              })),
            }
          : { content };
        const frame = (delta: object, finish_reason: string | null) =>
          "data: " +
          JSON.stringify({
            id: "captcha-test",
            object: "chat.completion.chunk",
            created: 1,
            model: body.model,
            choices: [{ index: 0, delta, finish_reason }],
          }) +
          "\n\n";
        return reply
          .type("text/event-stream")
          .send(
            frame(delta, null) +
              frame({}, next.length ? "tool_calls" : "stop") +
              "data: [DONE]\n\n",
          );
      }
      if (nativeOnly) {
        assert.ok(
          !tools.some(
            (t) =>
              t.function.name === "execute" ||
              t.function.name.startsWith("browser_"),
          ),
        );
        const step = round++;
        assert.ok(
          !tools.some((t) => t.function.name === "computer_screenshot"),
        );
        assert.equal(
          tools.some((t) => t.function.name === "computer_request_access"),
          step !== 1,
        );
        assert.equal(
          tools.some((t) => t.function.name === "computer_click"),
          pause === "stale" ? step >= 2 && step % 2 === 0 : step === 2,
        );
        assert.equal(
          tools.some((t) => t.function.name === "computer_snapshot"),
          step > 0,
        );
        assert.ok(!JSON.stringify(req.body).includes(computerGrant));
        if (pause === "screen")
          assert.equal(
            tools.some((t) => t.function.name === "computer_view"),
            step > 0,
          );
        const call =
          pause === "screen" && step === 2
            ? ["computer_view", {}]
            : pause === "stale" && step >= 2 && step <= 6
              ? step % 2 === 0
                ? ["computer_click", { snapshot: randomUUID(), ref: 1 }]
                : nativeCalls[1]
              : step < 3
                ? nativeCalls[step]
                : undefined;
        if (!pause && step === 4)
          assert.ok(JSON.stringify(req.body).includes(verifiedSnapshot));
        const delta = call
          ? {
              tool_calls: [
                {
                  index: 0,
                  id: "native_" + step,
                  type: "function",
                  function: {
                    name: call[0],
                    arguments: JSON.stringify(call[1]),
                  },
                },
              ],
            }
          : { content: step === 3 ? "Premature success" : "Verified heading." };
        const chunk = (delta: object, finish_reason: string | null) =>
          "data: " +
          JSON.stringify({
            id: "native",
            object: "chat.completion.chunk",
            created: 1,
            model: "fixture",
            choices: [{ index: 0, delta, finish_reason }],
          }) +
          "\n\n";
        return reply
          .type("text/event-stream")
          .send(
            chunk(delta, null) +
              chunk({}, call ? "tool_calls" : "stop") +
              "data: [DONE]\n\n",
          );
      }
      const readingSkill = followUp && !keepsSkippingTools && round === 0;
      const lastPageTool = (followUp ? followUpCalls : calls)
        .slice(0, round)
        .reverse()
        .find(
          ([tool]) =>
            tool.startsWith("browser_") &&
            tool !== "browser_screenshot" &&
            tool !== "browser_tab_list",
        )?.[0];
      const pageReady =
        lastPageTool === "browser_snapshot" || lastPageTool === "browser_wait";
      if (readingSkill)
        assert.deepEqual(
          tools.map((entry) => entry.function.name),
          ["skills_read"],
        );
      else
        for (const [tool] of calls)
          assert.equal(
            tools.some((entry) => entry.function.name === tool),
            !["browser_click", "browser_fill"].includes(tool) || pageReady,
            tool,
          );
      assert.equal(
        tools.some((entry) => entry.function.name === "computer_snapshot"),
        followUp && !keepsSkippingTools && !readingSkill,
      );
      assert.equal(
        tools.some((entry) => entry.function.name === "computer_click"),
        followUp &&
          !keepsSkippingTools &&
          followUpCalls[round - 1]?.[0] === "computer_snapshot",
      );
      assert.ok(!JSON.stringify(req.body).includes(computerGrant));
      const pretend = followUp && (keepsSkippingTools || !skippedFollowUpTools);
      if (pretend) skippedFollowUpTools = true;
      const next = pretend
        ? undefined
        : (followUp ? followUpCalls : calls)[round++];
      if (followUp && !pretend && round === 1)
        assert.equal(tool_choice?.function.name, "skills_read");
      const requestText = JSON.stringify(req.body);
      assert.ok(tools.some((entry) => entry.function.name === "skills_read"));
      assert.ok(
        !tools.some((entry) => entry.function.name === "skills_resource"),
      );
      assert.equal(
        tools.some((entry) => entry.function.name === "browser_drag"),
        followUp && !readingSkill && pageReady,
      );
      assert.equal(
        tools.some((entry) => entry.function.name === "browser_press"),
        followUp && !readingSkill && pageReady,
      );
      if (keepsSkippingTools) {
        assert.ok(!requestText.includes(windowSnapshot));
        assert.ok(!requestText.includes(visualSnapshot));
      }
      if (next?.[0] === "computer_drag") {
        assert.ok(requestText.includes(visualSnapshot));
        assert.match(requestText, /Fixture line/);
        assert.doesNotMatch(requestText, /data:image\//);
      }
      if (followUp) {
        if (next?.[0] === "browser_snapshot" && round === 3) {
          assert.match(requestText, /nextOffset/);
          const results = body.messages
            .filter((m) => m.role === "tool")
            .slice(-2);
          assert.match(JSON.stringify(results), /nextOffset/);
          assert.match(JSON.stringify(results), /runoza-browser/);
          checkInstructionLanguage(
            JSON.stringify(results),
            "device skill text and search results",
          );
        }
        if (!next && !pretend)
          assert.match(requestText, /## Wait for the result/);
        assert.ok(!requestText.includes(snapshot));
        assert.ok(!requestText.includes("Visible fixture"));
      } else if (!next) assert.doesNotMatch(requestText, /data:image\//);
      const chunk = (delta: object, finish_reason: string | null) =>
        "data: " +
        JSON.stringify({
          id: "browser-fixture",
          object: "chat.completion.chunk",
          created: 1,
          model: "fixture",
          choices: [{ index: 0, delta, finish_reason }],
        }) +
        "\n\n";
      reply.type("text/event-stream").send(
        chunk(
          next
            ? {
                tool_calls: [
                  {
                    index: 0,
                    id: "call_" + round,
                    type: "function",
                    function: {
                      name: next[0],
                      arguments: JSON.stringify(next[1]),
                    },
                  },
                ],
              }
            : {
                content: pretend
                  ? "I already clicked the button."
                  : followUp
                    ? "Checked the current page."
                    : "Checked the shared tab.",
              },
          null,
        ) +
          (!next && followUp && !pretend
            ? chunk(
                { content: "\n" + recordedActionHeader.slice(0, 35) },
                null,
              ) +
              chunk(
                {
                  content:
                    recordedActionHeader.slice(35) + '\n[{"id":"fixture"}]',
                },
                null,
              )
            : "") +
          chunk({}, next ? "tool_calls" : "stop") +
          "data: [DONE]\n\n",
      );
    });
    const endpoint = await model.listen({ host: "127.0.0.1", port: 0 });
    await sql`INSERT INTO provider_connections(id,organization_id,name,kind,base_url,secret_ciphertext,models)
      VALUES (${provider}::uuid,${org}::uuid,'Fixture','compatible',${endpoint + "/v1"},${secretBox(key).seal("fixture", "provider:" + provider)},'["fixture"]')`.execute(
      db,
    );
    await sql`INSERT INTO provider_models(provider_id,id,enabled,metadata)
      VALUES (${provider}::uuid,'fixture',true,'{"reference":{"modalities":{"input":["text","image"]}}}')`.execute(
      db,
    );
    await sql`INSERT INTO assistant_settings(organization_id,title_mode) VALUES (${org}::uuid,'off')`.execute(
      db,
    );
    const browserRunPayload = {
      requestId: randomUUID(),
      providerId: provider,
      model: "fixture",
      content: "Use the shared tab",
      executionTarget: "server",
      approvalMode: "full",
      browserGrant: grantId,
      browserTabs: true,
    };
    const browserPath = "/conversations/" + browserChat.id + "/runs";
    await call(browserPath, browserRunPayload, headers, 409);
    await call(
      browserPath,
      {
        ...browserRunPayload,
        browserGrant: undefined,
        computer: { grant: computerGrant, control: true },
      },
      desktopHeaders,
      400,
    );
    await call(
      browserPath,
      {
        ...browserRunPayload,
        computer: { grant: computerGrant, control: true },
        intent: "plan",
      },
      desktopHeaders,
      400,
    );
    await call(
      browserPath,
      { ...browserRunPayload, intent: "plan" },
      desktopHeaders,
      400,
    );
    const browserRun = await call(
      browserPath,
      browserRunPayload,
      desktopHeaders,
    );
    const environments: EnvironmentProvider = {
      async acquire() {
        throw Error("Browser must not open a filesystem workspace");
      },
      async sweep() {},
    };
    let savedScreenshot = false;
    const storage = {
      async put() {
        savedScreenshot = true;
        return { sha256: "a".repeat(64) };
      },
    } as unknown as StorageService;
    async function checkBrowserRun(
      runId: string,
      expectedCalls: readonly (readonly [string, unknown, unknown])[],
    ) {
      const runtime = new PiAgentRuntime(
        db,
        environments,
        storage,
        key,
        async () => skillFixture,
      );
      const completion = executeRun(db, key, runId, {
        async run(input) {
          if (nativeOnly && !pause) {
            // Pi also emits events for the initial conversation. A previous
            // run's repeated failures must not block a fresh app request.
            const previous: ContextMessage[] = [];
            for (let i = 0; i < 4; i++) {
              const assistant = historyMessages(
                [{ role: "assistant", content: "" }],
                "fixture",
              )[0]!;
              if (assistant.role !== "assistant") throw Error("fixture");
              const id = "old_" + i;
              previous.push(
                {
                  ...assistant,
                  stopReason: "toolUse",
                  content: [
                    {
                      type: "toolCall",
                      name: "computer_click",
                      id,
                      arguments: { snapshot: randomUUID(), ref: 1 },
                    },
                  ],
                },
                {
                  role: "toolResult",
                  toolCallId: id,
                  toolName: "computer_click",
                  content: [
                    { type: "text", text: "COMPUTER_STALE_SNAPSHOT. Refresh" },
                  ],
                  isError: true,
                  timestamp: 1,
                },
              );
            }
            return runtime.run({
              ...input,
              contextMessages: [...previous, ...input.contextMessages!],
            });
          }
          return runtime.run(input);
        },
      });
      for (const [tool, args, result] of expectedCalls) {
        if (
          tool.startsWith("skills_") ||
          (tool === "browser_drag" && result === null)
        )
          continue;
        let browserJobs = [];
        for (let attempt = 0; attempt < 80 && !browserJobs.length; attempt++) {
          browserJobs = (await call("/desktop/poll", {}, dh)).jobs;
          if (!browserJobs.length)
            await new Promise((resolve) => setTimeout(resolve, 50));
        }
        assert.equal(browserJobs.length, 1, tool);
        const job = browserJobs[0];
        assert.equal(job.browser_run_id, runId);
        assert.equal(job.conversation_id, browserChat.id);
        assert.equal(job.workspace_id, null);
        assert.equal(job.operation, "browser.action");
        assert.equal(job.payload.grantId, grantId);
        assert.equal(
          job.payload.computerGrant,
          tool.startsWith("computer_") ? computerGrant : undefined,
        );
        assert.equal(job.payload.tool, tool);
        assert.deepEqual(job.payload.args, args);
        const ack = await call(
          "/desktop/jobs/" + job.id + "/result",
          tool === "computer_view" && pause === "screen"
            ? { error: "COMPUTER_SCREEN_RESTART" }
            : { result },
          dh,
        );
        assert.equal(ack.ok, true);
      }
      await completion;
    }
    await checkBrowserRun(browserRun.id, calls);
    const final = (
      await sql<{
        status: string;
        error_code: string | null;
        content: string;
      }>`SELECT r.status,r.error_code,m.content FROM chat_runs r JOIN messages m ON m.id=r.assistant_message_id WHERE r.id=${browserRun.id}::uuid`.execute(
        db,
      )
    ).rows[0]!;
    assert.equal(
      final.status,
      "completed",
      final.error_code ?? "Browser run did not complete",
    );
    assert.equal(final.content, "Checked the shared tab.");
    assert.ok(savedScreenshot);
    const attachments = (
      await sql`SELECT f.id FROM chat_runs r JOIN message_attachments a ON a.message_id=r.assistant_message_id JOIN files f ON f.id=a.file_id WHERE r.id=${browserRun.id}::uuid AND f.media_type='image/jpeg' AND f.status='ready'`.execute(
        db,
      )
    ).rows;
    assert.equal(attachments.length, 1);
    assert.equal(
      (
        await sql`SELECT id FROM desktop_jobs WHERE browser_run_id=${browserRun.id}::uuid AND result IS NOT NULL`.execute(
          db,
        )
      ).rows.length,
      0,
    );
    // A real worker round against two model IDs, with a second queued action
    // that must never reach the desktop once manual verification is detected.
    captchaTest = true;
    const captchaProvider = randomUUID();
    await sql`INSERT INTO provider_connections(id,organization_id,name,kind,base_url,secret_ciphertext,models)
      VALUES (${captchaProvider},${org},'Verification fixture','compatible',${endpoint + "/v1"},${secretBox(key).seal("verification-fixture", "provider:" + captchaProvider)},'["captcha-fixture"]')`.execute(
      db,
    );
    await sql`INSERT INTO provider_models(provider_id,id,enabled) VALUES (${captchaProvider},'captcha-fixture',true)`.execute(
      db,
    );
    await sql`INSERT INTO browser_captcha_models VALUES (${org},${captchaProvider},'captcha-fixture')`.execute(
      db,
    );
    async function challenge({
      initial,
      observed,
      enabledAtStart,
      expected,
      repeat = false,
    }: {
      initial?: boolean;
      observed?: boolean | null;
      enabledAtStart: boolean;
      expected?: string;
      repeat?: boolean;
    }) {
      captchaRequests.length = 0;
      repeatVerification = repeat;
      const run = await call(
        browserPath,
        {
          ...browserRunPayload,
          requestId: randomUUID(),
          content: "Inspect this browser tab (private task)",
          browserCaptchaEnabled: initial,
          ...(repeat
            ? {
                computer: { grant: computerGrant, control: true, visual: true },
              }
            : {}),
        },
        desktopHeaders,
      );
      await checkBrowserRun(run.id, [
        [
          "browser_snapshot",
          {},
          {
            ...(modelDetectsVerification
              ? { snapshot: randomUUID(), text: "Verify that you are human" }
              : { verification: "manual", text: "private page" }),
            captchaEnabled: observed,
          },
        ],
        ...(repeat
          ? ([
              [
                "browser_tab_list",
                {},
                {
                  activeTabId: activeTab,
                  tabs: [
                    {
                      id: activeTab,
                      title: "Verification",
                      url: "https://shop.example/check?token=omit#fragment",
                    },
                    {
                      id: randomUUID(),
                      title: "Unrelated tab",
                      url: "https://other.example/",
                    },
                  ],
                },
              ],
              [
                "computer_windows",
                {},
                {
                  windows: [
                    { id: randomUUID(), title: "Shared fixture window" },
                  ],
                },
              ],
            ] as const)
          : []),
      ]);
      const { rows } = await sql<{
        status: string;
        content: string;
        tool: string;
        output: string;
      }>`SELECT r.status,m.content,a.tool,a.output FROM chat_runs r
        JOIN messages m ON m.id=r.assistant_message_id JOIN code_actions a ON a.run_id=r.id
        WHERE r.id=${run.id} AND a.tool IN ('browser_snapshot','browser_screenshot','verification_process') ORDER BY a.created_at`.execute(
        db,
      );
      assert.deepEqual(
        rows.map((row) => row.tool),
        expected === undefined
          ? ["browser_snapshot"]
          : [
              "browser_snapshot",
              "verification_process",
              ...(repeat ? ["verification_process"] : []),
            ],
      );
      assert.equal(rows[0]!.status, "completed");
      assert.equal(rows[0]!.content, expected ?? "Verification required.");
      if (!modelDetectsVerification)
        assert.deepEqual(JSON.parse(rows[0]!.output), {
          verification: "manual",
        });
      function exposed(request: ModelRequest, enabled: boolean) {
        const system = request.messages
          .slice()
          .reverse()
          .find(
            ({ role, content }) =>
              role === "system" && content.includes("Runóza clock"),
          );
        assert.equal(
          system?.content.includes("call verification_process"),
          enabled,
        );
        assert.equal(
          request.tools.some(
            (tool) => tool.function.name === "verification_process",
          ),
          enabled,
        );
      }
      exposed(captchaRequests[0]!, enabledAtStart);
      exposed(captchaRequests[1]!, expected !== undefined);
      if (expected !== undefined) {
        if (!modelDetectsVerification)
          assert.deepEqual(
            captchaRequests[1]!.tools.map((tool) => tool.function.name),
            ["verification_process"],
          );
        exposed(captchaRequests[2]!, true);
        const cleared = !expected.startsWith("VERIFICATION_");
        assert.equal(
          captchaRequests[2]!.tools.some(
            (tool) => tool.function.name === "browser_snapshot",
          ),
          cleared,
          cleared
            ? "the main agent resumes browsing after a cleared check"
            : "browser tools stay blocked after a failed check",
        );
        if (repeat) {
          assert.equal(
            captchaRequests[2]!.tool_choice?.function.name,
            undefined,
          );
          assert.equal(
            captchaRequests[2]!.messages
              .slice()
              .reverse()
              .find((m) => m.role === "tool")!.content,
            skillResult,
          );
          assert.equal(rows[1]!.output, skillResult);
          exposed(captchaRequests[3]!, true);
        }
        const resultMessage = captchaRequests
          .at(-1)!
          .messages.slice()
          .reverse()
          .find((m) => m.role === "tool")!;
        assert.equal(resultMessage.role, "tool");
        assert.equal(resultMessage.content, expected);
        assert.equal(rows.at(-1)!.output, expected);
      }
      repeatVerification = false;
    }
    await challenge({ enabledAtStart: false });
    await challenge({
      initial: true,
      observed: true,
      enabledAtStart: true,
      expected: skillResult,
    });
    await challenge({
      observed: true,
      enabledAtStart: false,
      expected: skillResult,
    });
    await sql`UPDATE browser_settings SET captcha_bypass_enabled=true`.execute(
      db,
    );
    await challenge({ initial: false, observed: false, enabledAtStart: false });
    await challenge({ observed: false, enabledAtStart: true });
    await challenge({
      initial: false,
      observed: null,
      enabledAtStart: false,
      expected: skillResult,
    });
    modelDetectsVerification = true;
    await challenge({ enabledAtStart: true, expected: skillResult });
    modelDetectsVerification = false;
    assert.equal(helperRequests.length, 4);
    const verificationBaseTools = [
      "execute",
      "publish_file",
      "read_file",
      "workspace_list",
      "write_file",
      "files_export",
      "workspace_search",

      "edit_file",
      "browser_navigate",
      "browser_snapshot",
      "browser_click",
      "browser_fill",
      "browser_screenshot",
      "browser_tab_list",
      "browser_tab_open",
      "browser_tab_select",
      "browser_tab_close",
      "browser_history",
      "history_read",
      "files_list",
      "files_read",
      "files_search",
      "files_create",
      "files_write",
      "files_delete",
      "skills_search",
      "skills_read",
      "plan_update",
    ];
    function checkAssignment(request: ModelRequest, context: string) {
      const time = request.messages[1]!;
      assert.equal(time.role, "system");
      assert.match(
        time.content,
        /^\[Message times · user \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z\]$/,
      );
      assert.deepEqual(request.messages, [
        { role: "system", content: skillFixture },
        time,
        { role: "user", content: invocation + context },
      ]);
    }
    for (const request of helperRequests) {
      checkAssignment(request, initialContext);
      assert.deepEqual(
        request.tools.map(({ function: tool }) => tool.name).sort(),
        verificationBaseTools.slice().sort(),
      );
      assert.equal(request.tool_choice, undefined);
    }
    const repeatedRequestsStart = helperRequests.length;
    await challenge({
      enabledAtStart: true,
      expected: revisedSkillResult,
      repeat: true,
    });
    const repeatedRequests = helperRequests.slice(repeatedRequestsStart);
    assert.equal(repeatedRequests.length, 3);
    const verificationComputerTools = [
      "computer_windows",
      "computer_select",
      "computer_snapshot",
      "computer_find",
      "computer_wait",
      "computer_read",
      "computer_view",
      "computer_launch",
      "computer_focus",
      "computer_focus_element",
      "computer_action",
      "computer_click",
      "computer_fill",
      "computer_press",
      "computer_scroll",
      "computer_pointer",
      "computer_drag",
      "computer_wheel",
      "computer_type",
      "computer_key",
    ];
    for (const request of repeatedRequests)
      assert.deepEqual(
        request.tools.map(({ function: tool }) => tool.name).sort(),
        verificationBaseTools.concat(verificationComputerTools).sort(),
      );
    checkAssignment(repeatedRequests[2]!, revisedContext);
    resumeTest = true;
    const resumed = await call(
      browserPath,
      { ...browserRunPayload, requestId: randomUUID(), content: "Done" },
      desktopHeaders,
    );
    await checkBrowserRun(resumed.id, [
      [
        "browser_snapshot",
        {},
        { snapshot: randomUUID(), title: "Ready", text: "Now accessible" },
      ],
    ]);
    assert.deepEqual(resumeTools[0], ["browser_snapshot"]);
    assert.equal(resumeTools.length, 2);
    resumeTest = false;
    await sql`UPDATE provider_models SET enabled=false WHERE provider_id=${captchaProvider} AND id='captcha-fixture'`.execute(
      db,
    );
    await challenge({
      enabledAtStart: true,
      expected:
        "VERIFICATION_MODEL_UNAVAILABLE. Pause browser actions and ask the user to complete the check.",
    });
    assert.equal(helperRequests.length, 7);
    captchaTest = false;
    followUp = true;
    round = 0;
    const secondRun = await call(
      browserPath,
      {
        ...browserRunPayload,
        requestId: randomUUID(),
        content:
          "Use the same tab and read builtin:runoza-browser before checking the page again",
        browserInteractions: true,
        computer: { grant: computerGrant, control: true, visual: true },
      },
      desktopHeaders,
    );
    assert.ok(!JSON.stringify(secondRun).includes(computerGrant));
    await checkBrowserRun(secondRun.id, followUpCalls);
    const stale = await sql<{
      status: string;
      output: string;
      decision: string | null;
    }>`SELECT a.status,a.output,d.decision FROM code_actions a
        LEFT JOIN permission_decisions d ON d.action_id=a.id
        WHERE a.run_id=${secondRun.id} AND a.tool='browser_drag'
        AND a.input::jsonb->>'snapshot'=${nextSnapshot}`.execute(db);
    assert.equal(stale.rows.length, 1);
    assert.equal(stale.rows[0]?.status, "failed");
    assert.equal(stale.rows[0]?.decision, null);
    assert.match(stale.rows[0]!.output, /BROWSER_STALE_SNAPSHOT/);
    const second = (
      await sql<{
        status: string;
        content: string;
        parts: unknown;
      }>`SELECT r.status,m.content,m.parts FROM chat_runs r JOIN messages m ON m.id=r.assistant_message_id WHERE r.id=${secondRun.id}::uuid`.execute(
        db,
      )
    ).rows[0]!;
    assert.equal(second.status, "completed");
    assert.equal(second.content.trimEnd(), "Checked the current page.");
    assert.ok(!JSON.stringify(second.parts).includes(recordedActionHeader));
    const streamed = (
      await sql`SELECT payload FROM run_events WHERE run_id=${secondRun.id}::uuid`.execute(
        db,
      )
    ).rows;
    assert.ok(
      !JSON.stringify(streamed).includes("I already clicked the button."),
    );
    keepsSkippingTools = true;
    const refusedRun = await call(
      browserPath,
      {
        ...browserRunPayload,
        requestId: randomUUID(),
        content: "Click the control in the same tab",
        browserInteractions: true,
      },
      desktopHeaders,
    );
    await executeRun(
      db,
      key,
      refusedRun.id,
      new PiAgentRuntime(db, environments, storage),
    );
    const refused = (
      await sql`SELECT r.status,r.error_code,m.content FROM chat_runs r JOIN messages m ON m.id=r.assistant_message_id WHERE r.id=${refusedRun.id}::uuid`.execute(
        db,
      )
    ).rows[0];
    assert.deepEqual(refused, {
      status: "failed",
      error_code: "BROWSER_TOOL_REQUIRED",
      content: "",
    });
    const attempts = (
      await sql`SELECT kind,error_code FROM generation_attempts WHERE run_id=${refusedRun.id}::uuid ORDER BY ordinal`.execute(
        db,
      )
    ).rows;
    assert.deepEqual(attempts, [
      { kind: "model", error_code: "BROWSER_TOOL_REQUIRED" },
      { kind: "retry", error_code: "BROWSER_TOOL_REQUIRED" },
    ]);
    // A model that claims success too early must not trigger a replay of
    // the click. The desktop sees exactly one extra, read-only action.
    nativeOnly = true;
    round = 0;
    const nativeRun = await call(
      browserPath,
      {
        ...browserRunPayload,
        requestId: randomUUID(),
        content:
          "Click the Settings button in the Fixture Mac window and check the heading.",
        approvalMode: "ask",
        computer: { grant: computerGrant, control: false, canRequest: true },
      },
      desktopHeaders,
    );
    await checkBrowserRun(nativeRun.id, nativeCalls);
    const verified = (
      await sql`SELECT r.status,m.content FROM chat_runs r JOIN messages m ON m.id=r.assistant_message_id WHERE r.id=${nativeRun.id}::uuid`.execute(
        db,
      )
    ).rows[0];
    assert.deepEqual(verified, {
      status: "completed",
      content: "Verified heading.",
    });
    assert.equal(round, 5);
    // Reuse the isolated desktop/owner to exercise an actual human decision
    // and its lifetime independently from the provider's scripted turns.
    await sql`UPDATE chat_runs SET status='running' WHERE id=${nativeRun.id}::uuid`.execute(
      db,
    );
    const windowId = randomUUID();
    async function navigate(windowScope: string, title = "Models") {
      const snapshot = randomUUID();
      const evidence = JSON.stringify({
        window: "Fixture",
        windowScope,
        snapshot,
        frontmost: true,
        elements: [{ ref: 1, role: "AXTab", title, click: true }],
      });
      await sql`INSERT INTO code_actions(run_id,tool,input,status,output) VALUES (${nativeRun.id}::uuid,'computer_snapshot','{}','completed',${evidence})`.execute(
        db,
      );
      const id = (
        await sql<{
          id: string;
        }>`INSERT INTO code_actions(run_id,tool,input) VALUES (${nativeRun.id}::uuid,'computer_click',${JSON.stringify({ snapshot, ref: 1 })}) RETURNING id`.execute(
          db,
        )
      ).rows[0]!.id;
      await attemptAutomaticApproval(db, id, key, new AbortController().signal);
      return id;
    }
    const approval = "/runs/" + nativeRun.id + "/approval";
    const firstNav = await navigate(windowId);
    assert.ok(await offersNavigation(db, firstNav));
    await call(
      approval,
      { actionId: firstNav, allow: true, navigation: true },
      desktopHeaders,
    );
    const again = await navigate(windowId);
    assert.equal(
      (
        await sql<{
          status: string;
        }>`SELECT status FROM code_actions WHERE id=${again}::uuid`.execute(db)
      ).rows[0]?.status,
      "approved",
    );
    const other = await navigate(randomUUID());
    await call(
      approval,
      { actionId: other, allow: false, feedback: "Keep this window open" },
      desktopHeaders,
    );
    assert.equal(
      (
        await sql<{
          output: string;
        }>`SELECT output FROM code_actions WHERE id=${other}::uuid`.execute(db)
      ).rows[0]?.output,
      "Keep this window open",
    );
    const risky = await navigate(windowId, "Delete account");
    await call(
      approval,
      { actionId: risky, allow: true, navigation: true },
      desktopHeaders,
      400,
    );
    await call(approval, { actionId: risky, allow: false }, desktopHeaders);
    await sql`UPDATE chat_runs SET status='completed' WHERE id=${nativeRun.id}::uuid`.execute(
      db,
    );
    for (const mode of ["screen", "stale"] as const) {
      pause = mode;
      round = 0;
      const interrupted = await call(
        browserPath,
        {
          ...browserRunPayload,
          requestId: randomUUID(),
          content: "Check the Fixture Mac window and inspect the heading.",
          approvalMode: "ask",
          computer: {
            grant: computerGrant,
            control: false,
            canRequest: true,
            canRequestVisual: true,
          },
        },
        desktopHeaders,
      );
      await checkBrowserRun(
        interrupted.id,
        mode === "screen"
          ? [nativeCalls[0], nativeCalls[1], ["computer_view", {}, null]]
          : [nativeCalls[0], nativeCalls[1], nativeCalls[1], nativeCalls[1]],
      );
      const stopped = (
        await sql<{
          status: string;
          content: string;
        }>`SELECT r.status,m.content FROM chat_runs r JOIN messages m ON m.id=r.assistant_message_id WHERE r.id=${interrupted.id}::uuid`.execute(
          db,
        )
      ).rows[0]!;
      assert.equal(stopped.status, "completed");
      assert.match(
        stopped.content,
        mode === "screen" ? /Screen Recording/ : /stopped after repeated/,
      );
      assert.equal(round, mode === "screen" ? 3 : 7);
    }
    await sql`UPDATE desktop_devices SET last_seen=now()-interval '1 minute' WHERE id=${device.deviceId}::uuid`.execute(
      db,
    );
    await assert.rejects(desktopLease(db, conv.id), /DEVICE_OFFLINE/);
    await call("/desktop/poll", {}, dh);
    await call("/desktop/devices/" + device.deviceId + "/revoke", {}, headers);
    await call("/desktop/poll", {}, dh, 401);
    const me = await app.inject({
      url: "/api/v1/auth/me",
      headers: { cookie: device.cookieName + "=" + device.cookie },
    });
    assert.equal(me.statusCode, 401);
    assert.equal(
      (await migrator(db).migrateTo("047_arbiter_budget")).error,
      undefined,
    );
    assert.equal(
      (
        await sql`SELECT id FROM desktop_jobs WHERE id=${jobs[0].id}::uuid AND operation='execute'`.execute(
          db,
        )
      ).rows.length,
      1,
    );
    assert.equal(
      (
        await sql`SELECT id FROM code_actions WHERE run_id=${browserRun.id}::uuid AND tool='browser_screenshot'`.execute(
          db,
        )
      ).rows.length,
      1,
    );
    await migrate(db);
  } finally {
    await model.close();
    await app.close();
    await db.destroy();
    await root.query("DROP DATABASE " + name + " WITH (FORCE)");
    await root.end();
  }
});
