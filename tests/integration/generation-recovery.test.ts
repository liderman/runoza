import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { Pool } from "pg";
import Fastify from "fastify";
import { createDatabase, migrate, sql, assertSchema } from "@runoza/db";
import { newSession, authenticate, secretBox } from "@runoza/auth";
import { createRun, executeRun, eventsAfter } from "@runoza/chat";
import {
  PiAgentRuntime,
  generationBudget,
  remainingRunTime,
} from "@runoza/agent";
import { summaryWriter } from "@runoza/providers";
import { FakeExecutor, type EnvironmentProvider } from "@runoza/execution";
import type { StorageService } from "@runoza/storage";
import type { ChatRun, GenerationAttempt } from "@runoza/contracts";
import { defaultLimits, recordedActionHeader } from "@runoza/contracts";
import { createApp } from "../../apps/server/src/app.ts";
const rootUrl = process.env.TEST_DATABASE_URL;
if (!rootUrl) throw Error("TEST_DATABASE_URL required");
const scenarios = [
  "echo-limit",
  "stalled",
  "partial",
  "length",
  "before",
  "limit",
  "tool-limit",
  "after-tool",
  "busy-after-tool",
  "project-rules",
  "forged",
  "cancel",
  "summary",
  "long-task",
  "approval-wait",
];
test(
  "durable generation recovery: plain chat, Pi, shared budgets, live cancellation and transcript",
  { timeout: 240000 },
  async (t) => {
    const root = new Pool({ connectionString: rootUrl }),
      name = "generation_recovery_" + randomUUID().replaceAll("-", "");
    await root.query("CREATE DATABASE " + name);
    const uri = new URL(rootUrl!);
    uri.pathname = "/" + name;
    const db = createDatabase(uri.href),
      fixture = Fastify(),
      org = randomUUID(),
      owner = randomUUID(),
      stranger = randomUUID(),
      provider = randomUUID(),
      key = "cd".repeat(32),
      origin = "http://localhost:53021";
    const calls = new Map<string, number>(),
      prefix = "Saved first answer 😀. ";
    let afterFirst: (() => Promise<void>) | undefined;
    let projectPayload = "";
    fixture.post("/v1/chat/completions", async (req, reply) => {
      const body = req.body as { model: string; tools?: unknown };
      if (body.model === "project-rules") projectPayload = JSON.stringify(body);
      const n = (calls.get(body.model) ?? 0) + 1;
      calls.set(body.model, n);
      if (
        (body.model === "before" && n === 1) ||
        (body.model === "busy-after-tool" && [1, 2, 3, 5, 6, 7].includes(n))
      )
        return reply.code(503).send({ error: { message: "fixture" } });
      const tool =
        (body.model === "busy-after-tool" && n === 4) ||
        (body.model === "long-task" && n <= 70) ||
        body.model === "tool-limit" ||
        (["after-tool", "approval-wait"].includes(body.model) && n === 1) ||
        (body.model === "forged" && n === 2);
      if (
        n > 1 &&
        ["partial", "length", "limit", "forged", "cancel"].includes(body.model)
      )
        assert.equal(body.tools, undefined);
      reply.hijack();
      reply.raw.writeHead(200, { "content-type": "text/event-stream" });
      const chunk = (delta: object, finish_reason: string | null) =>
        "data: " +
        JSON.stringify({
          id: "fixture",
          object: "chat.completion.chunk",
          model: body.model,
          choices: [{ index: 0, delta, finish_reason }],
        }) +
        "\n\n";
      reply.raw.write(
        chunk(
          tool
            ? {
                tool_calls: [
                  {
                    index: 0,
                    id: "tool-" + n,
                    type: "function",
                    function: {
                      name: "execute",
                      arguments: JSON.stringify({
                        command:
                          body.model === "long-task"
                            ? "inspect-step-" + n
                            : "verify",
                      }),
                    },
                  },
                ],
              }
            : {
                content:
                  n === 1 || body.model === "stalled"
                    ? prefix
                    : prefix + "Continuation.",
              },
          null,
        ),
      );
      if (body.model === "echo-limit") {
        reply.raw.write(chunk({ content: recordedActionHeader }, null));
        reply.raw.write(chunk({ content: '[{"id":"fixture"}]' }, null));
        reply.raw.write(chunk({ content: "internal tail" }, null));
        reply.raw.end(chunk({}, "length") + "data: [DONE]\n\n");
        return;
      }
      if (
        (n === 1 && ["partial", "forged", "cancel"].includes(body.model)) ||
        (body.model === "after-tool" && n === 2)
      ) {
        if (n === 1) await afterFirst?.();
        reply.raw.end();
        return;
      }
      const reason =
        body.model === "tool-limit" ||
        body.model === "limit" ||
        body.model === "stalled" ||
        (body.model === "length" && n === 1)
          ? "length"
          : tool
            ? "tool_calls"
            : "stop";
      reply.raw.end(chunk({}, reason) + "data: [DONE]\n\n");
    });
    const storage = {} as StorageService;
    const app = createApp(async () => {}, false, {
      db,
      storage,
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
      await assertSchema(db);
      const endpoint = await fixture.listen({ host: "127.0.0.1", port: 0 });
      await sql`INSERT INTO organizations(id,name) VALUES (${org}::uuid,'Generation fixture')`.execute(
        db,
      );
      await sql`INSERT INTO feature_flags(organization_id,flags) VALUES (${org}::uuid,'{"chat":true,"code":true}')`.execute(
        db,
      );
      for (const id of [owner, stranger]) {
        await sql`INSERT INTO users(id,email,name) VALUES (${id}::uuid,${id + "@fixture.test"},'Fixture')`.execute(
          db,
        );
        await sql`INSERT INTO memberships(organization_id,user_id,role) VALUES (${org}::uuid,${id}::uuid,'member')`.execute(
          db,
        );
      }
      await sql`INSERT INTO provider_connections(id,organization_id,name,kind,base_url,secret_ciphertext,models) VALUES (${provider}::uuid,${org}::uuid,'Fixture','compatible',${endpoint + "/v1"},${secretBox(key).seal("fixture", "provider:" + provider)},${JSON.stringify(scenarios)}::jsonb)`.execute(
        db,
      );
      const session = await newSession(db, owner),
        identity = await authenticate(db, session.raw),
        foreign = await newSession(db, stranger);
      const headers = {
        cookie: "runoza_session=" + session.raw,
        origin,
        "x-csrf-token": session.csrf,
      };
      async function setup(
        model: string,
        mode: "chat" | "code" = "chat",
        limit = 64,
      ) {
        calls.set(model, 0);
        const conversation = randomUUID();
        await sql`INSERT INTO conversations(id,organization_id,owner_id,title) VALUES (${conversation}::uuid,${org}::uuid,${owner}::uuid,'Recovery fixture')`.execute(
          db,
        );
        if (model === "project-rules") {
          const project = randomUUID();
          await sql`INSERT INTO projects(id,organization_id,owner_id,name) VALUES (${project},${org},${owner},'Project fixture')`.execute(
            db,
          );
          await sql`UPDATE conversations SET project_id=${project} WHERE id=${conversation}`.execute(
            db,
          );
        }
        const run = await createRun(db, identity, conversation, {
          requestId: randomUUID(),
          providerId: provider,
          model,
          mode,
          content:
            model === "project-rules"
              ? "Inspect this repository."
              : "Complete the fixture response.",
          approvalMode: "full",
        });
        await sql`UPDATE chat_runs SET max_agent_steps=${limit},reasoning_config='{"max_tokens":128}'::jsonb WHERE id=${run.id}::uuid`.execute(
          db,
        );
        return run;
      }
      async function state(id: string) {
        return (
          await sql<ChatRun>`SELECT * FROM chat_runs WHERE id=${id}::uuid`.execute(
            db,
          )
        ).rows[0]!;
      }
      async function attempts(id: string) {
        return (
          await sql<GenerationAttempt>`SELECT * FROM generation_attempts WHERE run_id=${id}::uuid ORDER BY ordinal`.execute(
            db,
          )
        ).rows;
      }
      let commands = 0;
      class Executor extends FakeExecutor {
        override async execute() {
          commands++;
          return { output: "verified", exitCode: 0 };
        }
      }
      const environments: EnvironmentProvider = {
        async acquire() {
          return {
            cwd: ".",
            executor: new Executor(),
            async check() {},
            async release() {},
          };
        },
        async sweep() {},
      };
      const runtime = new PiAgentRuntime(db, environments, storage);
      await t.test(
        "first request includes approved project guidance as a tool result",
        async () => {
          const run = await setup("project-rules", "code");
          const executor = new Executor();
          await executor.writeFile("AGENTS.md", "PRIMARY_PROJECT_MARKER", null);
          await executor.writeFile("CLAUDE.md", "IGNORED_FALLBACK", null);
          const agent = new PiAgentRuntime(
            db,
            {
              ...environments,
              async acquire() {
                return {
                  cwd: ".",
                  executor,
                  async check() {},
                  async release() {},
                };
              },
            },
            storage,
          );
          await executeRun(db, key, run.id, agent);
          const final = await state(run.id);
          assert.equal(final.status, "completed", final.error_code ?? "");
          assert.match(projectPayload, /PRIMARY_PROJECT_MARKER/);
          assert.doesNotMatch(projectPayload, /IGNORED_FALLBACK/);
          assert.equal(
            JSON.parse(projectPayload)
              .messages.find((m: { role: string }) => m.role === "tool")
              .content.includes("PRIMARY_PROJECT_MARKER"),
            true,
          );
        },
      );
      for (const mode of ["chat", "code"] as const)
        for (const scenario of ["partial", "length", "before"]) {
          await t.test(
            `${mode}: ${scenario} preserves transcript and reloaded attempt history`,
            async () => {
              const run = await setup(scenario, mode);
              await executeRun(
                db,
                key,
                run.id,
                mode === "code" ? runtime : undefined,
              );
              const finished = await state(run.id);
              assert.equal(
                finished.status,
                "completed",
                finished.error_code ?? "",
              );
              assert.equal(finished.generation_calls, 2);
              assert.equal(finished.recovery_count, 1);
              const row = (
                await sql<{
                  content: string;
                }>`SELECT content FROM messages WHERE id=${run.assistant_message_id}::uuid`.execute(
                  db,
                )
              ).rows[0]!;
              assert.equal(row.content, prefix + "Continuation.");
              let previous = "";
              for (const event of await eventsAfter(db, run.id, 0)) {
                assert.ok(event.content.startsWith(previous));
                previous = event.content;
              }
              const saved = await attempts(run.id);
              assert.equal(saved.length, 2);
              assert.equal(saved[1]?.parent_id, saved[0]?.id);
              assert.equal(saved[1]?.usage, null);
              assert.equal(saved[1]?.status, "completed");
              const response = await app.inject({
                method: "GET",
                url: `/api/v1/runs/${run.id}/attempts`,
                headers,
              });
              assert.equal(response.statusCode, 200);
              assert.equal(response.json().used, 2);
              assert.equal(response.json().attempts[1].id, saved[1]?.id);
              const denied = await app.inject({
                method: "GET",
                url: `/api/v1/runs/${run.id}/attempts`,
                headers: { cookie: "runoza_session=" + foreign.raw },
              });
              assert.equal(denied.statusCode, 404);
            },
          );
        }
      await t.test(
        "partial tool calls and later text never replay actions",
        async () => {
          for (const scenario of ["tool-limit", "after-tool", "forged"]) {
            commands = 0;
            const run = await setup(scenario, "code");
            await executeRun(db, key, run.id, runtime);
            const final = await state(run.id);
            assert.equal(final.status, "failed");
            assert.equal(commands, scenario === "after-tool" ? 1 : 0);
            assert.equal(
              calls.get(scenario),
              scenario === "tool-limit" ? 1 : 2,
            );
            assert.equal(final.recovery_count, scenario === "forged" ? 1 : 0);
            if (scenario === "forged")
              assert.equal(final.error_code, "RECOVERY_TOOL_CALL");
          }
        },
      );
      await t.test(
        "each HTTP call gets three retries without replaying an earlier command",
        async () => {
          commands = 0;
          const run = await setup("busy-after-tool", "code", 64);
          await executeRun(db, key, run.id, runtime);
          const final = await state(run.id);
          assert.equal(final.status, "completed", final.error_code ?? "");
          assert.equal(final.recovery_count, 6);
          assert.equal(calls.get("busy-after-tool"), 8);
          assert.equal(commands, 1);
        },
      );
      await t.test(
        "a hidden action echo does not trigger continuations or duplicate events",
        async () => {
          const run = await setup("echo-limit", "code", 64);
          await executeRun(db, key, run.id, runtime);
          const final = await state(run.id);
          assert.equal(final.status, "failed");
          assert.equal(final.error_code, "MODEL_HISTORY_ECHO");
          assert.equal(calls.get("echo-limit"), 1);
          assert.equal(final.recovery_count, 0);
          const history = await eventsAfter(db, run.id, 0);
          assert.equal(history.at(-1)?.content, prefix);
          assert.equal(
            history.filter((e) => e.type === "message.delta").length,
            1,
          );
          assert.ok(!JSON.stringify(history).includes(recordedActionHeader));
          assert.equal(
            (await attempts(run.id))[0]?.error_code,
            final.error_code,
          );
        },
      );
      await t.test(
        "stop a truncated continuation with zero new text",
        async () => {
          const run = await setup("stalled", "chat", 64);
          await executeRun(db, key, run.id);
          const final = await state(run.id);
          assert.equal(final.error_code, "RECOVERY_LIMIT");
          assert.equal(final.generation_calls, 2);
        },
      );
      await t.test(
        "transport attempts and continuations do not spend extra agent steps",
        async () => {
          for (const limit of [1, 64]) {
            const run = await setup("limit", "chat", limit);
            await executeRun(db, key, run.id);
            const final = await state(run.id);
            assert.equal(final.status, "failed");
            assert.equal(final.error_code, "RECOVERY_LIMIT");
            assert.equal(final.generation_calls, 3);
            const row = (
              await sql<{
                content: string;
              }>`SELECT content FROM messages WHERE id=${run.assistant_message_id}::uuid`.execute(
                db,
              )
            ).rows[0]!;
            assert.ok(row.content.startsWith(prefix));
          }
        },
      );
      await t.test(
        "cancel during backoff reserves but does not dispatch a continuation",
        async () => {
          const run = await setup("cancel");
          const work = executeRun(db, key, run.id);
          for (let i = 0; i < 100; i++) {
            if ((await state(run.id)).recovery_count) break;
            await delay(5);
          }
          const response = await app.inject({
            method: "POST",
            url: `/api/v1/runs/${run.id}/cancel`,
            headers,
          });
          assert.equal(response.statusCode, 200, response.body);
          await work;
          assert.equal((await state(run.id)).status, "cancelled");
          assert.equal(calls.get("cancel"), 1);
          assert.equal((await attempts(run.id))[1]?.status, "cancelled");
        },
      );
      await t.test("revocation between attempts stops recovery", async () => {
        const run = await setup("partial");
        afterFirst = async () => {
          await sql`DELETE FROM memberships WHERE organization_id=${org}::uuid AND user_id=${owner}::uuid`.execute(
            db,
          );
        };
        try {
          await executeRun(db, key, run.id);
          assert.equal(calls.get("partial"), 1);
          assert.equal((await state(run.id)).status, "failed");
        } finally {
          afterFirst = undefined;
          await sql`INSERT INTO memberships(organization_id,user_id,role) VALUES (${org}::uuid,${owner}::uuid,'member')`.execute(
            db,
          );
        }
      });
      await t.test(
        "default unlimited run completes 70 distinct tool steps and a final answer",
        async () => {
          const run = await setup("long-task", "code", 0);
          await executeRun(db, key, run.id, runtime);
          const result = await state(run.id);
          assert.equal(result.status, "completed", result.error_code ?? "");
          assert.equal(result.generation_calls, 71);
          assert.equal(calls.get("long-task"), 71);
          assert.equal((await attempts(run.id)).length, 71);
        },
      );
      await t.test(
        "approval wait survives the former hour timers and resumes exactly once",
        async (context) => {
          const run = await setup("approval-wait", "code", 0);
          await sql`UPDATE chat_runs SET approval_mode='ask' WHERE id=${run.id}::uuid`.execute(
            db,
          );
          const timeout = AbortSignal.timeout.bind(AbortSignal);
          context.mock.method(AbortSignal, "timeout", (ms: number) =>
            timeout(ms === 3600000 ? 1 : ms),
          );
          const before = commands;
          const execution = executeRun(db, key, run.id, runtime);
          try {
            let action: { id: string } | undefined;
            for (let n = 0; n < 200 && !action; n++) {
              action = (
                await sql<{
                  id: string;
                }>`SELECT id FROM code_actions WHERE run_id=${run.id}::uuid AND status='pending'`.execute(
                  db,
                )
              ).rows[0];
              if (!action) await delay(25);
            }
            assert.ok(action, "runtime reaches the approval gate");
            await db.transaction().execute(async (trx) => {
              await sql`UPDATE chat_runs SET generation_started_at=now()-make_interval(mins => ${defaultLimits.codeMinutes + 60}) WHERE id=${run.id}::uuid`.execute(
                trx,
              );
              await sql`UPDATE code_actions SET created_at=now()-make_interval(mins => ${defaultLimits.codeMinutes + 59}) WHERE id=${action.id}::uuid`.execute(
                trx,
              );
            });
            await delay(1300); // exercise the worker heartbeat while approval is pending
            assert.equal((await state(run.id)).status, "running");
            assert.equal(commands, before, "no execution before approval");
            await sql`UPDATE code_actions SET status='approved',decided_at=now() WHERE id=${action.id}::uuid AND status='pending'`.execute(
              db,
            );
            await execution;
            const finished = await state(run.id);
            assert.equal(
              finished.status,
              "completed",
              finished.error_code ?? "",
            );
            assert.equal(commands, before + 1);
            assert.equal(finished.generation_calls, 2);
            assert.ok(
              (await eventsAfter(db, run.id, 0)).some(
                (event) =>
                  event.type === "run.completed" &&
                  event.content.includes("Continuation."),
              ),
            );
          } finally {
            await sql`UPDATE chat_runs SET status='cancelled' WHERE id=${run.id}::uuid AND status='running'`.execute(
              db,
            );
            await execution;
            context.mock.restoreAll();
          }
        },
      );
      await t.test(
        "overlapping decisions do not multiply approval credit; metadata is not waiting",
        async () => {
          const run = await setup("summary", "code", 0);
          await sql`UPDATE chat_runs SET status='running',generation_started_at=now()-make_interval(mins => ${defaultLimits.codeMinutes + 60}) WHERE id=${run.id}::uuid`.execute(
            db,
          );
          await sql`INSERT INTO code_actions(run_id,tool,input,status,created_at,decided_at) VALUES
          (${run.id}::uuid,'execute','first','completed',now()-interval '90 minutes',now()-interval '50 minutes'),
          (${run.id}::uuid,'execute','second','denied',now()-interval '80 minutes',now()-interval '40 minutes'),
          (${run.id}::uuid,'mcp_schema','{}','completed',now()-make_interval(mins => ${defaultLimits.codeMinutes + 60}),NULL)`.execute(
            db,
          );
          const remaining = (
            await sql<{
              ms: number;
            }>`SELECT (${remainingRunTime("r")})::double precision AS ms FROM chat_runs r WHERE id=${run.id}::uuid`.execute(
              db,
            )
          ).rows[0]!.ms;
          assert.ok(
            remaining < -590000 && remaining > -610000,
            String(remaining),
          );
          await assert.rejects(
            () =>
              generationBudget(db, run.id, {
                lease: null,
                authorize: async () => {},
              }).begin({
                kind: "model",
                contextLimit: 32768,
                outputLimit: 128,
              }),
            /AGENT_TIMEOUT/,
          );
        },
      );
      await t.test(
        "active-work expiration cancels a live request with AGENT_TIMEOUT, not a provider error",
        async () => {
          const run = await setup("summary", "code", 0);
          await executeRun(db, key, run.id, {
            async run(input) {
              await sql`UPDATE chat_runs SET generation_started_at=now()-make_interval(mins => ${defaultLimits.codeMinutes + 60}) WHERE id=${run.id}::uuid`.execute(
                db,
              );
              await delay(10000, undefined, { signal: input.signal });
              assert.fail("active deadline must abort the request");
            },
          });
          const finished = await state(run.id);
          assert.equal(finished.status, "failed");
          assert.equal(finished.error_code, "AGENT_TIMEOUT");
          assert.equal(finished.model_recovery_count, 0);
        },
      );
      await t.test(
        "legacy Computer Use preload permits a fresh observation retry, actual tool dispatch prevents replay",
        async () => {
          const run = await setup("summary", "code", 8),
            lease = randomUUID();
          await sql`UPDATE chat_runs SET status='running',lease=${lease}::uuid WHERE id=${run.id}::uuid`.execute(
            db,
          );
          const budget = generationBudget(db, run.id, {
            lease,
            authorize: async () => {},
          });
          await sql`INSERT INTO code_actions(run_id,tool,input,status,output) VALUES (${run.id}::uuid,'skills_read','{"versionId":"builtin:runoza-computer"}','completed','{}')`.execute(
            db,
          );
          const attempt = {
            kind: "retry" as const,
            contextLimit: 32768,
            outputLimit: 128,
          };
          assert.equal(await budget.canRecover(), true);
          await budget.begin(attempt);
          await budget.toolSeen();
          assert.equal(await budget.canRecover(), false);
          await assert.rejects(
            () => budget.begin(attempt),
            /RECOVERY_TOOL_CALL/,
          );
          await sql`UPDATE chat_runs SET status='cancelled' WHERE id=${run.id}::uuid`.execute(
            db,
          );
        },
      );
      await t.test(
        "summaries are tracked independently from steps and share the deadline",
        async () => {
          const run = await setup("summary", "code", 1),
            lease = randomUUID();
          await sql`UPDATE chat_runs SET status='running',lease=${lease}::uuid WHERE id=${run.id}::uuid`.execute(
            db,
          );
          const options = { lease, authorize: async () => {} };
          await summaryWriter(
            { base_url: endpoint + "/v1", kind: "compatible", key: "fixture" },
            "summary",
            32768,
            {},
            generationBudget(db, run.id, options),
          )("Fixture transcript", 128, new AbortController().signal);
          assert.equal((await attempts(run.id))[0]?.kind, "summary");
          const restored = generationBudget(db, run.id, options);
          await restored.begin({
            kind: "model",
            contextLimit: 32768,
            outputLimit: 128,
          });
          assert.equal((await state(run.id)).generation_calls, 2);
          await sql`UPDATE chat_runs SET generation_started_at=now()-make_interval(mins => ${defaultLimits.codeMinutes + 60}) WHERE id=${run.id}::uuid`.execute(
            db,
          );
          await assert.rejects(
            () =>
              restored.begin({
                kind: "model",
                contextLimit: 32768,
                outputLimit: 128,
              }),
            /AGENT_TIMEOUT/,
          );
          await sql`UPDATE chat_runs SET max_agent_steps=64,recovery_count=2,generation_started_at=now() WHERE id=${run.id}::uuid`.execute(
            db,
          );
          await assert.rejects(
            () =>
              generationBudget(db, run.id, options).begin({
                kind: "continuation",
                contextLimit: 32768,
                outputLimit: 128,
              }),
            /RECOVERY_LIMIT/,
          );
          assert.equal((await state(run.id)).generation_calls, 2);
          await sql`UPDATE chat_runs SET lease=${randomUUID()}::uuid WHERE id=${run.id}::uuid`.execute(
            db,
          );
          await assert.rejects(
            () =>
              restored.begin({
                kind: "model",
                contextLimit: 32768,
                outputLimit: 128,
              }),
            /RUN_CANCELLED/,
          );
        },
      );
    } finally {
      await app.close();
      await fixture.close();
      await db.destroy();
      await root.query("DROP DATABASE " + name + " WITH (FORCE)");
      await root.end();
    }
  },
);
