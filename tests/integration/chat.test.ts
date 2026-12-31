import { chat as ruFixture } from "./ru-locales.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import Fastify from "fastify";
import { createDatabase, migrate, migrator, sql } from "@runoza/db";
import { newSession, secretBox } from "@runoza/auth";
import {
  executeRun,
  eventsAfter,
  startChatWorker,
  runEvent,
} from "@runoza/chat";
import { createJobs, migrateJobs } from "@runoza/jobs";
import { createApp } from "../../apps/server/src/app.ts";
import type { CatalogModel, ChatRun, ChatSnapshot } from "@runoza/contracts";
const url = process.env.TEST_DATABASE_URL;
if (!url) throw Error("TEST_DATABASE_URL required");
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
test("chat: owner ACL, durable runs, branching, streaming and provider controls", async (t) => {
  const root = new Pool({ connectionString: url }),
    name = "chat_" + randomUUID().replaceAll("-", "");
  await root.query(`CREATE DATABASE ${name}`);
  const uri = new URL(url);
  uri.pathname = "/" + name;
  const db = createDatabase(uri.href);
  const key = "cd".repeat(32),
    origin = "http://127.0.0.1:53019";
  let calls = 0;
  const contexts: unknown[] = [];
  const payloads: Record<string, unknown>[] = [];
  const fixture = Fastify();
  const audioRequests: Buffer[] = [];
  fixture.addContentTypeParser(
    /^multipart\/form-data/,
    { parseAs: "buffer" },
    (_req, body, done) => done(null, body),
  );
  fixture.post("/v1/audio/transcriptions", async (req) => {
    assert.equal(req.headers.authorization, "Bearer fixture-secret");
    audioRequests.push(req.body as Buffer);
    return { text: ruFixture.input };
  });
  fixture.get("/v1/models", async () => ({
    data: [
      { id: "fixture", top_provider: { max_completion_tokens: 32768 } },
      { id: "slow" },
      { id: "broken" },
    ],
  }));
  fixture.get("/local/v1/models", async () => ({
    data: [
      { id: "qwen4-35b-a3b" },
      {
        id: "Qwen/Qwen4-35B-A3B",
        description: "Local runtime configuration",
        context_length: 32768,
        max_output_tokens: 4096,
      },
    ],
  }));
  fixture.post("/v1/chat/completions", async (req, reply) => {
    calls++;
    payloads.push(req.body as Record<string, unknown>);
    const body = req.body as {
      messages: unknown[];
      model: string;
      max_tokens: number;
    };
    contexts.push(body.messages);
    // Exact limit assertions are made by the catalog scenarios below.
    if (body.model === "broken")
      return reply
        .code(503)
        .send({ error: { message: "SECRET-MUST-NOT-LEAK" } });
    reply.hijack();
    reply.raw.writeHead(200, { "content-type": "text/event-stream" });
    for (const content of ["Hello ", "**Runoza**", "!"]) {
      if (reply.raw.destroyed) return;
      reply.raw.write(
        "data: " +
          JSON.stringify({
            id: "x",
            object: "chat.completion.chunk",
            created: 1,
            model: body.model,
            choices: [
              {
                index: 0,
                delta: {
                  content,
                  reasoning_content: "Inspecting the question. ",
                },
                finish_reason: null,
              },
            ],
          }) +
          "\n\n",
      );
      await delay(body.model === "slow" ? 800 : 30);
    }
    reply.raw.end(
      "data: " +
        JSON.stringify({
          id: "x",
          object: "chat.completion.chunk",
          created: 1,
          model: body.model,
          choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
          usage: { prompt_tokens: 7, completion_tokens: 5, total_tokens: 12 },
        }) +
        "\n\ndata: [DONE]\n\n",
    );
  });
  const endpoint = await fixture.listen({ port: 0, host: "127.0.0.1" });
  const config = {
    publicOrigin: origin,
    encryptionKey: "ab".repeat(32),
    providerEncryptionKey: key,
    bootstrapToken: "bootstrap-token-with-at-least-32-characters",
    allowInsecureOidc: true,
  };
  let app = createApp(async () => {}, false, { db, config });
  let base = "";
  try {
    await migrator(db).migrateTo("003_identity");
    await migrate(db);
    await migrateJobs(uri.href);
    const org = (
      await sql<{
        id: string;
      }>`INSERT INTO organizations(name) VALUES ('test') RETURNING id`.execute(
        db,
      )
    ).rows[0]!.id;
    await sql`INSERT INTO assistant_settings(organization_id,title_mode) VALUES (${org}::uuid,'off')`.execute(
      db,
    );
    await sql`INSERT INTO feature_flags(organization_id) VALUES (${org}::uuid)`.execute(
      db,
    );
    async function actor(system: boolean, role = "member") {
      const id = (
        await sql<{
          id: string;
        }>`INSERT INTO users(email,name,system_admin) VALUES (${randomUUID() + "@example.test"},'Test',${system}) RETURNING id`.execute(
          db,
        )
      ).rows[0]!.id;
      await sql`INSERT INTO memberships(organization_id,user_id,role) VALUES (${org}::uuid,${id}::uuid,${role})`.execute(
        db,
      );
      const s = await newSession(db, id);
      return {
        id,
        headers: {
          cookie: "runoza_session=" + s.raw,
          origin,
          "x-csrf-token": s.csrf,
        },
      };
    }
    const admin = await actor(true, "org_admin"),
      alice = await actor(false),
      bob = await actor(false),
      orgAdmin = await actor(false, "org_admin");
    await app.ready();
    base = await app.listen({ host: "127.0.0.1", port: 0 });
    type Actor = typeof alice;
    async function call(
      a: Actor,
      path: string,
      method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" = "GET",
      payload?: Record<string, unknown>,
      status = 200,
    ) {
      const r = await app.inject({
        url: "/api/v1" + path,
        method,
        headers: a.headers,
        payload,
      });
      assert.equal(r.statusCode, status, r.body);
      return r.json();
    }
    let provider = "";
    let conv = "";
    let first: ChatRun;
    const send = async (
      model = "fixture",
      extra: Record<string, unknown> = {},
    ) =>
      call(alice, "/conversations/" + conv + "/runs", "POST", {
        requestId: randomUUID(),
        providerId: provider,
        model,
        content: "Hi",
        ...extra,
      }) as Promise<ChatRun>;
    await t.test(
      "system-only provider configuration, encrypted key and allowlist",
      async () => {
        const body = {
          name: "Fixture",
          kind: "compatible",
          baseUrl: endpoint + "/v1",
          apiKey: "fixture-secret",
          models: ["fixture", "slow", "broken"],
          enabled: true,
        };
        await call(orgAdmin, "/admin/providers", "POST", body, 403);
        await call(alice, "/admin/providers", "POST", body, 403);
        provider = (await call(admin, "/admin/providers", "POST", body)).id;
        const encrypted = (
          await sql<{
            secret_ciphertext: string;
          }>`SELECT secret_ciphertext FROM provider_connections WHERE id=${provider}::uuid`.execute(
            db,
          )
        ).rows[0]!.secret_ciphertext;
        assert.ok(!encrypted.includes("fixture-secret"));
        assert.equal(
          secretBox(key).open(encrypted, "provider:" + provider),
          "fixture-secret",
        );
        assert.ok(
          !JSON.stringify(await call(admin, "/admin/providers")).includes(
            "fixture-secret",
          ),
        );
        assert.equal(
          (await call(admin, "/admin/providers/" + provider + "/test", "POST"))
            .models.length,
          3,
        );
        const check = "/admin/providers/" + provider + "/test-chat";
        await call(alice, check, "POST", { model: "fixture" }, 403);
        await call(orgAdmin, check, "POST", { model: "fixture" }, 403);
        await call(admin, check, "POST", { model: "  " }, 400);
        assert.deepEqual(
          await call(admin, check, "POST", { model: "fixture" }),
          { ok: true },
        );
        assert.deepEqual(contexts.pop(), [
          { role: "user", content: "Reply with OK." },
        ]);
        assert.equal(payloads.pop()?.max_tokens, 256);
        calls--;
        assert.equal((await call(alice, "/models")).models.length, 3);
        const { apiKey: _omitted, ...unchanged } = body;
        await call(admin, "/admin/providers/" + provider, "PUT", {
          ...unchanged,
          name: "Renamed",
        });
        const retained = (
          await sql<{
            secret_ciphertext: string;
          }>`SELECT secret_ciphertext FROM provider_connections WHERE id=${provider}::uuid`.execute(
            db,
          )
        ).rows[0]!.secret_ciphertext;
        assert.equal(
          retained,
          encrypted,
          "blank edit omits key and preserves encrypted secret",
        );
        await call(
          admin,
          "/admin/providers/" + provider,
          "PUT",
          { ...unchanged, baseUrl: endpoint + "/other" },
          400,
        );
        const local = (
          await call(admin, "/admin/providers", "POST", {
            ...unchanged,
            name: "No authentication",
            models: [],
            apiKey: "",
          })
        ).id;
        const noAuth = (
          await sql<{
            secret_ciphertext: string;
          }>`SELECT secret_ciphertext FROM provider_connections WHERE id=${local}::uuid`.execute(
            db,
          )
        ).rows[0]!.secret_ciphertext;
        assert.equal(secretBox(key).open(noAuth, "provider:" + local), "");
      },
    );
    await t.test(
      "dictation uses ordered chunks scoped to the current session and rechecks the selected provider",
      async () => {
        const begin = () =>
          call(alice, "/dictation", "POST", { mime: "audio/webm" });
        await call(alice, "/dictation", "POST", { mime: "audio/webm" }, 409);
        const configure = (model: string | null, id = provider) =>
          call(admin, "/admin/assistant-settings", "PUT", {
            title_mode: "off",
            max_agent_steps: 96,
            dictation_provider_id: model ? id : null,
            dictation_model: model,
          });
        const saved = await configure("TinyASR");
        assert.equal(saved.settings.dictation_model, "TinyASR");
        assert.ok(
          saved.dictationProviders.some(
            (item: { id: string }) => item.id === provider,
          ),
        );
        assert.ok(
          !JSON.stringify(saved.dictationProviders).includes("fixture-secret"),
        );
        const part = async (
          id: string,
          index: number,
          payload: string,
          status = 200,
          actor = alice,
        ) => {
          const result = await app.inject({
            url: "/api/v1/dictation/" + id + "/" + index,
            method: "PUT",
            headers: {
              ...actor.headers,
              "content-type": "application/octet-stream",
            },
            payload: Buffer.from(payload),
          });
          assert.equal(result.statusCode, status, result.body);
        };
        const { id } = await begin();
        const path = "/dictation/" + id;
        await part(id, 0, "private", 404, bob);
        await part(id, 1, "end", 409);
        await part(id, 0, "first");
        await part(id, 0, "duplicate", 409);
        await part(id, 1, "last");
        await call(alice, path + "/finish", "POST", { chunks: 1 }, 409);
        await call(bob, path + "/finish", "POST", { chunks: 2 }, 404);
        assert.equal(audioRequests.length, 0);
        assert.deepEqual(
          await call(alice, path + "/finish", "POST", { chunks: 2 }),
          { text: ruFixture.trimmed },
        );
        assert.ok(audioRequests[0].includes("firstlast"));
        assert.ok(audioRequests[0].includes("TinyASR"));
        assert.ok(audioRequests[0].includes("dictation.webm"));
        await call(alice, path + "/finish", "POST", { chunks: 2 }, 404);
        const cancelled = await begin();
        await call(alice, "/dictation/" + cancelled.id, "DELETE");
        await part(cancelled.id, 0, "test", 404);
        const next = await begin();
        await part(next.id, 0, "hello");
        await configure("Other");
        await call(
          alice,
          "/dictation/" + next.id + "/finish",
          "POST",
          { chunks: 1 },
          409,
        );
        assert.equal(audioRequests.length, 1);
        await configure(null);
      },
    );
    await t.test(
      "create, rename, isolate even from administrators; CSRF",
      async () => {
        conv = (
          await call(alice, "/conversations", "POST", { title: "Private" })
        ).id;
        for (const who of [bob, admin]) {
          await call(who, "/conversations/" + conv, "GET", undefined, 404);
          await call(
            who,
            "/conversations/" + conv,
            "PATCH",
            { title: "No" },
            404,
          );
          await call(who, "/conversations/" + conv, "DELETE", undefined, 404);
        }
        assert.equal(
          (await call(bob, "/conversations")).conversations.length,
          0,
        );
        await call(alice, "/conversations/" + conv, "PATCH", {
          title: "Renamed",
        });
        assert.equal(
          (await call(alice, "/conversations/" + conv)).conversation.title,
          "Renamed",
        );
        const r = await app.inject({
          url: "/api/v1/conversations",
          method: "POST",
          headers: { cookie: alice.headers.cookie, origin },
          payload: { title: "No" },
        });
        assert.equal(r.statusCode, 403);
      },
    );
    await t.test(
      "idempotent send, active-run conflict and model enforcement",
      async () => {
        first = await send();
        const again = await send("fixture", {
          requestId: (
            await sql<{
              request_id: string;
            }>`SELECT request_id FROM chat_runs WHERE id=${first.id}::uuid`.execute(
              db,
            )
          ).rows[0]!.request_id,
        });
        assert.equal(again.id, first.id);
        await call(
          alice,
          "/conversations/" + conv + "/runs",
          "POST",
          {
            requestId: randomUUID(),
            providerId: provider,
            model: "fixture",
            content: "Second",
          },
          409,
        );
        await call(
          alice,
          "/conversations/" + conv + "/runs",
          "POST",
          {
            requestId: randomUUID(),
            providerId: provider,
            model: "forbidden",
            content: "Hi",
          },
          400,
        );
      },
    );
    await t.test(
      "persisted streaming and usage; one execution with duplicate delivery",
      async () => {
        const before = calls;
        await Promise.all([
          executeRun(db, key, first.id),
          executeRun(db, key, first.id),
        ]);
        assert.equal(calls, before + 1);
        const s: ChatSnapshot = await call(alice, "/conversations/" + conv);
        assert.equal(s.runs[0]!.status, "completed");
        assert.equal(
          s.messages.find((m) => m.id === first.assistant_message_id)!.content,
          "Hello **Runoza**!",
        );
        assert.equal(s.runs[0]!.usage!.totalTokens, 12);
        const events = await eventsAfter(db, first.id, 0);
        assert.ok(events.length >= 3);
        assert.equal(events.at(-1)!.status, "completed");
      },
    );
    await t.test(
      "ordered transcript matches replay and snapshot; duplicate tool and late writes are harmless",
      async () => {
        const c = await call(alice, "/conversations", "POST", {
          title: "Ordered fixture",
        });
        const run = await call(
          alice,
          "/conversations/" + c.id + "/runs",
          "POST",
          {
            requestId: randomUUID(),
            providerId: provider,
            model: "fixture",
            content: "Ordered fixture",
          },
        );
        const action = randomUUID();
        await runEvent(
          db,
          run.id,
          "reasoning.delta",
          undefined,
          undefined,
          null,
          null,
          undefined,
          "Plan",
        );
        await runEvent(
          db,
          run.id,
          "tool.created",
          undefined,
          undefined,
          null,
          null,
          undefined,
          undefined,
          action,
        );
        await runEvent(
          db,
          run.id,
          "tool.created",
          undefined,
          undefined,
          null,
          null,
          undefined,
          undefined,
          action,
        );
        await runEvent(db, run.id, "message.delta", "First");
        await runEvent(
          db,
          run.id,
          "reasoning.delta",
          undefined,
          undefined,
          null,
          null,
          undefined,
          "Plan. Verify",
        );
        await runEvent(db, run.id, "message.delta", "First. Final");
        await runEvent(db, run.id, "run.completed", undefined, "completed");
        assert.equal(
          await runEvent(db, run.id, "message.delta", "Must not appear"),
          false,
        );
        const snap = (await call(
          alice,
          "/conversations/" + c.id,
        )) as ChatSnapshot;
        const message = snap.messages.find(
          (m) => m.id === run.assistant_message_id,
        )!;
        assert.deepEqual(
          message.parts!.map((p) => p.type),
          ["thinking", "tool", "text", "thinking", "text"],
        );
        const events = await eventsAfter(db, run.id, 0);
        assert.deepEqual(events.at(-1)!.parts, message.parts);
        assert.deepEqual(
          (await eventsAfter(db, run.id, events.at(-2)!.seq))[0]!.parts,
          message.parts,
        );
        await call(bob, "/conversations/" + c.id, "GET", undefined, 404);
        await call(alice, "/conversations/" + c.id, "DELETE");
      },
    );
    await t.test("SSE cursor replay and access control", async () => {
      await call(bob, "/runs/" + first.id + "/events", "GET", undefined, 404);
      const r = await fetch(
        base + "/api/v1/runs/" + first.id + "/events?after=1",
        { headers: alice.headers },
      );
      assert.equal(r.status, 200);
      const text = await r.text();
      assert.ok(!text.includes("id: 1\n"));
      assert.match(text, /run.completed/);
      assert.match(text, /Hello/);
    });
    await t.test(
      "retry keeps original branch; edited branch excludes old tail",
      async () => {
        const retry = await send("fixture", {
          retryMessageId: first.user_message_id,
          content: undefined,
        });
        await executeRun(db, key, retry.id);
        let s: ChatSnapshot = await call(alice, "/conversations/" + conv);
        assert.equal(s.messages.length, 3);
        await call(alice, "/conversations/" + conv, "PATCH", {
          headId: first.assistant_message_id,
        });
        const edited = await send("fixture", {
          content: "Edited",
          parentId: null,
        });
        await executeRun(db, key, edited.id);
        s = await call(alice, "/conversations/" + conv);
        assert.equal(s.messages.length, 5);
        const context = contexts.at(-1) as { role: string; content: string }[];
        assert.equal(context.length, 2);
        assert.equal(context[0]?.role, "system");
        const edit = s.messages.find((m) => m.id === edited.user_message_id)!;
        assert.ok(
          context[0]!.content.includes(new Date(edit.created_at).toISOString()),
        );
        assert.deepEqual(context[1], { role: "user", content: "Edited" });
      },
    );
    await t.test(
      "cancel queued and running; foreign cancellation denied",
      async () => {
        const queued = await send();
        await call(
          bob,
          "/runs/" + queued.id + "/cancel",
          "POST",
          undefined,
          404,
        );
        await call(alice, "/runs/" + queued.id + "/cancel", "POST");
        const count = calls;
        await executeRun(db, key, queued.id);
        assert.equal(calls, count);
        const slow = await send("slow");
        const execution = executeRun(db, key, slow.id);
        await delay(150);
        await call(alice, "/runs/" + slow.id + "/cancel", "POST");
        await execution;
        const s: ChatSnapshot = await call(alice, "/conversations/" + conv);
        assert.equal(s.runs.find((r) => r.id === slow.id)!.status, "cancelled");
      },
    );
    await t.test(
      "a transient heartbeat timeout retries only the lease check and a persistent failure is not cancellation",
      async () => {
        // Sequences retain increments across failed statements. Inject the
        // PostgreSQL timeout only after the runtime has begun work.
        await sql`CREATE SEQUENCE heartbeat_attempt`.execute(db);
        await sql`CREATE FUNCTION fail_heartbeat() RETURNS trigger LANGUAGE plpgsql AS $$
          BEGIN
            IF nextval('heartbeat_attempt') <= TG_ARGV[0]::int THEN
              RAISE EXCEPTION 'fixture heartbeat timeout' USING ERRCODE = '57014';
            END IF;
            RETURN NEW;
          END $$`.execute(db);
        for (const failures of [1, 2]) {
          const r = await send();
          let starts = 0;
          let attempts = 0;
          await sql`ALTER SEQUENCE heartbeat_attempt RESTART WITH 1`.execute(
            db,
          );
          await executeRun(db, key, r.id, {
            run: async ({ signal }) => {
              starts++;
              await sql`CREATE TRIGGER heartbeat_timeout BEFORE UPDATE OF heartbeat_at ON chat_runs
                FOR EACH ROW WHEN (OLD.status = 'running' AND NEW.seq = OLD.seq)
                EXECUTE FUNCTION fail_heartbeat(${sql.lit(String(failures))})`.execute(
                db,
              );
              try {
                for (let i = 0; i < 100 && !signal.aborted; i++) {
                  const row = (
                    await sql<{
                      attempts: number;
                    }>`SELECT last_value::int AS attempts FROM heartbeat_attempt WHERE is_called`.execute(
                      db,
                    )
                  ).rows[0];
                  if ((row?.attempts ?? 0) >= 2 && failures === 1) break;
                  await delay(50);
                }
                attempts =
                  (
                    await sql<{
                      attempts: number;
                    }>`SELECT last_value::int AS attempts FROM heartbeat_attempt WHERE is_called`.execute(
                      db,
                    )
                  ).rows[0]?.attempts ?? 0;
              } finally {
                await sql`DROP TRIGGER heartbeat_timeout ON chat_runs`.execute(
                  db,
                );
              }
            },
          });
          const s: ChatSnapshot = await call(alice, "/conversations/" + conv);
          const outcome = s.runs.find((x) => x.id === r.id)!;
          assert.equal(starts, 1);
          assert.equal(attempts, 2);
          assert.equal(outcome.status, failures === 1 ? "completed" : "failed");
          assert.equal(
            outcome.error_code,
            failures === 1 ? null : "RUN_CHECK_FAILED",
          );
        }
      },
    );
    await t.test(
      "lease checks recover if the pool fails before sending SQL",
      async () => {
        const r = await send();
        let unavailable = false,
          attempts = 0,
          starts = 0;
        const flaky = db.withPlugin({
          transformQuery({ node }) {
            if (unavailable) {
              // pg-pool can fail before receiving any SQLSTATE from PostgreSQL.
              unavailable = false;
              attempts++;
              throw new Error("pool unavailable");
            }
            return node;
          },
          async transformResult({ result }) {
            return result;
          },
        });
        await executeRun(flaky, key, r.id, {
          run: async ({ takeInputs, onText }) => {
            starts++;
            unavailable = true;
            await takeInputs!();
            await onText("Recovered");
          },
        });
        const events = await eventsAfter(db, r.id, 0);
        assert.equal(attempts, 1);
        assert.equal(starts, 1);
        assert.equal(events.at(-1)?.type, "run.completed");
        assert.equal(events.at(-1)?.content, "Recovered");
      },
    );
    await t.test(
      "stream snapshots coalesce and preserve text, reasoning, tool order and the tail",
      async (t) => {
        const r = await send();
        const tool = randomUUID();
        const text = "a".repeat(12000);
        const started = Date.now();
        await executeRun(db, key, r.id, {
          run: async ({ onThinking, onText, onTool, onTurnEnd }) => {
            for (let i = 1; i <= text.length; i++)
              await onText(text.slice(0, i));
            await onThinking!("one");
            await onThinking!("one two");
            await onTool!(tool);
            await onText(text + " end");
            await onTurnEnd!();
            await onThinking!("one two three");
            await onText(text + " end.");
          },
        });
        const events = await eventsAfter(db, r.id, 0);
        t.diagnostic(
          `Recorded ${events.length} events for ${text.length} incoming fragments and channel changes`,
        );
        assert.ok(
          events.length <= 16 + Math.ceil((Date.now() - started) / 100),
        );
        const last = events.at(-1)!;
        assert.equal(last.type, "run.completed");
        assert.equal(last.content, text + " end.");
        assert.equal(last.reasoning, "one two three");
        assert.deepEqual(
          last.parts?.map((p) => (p.type === "tool" ? p.actionId : p.text)),
          [text, "one two", tool, " end", " three", "."],
        );
        const created = events.find((x) => x.type === "tool.created")!;
        assert.equal(created.content, text);
        assert.equal(created.reasoning, "one two");
      },
    );
    await t.test(
      "provider failure is stable and does not expose provider payload",
      async () => {
        const r = await send("broken");
        await executeRun(db, key, r.id);
        const s = await call(alice, "/conversations/" + conv);
        assert.equal(
          s.runs.find((x: ChatRun) => x.id === r.id).status,
          "failed",
        );
        assert.ok(!JSON.stringify(s).includes("SECRET-MUST-NOT-LEAK"));
      },
    );
    await t.test(
      "API restart and disconnected subscriber do not cancel generation",
      async () => {
        const r = await send("slow");
        const execution = executeRun(db, key, r.id);
        const abort = new AbortController();
        const response = await fetch(
          base + "/api/v1/runs/" + r.id + "/events",
          { headers: alice.headers, signal: abort.signal },
        );
        await response.body!.getReader().read();
        abort.abort();
        await app.close();
        app = createApp(async () => {}, false, { db, config });
        base = await app.listen({ port: 0, host: "127.0.0.1" });
        await execution;
        const s: ChatSnapshot = await call(alice, "/conversations/" + conv);
        assert.equal(s.runs.find((x) => x.id === r.id)!.status, "completed");
        assert.equal(
          s.messages.filter((x) => x.id === r.assistant_message_id).length,
          1,
        );
      },
    );
    await t.test(
      "durable dispatch through pg-boss; stale running job is not regenerated",
      async () => {
        const r = await send();
        const boss = createJobs(uri.href);
        await boss.start();
        const stop = await startChatWorker(db, boss, key);
        try {
          for (let i = 0; i < 80; i++) {
            const row = (
              await sql<{
                status: string;
              }>`SELECT status FROM chat_runs WHERE id=${r.id}::uuid`.execute(
                db,
              )
            ).rows[0]!;
            if (row.status === "completed") break;
            await delay(200);
          }
          assert.equal(
            (
              await sql<{
                status: string;
              }>`SELECT status FROM chat_runs WHERE id=${r.id}::uuid`.execute(
                db,
              )
            ).rows[0]!.status,
            "completed",
          );
          const stale = await send();
          await sql`UPDATE chat_runs SET status='running',heartbeat_at=now()-interval '2 minutes' WHERE id=${stale.id}::uuid`.execute(
            db,
          );
          const count = calls;
          // A sweep may need more than one interval when the DB is remote or busy.
          // Observe its durable result instead of racing a fixed 1.4-second sleep.
          for (let i = 0; i < 50; i++) {
            const row = (
              await sql<{
                error_code: string | null;
              }>`SELECT error_code FROM chat_runs WHERE id=${stale.id}::uuid`.execute(
                db,
              )
            ).rows[0]!;
            if (row.error_code) break;
            await delay(200);
          }
          assert.equal(
            (
              await sql<{
                error_code: string;
              }>`SELECT error_code FROM chat_runs WHERE id=${stale.id}::uuid`.execute(
                db,
              )
            ).rows[0]!.error_code,
            "WORKER_INTERRUPTED",
          );
          assert.equal(calls, count);
        } finally {
          stop();
          await boss.stop();
        }
      },
    );
    await t.test(
      "feature disabled prevents new and queued generation",
      async () => {
        const r = await send();
        await sql`UPDATE feature_flags SET flags='{"chat":false}'::jsonb WHERE organization_id=${org}::uuid`.execute(
          db,
        );
        await call(alice, "/models", "GET", undefined, 403);
        const count = calls;
        await executeRun(db, key, r.id);
        assert.equal(calls, count);
        await sql`UPDATE feature_flags SET flags='{"chat":true}'::jsonb WHERE organization_id=${org}::uuid`.execute(
          db,
        );
      },
    );
    await t.test(
      "delete removes messages, runs and replay events",
      async () => {
        await call(alice, "/conversations/" + conv, "DELETE");
        await call(alice, "/conversations/" + conv, "GET", undefined, 404);
        assert.equal(
          (
            await sql`SELECT id FROM chat_runs WHERE conversation_id=${conv}::uuid`.execute(
              db,
            )
          ).rows.length,
          0,
        );
        assert.equal((await eventsAfter(db, first.id, 0)).length, 0);
      },
    );
    await t.test(
      "large pinned catalogs share the model token budget and reserve output",
      async () => {
        await sql`UPDATE feature_flags SET flags=flags || '{"mcp":true}'::jsonb WHERE organization_id=${org}::uuid`.execute(
          db,
        );
        const tools = Array.from({ length: 77 }, (_, i) => ({
          name: "tool_" + i,
          description: "Find devices and read their states. ".repeat(60),
          inputSchema: {
            type: "object",
            properties: { entity_id: { type: "string" } },
          },
        }));
        assert.ok(JSON.stringify(tools).length > 120000);
        const m = await call(alice, "/mcp/install", "POST", {
          name: "Large catalog",
          transport: "http",
          endpoint: "https://mcp.example.test/mcp",
          visibility: "personal",
          allowedTools: tools.map((t) => t.name),
        });
        await sql`INSERT INTO mcp_tool_catalog(connection_id,owner_id,catalog) VALUES (${m.id}::uuid,${alice.id}::uuid,${JSON.stringify(tools)}::jsonb)`.execute(
          db,
        );
        await sql`UPDATE extension_bindings SET pinned=true WHERE resource_id=${m.id}::uuid`.execute(
          db,
        );
        await call(admin, "/admin/models/settings", "PUT", {
          providerId: provider,
          id: "fixture",
          override: {
            contextLength: 256000,
            maxOutputTokens: 8192,
            reasoning: null,
          },
        });
        const c = await call(alice, "/conversations", "POST", {
          title: "Large pinned catalog",
        });
        const payload = {
          requestId: randomUUID(),
          providerId: provider,
          model: "fixture",
          content: "Inspect available devices",
        };
        const r = await call(
          alice,
          "/conversations/" + c.id + "/runs",
          "POST",
          payload,
        );
        assert.equal(r.context_limit, 256000);
        let runtimeChecked = false;
        await executeRun(db, key, r.id, {
          run: async (input) => {
            assert.equal(input.contextLimit, 256000);
            assert.equal(input.reasoning?.max_tokens, 8192);
            assert.ok(input.instructions.length > 120000);
            runtimeChecked = true;
          },
        });
        assert.equal(runtimeChecked, true);
        await call(admin, "/admin/models/settings", "PUT", {
          providerId: provider,
          id: "fixture",
          override: {
            contextLength: 16384,
            maxOutputTokens: 8192,
            reasoning: null,
          },
        });
        const rejected = await call(
          alice,
          "/conversations/" + c.id + "/runs",
          "POST",
          { ...payload, requestId: randomUUID() },
          400,
        );
        assert.equal(rejected.code, "EXTENSION_CONTEXT_LIMIT");
        assert.equal(rejected.details.contextTokens, 16384);
        assert.equal(rejected.details.outputTokens, 8192);
        assert.ok(rejected.details.inputTokens > rejected.details.inputBudget);
        await sql`DELETE FROM mcp_connections WHERE id=${m.id}::uuid`.execute(
          db,
        );
        await call(alice, "/conversations/" + c.id, "DELETE");
        await call(admin, "/admin/models/settings", "PUT", {
          providerId: provider,
          id: "fixture",
          override: {},
        });
      },
    );
    await t.test(
      "catalog preserves choices and overrides; reasoning reaches provider",
      async () => {
        await call(alice, "/admin/models", "GET", undefined, 403);
        const list = await call(admin, "/admin/models");
        assert.ok(list.models.some((m: { id: string }) => m.id === "fixture"));
        await call(admin, "/admin/models/settings", "PUT", {
          providerId: provider,
          id: "fixture",
          override: {
            group: "Testing",
            maxOutputTokens: 16384,
            reasoning: {
              transport: "reasoning_effort",
              levels: ["low", "high"],
              defaultLevel: "low",
            },
          },
        });
        await call(admin, "/admin/models", "PATCH", {
          models: [{ providerId: provider, id: "broken" }],
          enabled: false,
        });
        await call(admin, "/admin/providers/" + provider + "/catalog", "POST");
        const refreshed = await call(admin, "/admin/models");
        assert.equal(
          refreshed.models.find(
            (m: { id: string; providerId: string }) =>
              m.id === "broken" && m.providerId === provider,
          ).enabled,
          false,
        );
        assert.equal(
          refreshed.models.find(
            (m: { id: string; providerId: string }) =>
              m.id === "fixture" && m.providerId === provider,
          ).reasoningSource,
          "manual",
        );
        const c = await call(alice, "/conversations", "POST", {
          title: "Reasoning",
        });
        await call(
          alice,
          "/conversations/" + c.id + "/runs",
          "POST",
          {
            requestId: randomUUID(),
            providerId: provider,
            model: "fixture",
            content: "Test",
            reasoning: "none",
          },
          400,
        );
        const run = await call(
          alice,
          "/conversations/" + c.id + "/runs",
          "POST",
          {
            requestId: randomUUID(),
            providerId: provider,
            model: "fixture",
            content: "Test",
            reasoning: "high",
          },
        );
        // Editing the model after enqueue must not alter the queued request.
        await call(admin, "/admin/models/settings", "PUT", {
          providerId: provider,
          id: "fixture",
          override: { reasoning: null },
        });
        await executeRun(db, key, run.id);
        assert.equal(payloads.at(-1)?.reasoning_effort, "high");
        assert.equal(payloads.at(-1)?.max_tokens, 16384);
        const refreshedModel = (await call(admin, "/admin/models")).models.find(
          (m: { id: string }) => m.id === "fixture",
        );
        assert.equal(refreshedModel.metadata.maxOutputTokens, 32768);
        assert.equal(refreshedModel.maxOutputTokens, 32768);
        const autoRun = await call(
          alice,
          "/conversations/" + c.id + "/runs",
          "POST",
          {
            requestId: randomUUID(),
            providerId: provider,
            model: "fixture",
            content: "Catalog limit",
          },
        );
        await executeRun(db, key, autoRun.id);
        assert.equal(payloads.at(-1)?.max_tokens, 32768);
        const unknownRun = await call(
          alice,
          "/conversations/" + c.id + "/runs",
          "POST",
          {
            requestId: randomUUID(),
            providerId: provider,
            model: "slow",
            content: "Unknown limit",
          },
        );
        await executeRun(db, key, unknownRun.id);
        assert.equal(payloads.at(-1)?.max_tokens, undefined);
        assert.equal(
          Object.hasOwn(payloads.at(-1)!, "max_completion_tokens"),
          false,
        );
        for (const value of [0, -1, 1.5])
          await call(
            admin,
            "/admin/models/settings",
            "PUT",
            {
              providerId: provider,
              id: "fixture",
              override: { maxOutputTokens: value },
            },
            400,
          );
      },
    );
    await t.test(
      "assistant settings, generated titles, reasoning, dismissals and separate branches",
      async () => {
        await call(alice, "/admin/assistant-settings", "GET", undefined, 403);
        const setting = await call(admin, "/admin/assistant-settings", "PUT", {
          title_mode: "manual",
          title_provider_id: provider,
          title_model: "fixture",
          max_agent_steps: 96,
        });
        assert.equal(setting.selected.id, "fixture");
        await call(admin, "/admin/assistant-settings", "PUT", setting.settings);
        const c = await call(alice, "/conversations", "POST", {
          title: "Question excerpt",
        });
        const run = await call(
          alice,
          "/conversations/" + c.id + "/runs",
          "POST",
          {
            requestId: randomUUID(),
            providerId: provider,
            model: "fixture",
            content: "A question about cities",
          },
        );
        await executeRun(db, key, run.id);
        const snap = await call(alice, "/conversations/" + c.id);
        assert.equal(snap.conversation.title, "Hello **Runoza**!");
        assert.equal(snap.runs[0].max_agent_steps, 96);
        assert.match(
          snap.messages.find((m: { role: string }) => m.role === "assistant")
            .reasoning,
          /Inspecting/,
        );
        const fork = await call(
          alice,
          "/conversations/" + c.id + "/fork",
          "POST",
          { messageId: run.assistant_message_id },
        );
        const forkSnap = await call(alice, "/conversations/" + fork.id);
        assert.equal(forkSnap.messages.length, 2);
        const userFork = await call(
          alice,
          "/conversations/" + c.id + "/fork",
          "POST",
          { messageId: run.user_message_id },
        );
        assert.equal(userFork.draft, "A question about cities");
        assert.equal(
          (await call(alice, "/conversations/" + userFork.id)).messages.length,
          0,
        );
        assert.equal(
          forkSnap.messages.find(
            (m: { role: string }) => m.role === "assistant",
          ).reasoning,
          snap.messages.find((m: { role: string }) => m.role === "assistant")
            .reasoning,
        );
        assert.notEqual(forkSnap.messages[1].id, snap.messages[1].id);
        await call(
          bob,
          "/conversations/" + c.id + "/fork",
          "POST",
          { messageId: run.assistant_message_id },
          404,
        );
        await sql`UPDATE chat_runs SET error_code='OUTPUT_TRUNCATED' WHERE id=${run.id}::uuid`.execute(
          db,
        );
        await call(alice, "/runs/" + run.id + "/dismiss-error", "POST");
        assert.equal(
          (await call(alice, "/conversations/" + c.id)).runs[0].dismissed,
          true,
        );
        await call(
          bob,
          "/runs/" + run.id + "/dismiss-error",
          "POST",
          undefined,
          404,
        );
        await call(admin, "/admin/assistant-settings", "PUT", {
          title_mode: "auto",
          max_agent_steps: 64,
        });
        assert.ok((await call(admin, "/admin/assistant-settings")).selected);
        await call(
          admin,
          "/admin/assistant-settings",
          "PUT",
          { title_mode: "off", max_agent_steps: -1 },
          400,
        );
        await call(admin, "/admin/assistant-settings", "PUT", {
          title_mode: "off",
          max_agent_steps: 0,
        });
        assert.equal(
          (await call(admin, "/admin/assistant-settings")).settings
            .max_agent_steps,
          0,
        );
      },
    );
    await t.test(
      "local Qwen4 IDs share catalog facts and retain serving limits",
      async () => {
        const shortId = "qwen4-35b-a3b";
        const longId = "Qwen/Qwen4-35B-A3B";
        const local = await call(admin, "/admin/providers", "POST", {
          name: "Local models",
          kind: "compatible",
          baseUrl: endpoint + "/local/v1",
          models: [shortId, longId],
          enabled: true,
        });
        assert.equal(local.catalog.count, 2);
        const list = async () => {
          const { models } = await call(admin, "/admin/models");
          return models.filter(
            (m: CatalogModel) => m.providerId === local.id,
          ) as CatalogModel[];
        };
        const models = await list();
        const first = models.find((m) => m.id === shortId);
        const last = models.find((m) => m.id === longId);
        assert.ok(first && last);
        assert.equal(first.name, last.name);
        assert.deepEqual(first.metadata.reference, last.metadata.reference);
        assert.ok(first.metadata.reference?.description);
        assert.ok(first.metadata.reference.contextLength);
        assert.equal(first.metadata.reference.cost, undefined);
        assert.equal(first.metadata.contextLength, undefined);
        assert.equal(first.maxOutputTokens, undefined);
        assert.equal(first.reasoning, null);
        assert.equal(last.metadata.contextLength, 32768);
        assert.equal(last.maxOutputTokens, 4096);
        assert.equal(last.metadata.description, "Local runtime configuration");
        await call(admin, "/admin/models/settings", "PUT", {
          providerId: local.id,
          id: longId,
          override: { contextLength: 16384, maxOutputTokens: 2048 },
        });
        await call(admin, "/admin/providers/" + local.id + "/catalog", "POST");
        const updated = (await list()).find((m) => m.id === longId);
        assert.equal(updated?.override.contextLength, 16384);
        assert.equal(updated.maxOutputTokens, 2048);
        assert.equal(updated.metadata.contextLength, 32768);
        const choices = (await call(alice, "/models")).models;
        for (const [model, limit] of [
          [shortId, first.metadata.reference.contextLength],
          [longId, 16384],
        ] as const) {
          assert.equal(
            choices.find((choice: { id: string }) => choice.id === model)
              .contextLength,
            limit,
          );
          const chat = await call(alice, "/conversations", "POST", {
            title: "Context limits",
          });
          const run = await call(
            alice,
            "/conversations/" + chat.id + "/runs",
            "POST",
            {
              requestId: randomUUID(),
              providerId: local.id,
              model,
              content: "Hi",
            },
          );
          assert.equal(run.context_limit, limit);
          await call(alice, "/runs/" + run.id + "/cancel", "POST");
        }
      },
    );
  } finally {
    await app.close();
    await fixture.close();
    await db.destroy();
    await root.query(`DROP DATABASE ${name} WITH (FORCE)`);
    await root.end();
  }
});
