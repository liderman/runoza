import { search as ruFixture } from "./ru-locales.ts";
import { checkToolDescriptions } from "../tool-contract.ts";
import { decode } from "@toon-format/toon";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import Fastify from "fastify";
import { sql, createDatabase, migrate, assertSchema } from "@runoza/db";
import { newSession, secretBox } from "@runoza/auth";
import { executeRun } from "@runoza/chat";
import { PiAgentRuntime } from "@runoza/agent";
import type { StorageService } from "@runoza/storage";
import { createApp } from "../../apps/server/src/app.ts";
import { searchTools } from "../../packages/agent/src/search-tools.ts";

test("search settings, organization scope, actual agent calls and revocation", async (t) => {
  const uri = new URL(process.env.TEST_DATABASE_URL!),
    root = new Pool({ connectionString: uri.href });
  const name = "search_" + randomUUID().replaceAll("-", "");
  await root.query("CREATE DATABASE " + name);
  uri.pathname = "/" + name;
  const db = createDatabase(uri.href),
    key = "ec".repeat(32),
    origin = "http://localhost:53021",
    org = randomUUID(),
    provider = randomUUID();
  const app = createApp(async () => {}, false, {
    db,
    config: {
      publicOrigin: origin,
      encryptionKey: key,
      providerEncryptionKey: key,
      bootstrapToken: "x".repeat(32),
      allowInsecureOidc: false,
    },
  });
  const model = Fastify();
  try {
    await migrate(db);
    await assertSchema(db);
    const calls: string[] = [];
    const real = globalThis.fetch;
    const secret = "synthetic-" + randomUUID();
    t.mock.method(
      globalThis,
      "fetch",
      async (...args: Parameters<typeof fetch>) => {
        if (!String(args[0]).startsWith("https://api.exa.ai/"))
          return real(...args);
        const options = args[1]!;
        assert.equal(new Headers(options.headers).get("x-api-key"), secret);
        calls.push(String(args[0]));
        return Response.json({
          results: [
            {
              url: "https://exa.ai/docs",
              title: "Exa",
              text: "Full document",
              highlights: ["Excerpt"],
            },
          ],
        });
      },
    );
    let round = 0;
    let sourceId: string | undefined;
    let skipSearch = false;
    model.post("/v1/chat/completions", async (req, reply) => {
      const body = req.body as {
        tool_choice?: { function: { name: string } };
        tools: { function: { name: string } }[];
        messages: { role: string; content: string }[];
      };
      checkToolDescriptions(body.tools);
      assert.ok(!JSON.stringify(body).includes(secret));
      assert.ok(body.tools.some((x) => x.function.name === "web_search"));
      const turn = round++ - 1;
      assert.match(
        body.messages.at(-1)!.content,
        /Runóza clock: today is \d{4}-\d{2}-\d{2}, current time \d{2}:\d{2}:\d{2} \(Europe\/Moscow\)/,
      );
      if (turn <= 0 || skipSearch)
        assert.deepEqual(
          body.tools.map((t) => t.function.name),
          ["web_search"],
        );
      else assert.ok(body.tools.some((t) => t.function.name === "web_read"));
      if (turn === 0 || turn === 4)
        assert.equal(body.tool_choice?.function.name, "web_search");
      const last = body.messages
        .slice()
        .reverse()
        .find((m) => m.role !== "system")!.content;
      if (turn === 1) {
        const search = decode(last) as { results: { sourceId: string }[] };
        sourceId = search.results[0]!.sourceId;
        assert.match(sourceId, /^[a-f0-9-]{36}$/);
      }
      const args =
        turn === 0
          ? { query: "Exa documentation" }
          : turn === 1
            ? { sourceId }
            : null;
      if (turn === 2) assert.match(last, /Full document/);
      const delta = args
        ? {
            tool_calls: [
              {
                index: 0,
                id: "search_" + turn,
                type: "function",
                function: {
                  name: turn === 0 ? "web_search" : "web_read",
                  arguments: JSON.stringify(args),
                },
              },
            ],
          }
        : {
            content:
              turn < 0 || skipSearch
                ? "This date is in the future."
                : "Found [Exa](https://exa.ai/docs)",
          };
      const chunk = (delta: object, finish_reason: string | null) =>
        "data: " +
        JSON.stringify({
          id: "test",
          object: "chat.completion.chunk",
          model: "fixture",
          choices: [{ index: 0, delta, finish_reason }],
        }) +
        "\n\n";
      return reply
        .type("text/event-stream")
        .send(
          chunk(delta, null) +
            chunk({}, args ? "tool_calls" : "stop") +
            "data: [DONE]\n\n",
        );
    });
    const url = await model.listen({ host: "127.0.0.1", port: 0 });
    async function actor(system: boolean, organization = org) {
      const id = randomUUID();
      await sql`INSERT INTO organizations(id,name) VALUES (${organization},${organization}) ON CONFLICT DO NOTHING`.execute(
        db,
      );
      await sql`INSERT INTO users(id,email,name,system_admin) VALUES (${id},${id + "@example.test"},'Test',${system})`.execute(
        db,
      );
      await sql`INSERT INTO memberships(user_id,organization_id,role) VALUES (${id},${organization},'org_admin')`.execute(
        db,
      );
      const session = await newSession(db, id);
      return {
        id,
        headers: {
          origin,
          cookie: "runoza_session=" + session.raw,
          "x-csrf-token": session.csrf,
        },
      };
    }
    const admin = await actor(true),
      client = await actor(false),
      other = await actor(true, randomUUID());
    const path = "/admin/search-providers";
    async function call(
      url = path,
      method: "POST" | "GET" | "PUT" | "DELETE" = "GET",
      payload?: object,
      user = admin,
      status = 200,
    ) {
      const response = await app.inject({
        url: "/api/v1" + url,
        method,
        headers: user.headers,
        payload,
      });
      assert.ok(!response.body.includes(secret));
      assert.equal(response.statusCode, status, response.body);
      return response.json();
    }
    const tools = () =>
      searchTools(
        db,
        org,
        randomUUID(),
        client.id,
        key,
        "Look up Exa",
        new AbortController().signal,
        async () => {},
      );
    assert.equal((await tools()).length, 0);
    await call(path, "GET", undefined, client, 403);
    const draft = { name: "Exa", kind: "exa", preferred: true, enabled: true };
    await call(path, "POST", draft, admin, 400);
    await call(path, "POST", { ...draft, apiKey: secret }, client, 403);
    const { id } = await call(path, "POST", { ...draft, apiKey: secret });
    assert.deepEqual((await call()).providers, [{ id, ...draft }]);
    assert.equal(
      (await call(path, "GET", undefined, other)).providers.length,
      0,
    );
    await call(path + "/test", "POST", { id, kind: "exa" }, other, 404);
    await call(path + "/test", "POST", { id, kind: "exa" });
    const cipher = (
      await sql<{
        secret_ciphertext: string;
      }>`SELECT secret_ciphertext FROM search_providers WHERE id=${id}`.execute(
        db,
      )
    ).rows[0]!.secret_ciphertext;
    assert.ok(!cipher.includes(secret));
    assert.equal(secretBox(key).open(cipher, "search:" + id), secret);
    const second = await call(path, "POST", {
      ...draft,
      name: "Backup",
      apiKey: secret,
    });
    assert.equal((await call()).providers[0].id, second.id);
    assert.equal((await tools()).length, 2);
    await call(path + "/" + second.id, "DELETE");
    assert.ok((await call()).providers[0].preferred);
    await sql`INSERT INTO feature_flags(organization_id,flags) VALUES (${org},'{"chat":true,"code":true}')`.execute(
      db,
    );
    await sql`INSERT INTO assistant_settings(organization_id,title_mode) VALUES (${org},'off')`.execute(
      db,
    );
    await sql`INSERT INTO provider_connections(id,organization_id,name,kind,base_url,secret_ciphertext,models) VALUES (${provider},${org},'Fixture','compatible',${url + "/v1"},${secretBox(key).seal("fixture", "provider:" + provider)},'["fixture"]')`.execute(
      db,
    );
    await sql`INSERT INTO provider_models(provider_id,id,enabled) VALUES (${provider},'fixture',true)`.execute(
      db,
    );
    const chat = await call(
      "/conversations",
      "POST",
      { title: "Search" },
      client,
    );
    const params = {
      timeZone: "Europe/Moscow",
      mode: "code",
      content: ruFixture.events,
      providerId: provider,
      model: "fixture",
    };
    await call(
      "/conversations/" + chat.id + "/runs",
      "POST",
      { ...params, timeZone: "Nowhere/Unknown", requestId: randomUUID() },
      client,
      400,
    );
    const run = await call(
      "/conversations/" + chat.id + "/runs",
      "POST",
      {
        requestId: randomUUID(),
        ...params,
      },
      client,
    );
    const execute = (id: string) =>
      executeRun(
        db,
        key,
        id,
        new PiAgentRuntime(
          db,
          {
            async acquire() {
              throw Error("workspace not expected");
            },
            async sweep() {},
          },
          {} as StorageService,
          key,
        ),
      );
    await execute(run.id);
    const actions = (
      await sql<{
        tool: string;
        status: string;
        output: string;
      }>`SELECT tool,status,output FROM code_actions WHERE run_id=${run.id} ORDER BY created_at`.execute(
        db,
      )
    ).rows;
    assert.ok(!JSON.stringify(actions).includes(secret));
    assert.deepEqual(
      actions.map((a) => [a.tool, a.status]),
      [
        ["web_search", "completed"],
        ["web_read", "completed"],
      ],
    );
    assert.equal(round, 4);
    assert.equal(sourceId, JSON.parse(actions[0]!.output).results[0].sourceId);
    const result = async (id: string) =>
      (
        await sql<{
          status: string;
          error_code: string | null;
          content: string;
        }>`select r.status,r.error_code,m.content from chat_runs r join messages m on m.id=r.assistant_message_id where r.id=${id}`.execute(
          db,
        )
      ).rows[0]!;
    assert.equal(
      (await result(run.id)).content,
      "Found [Exa](https://exa.ai/docs)",
    );
    skipSearch = true;
    const followup = await call(
      "/conversations/" + chat.id + "/runs",
      "POST",
      {
        ...params,
        mode: "chat",
        requestId: randomUUID(),
        content: ruFixture.searchOnline,
      },
      client,
    );
    await execute(followup.id);
    assert.equal(round, 6);
    const failed = await result(followup.id);
    assert.equal(failed.error_code, "SEARCH_TOOL_REQUIRED");
    assert.doesNotMatch(failed.content, /in the future/);
    const current = await tools();
    const unknown = await current[1]!.execute("read", { sourceId });
    assert.ok(unknown.isError);
    await call(path + "/" + id, "PUT", {
      ...draft,
      enabled: false,
      preferred: false,
    });
    assert.ok(
      (await current[0]!.execute("try", { query: "Exa documentation" }))
        .isError,
    );
    assert.equal((await tools()).length, 0);
    assert.deepEqual(calls, [
      "https://api.exa.ai/search",
      "https://api.exa.ai/search",
      "https://api.exa.ai/contents",
    ]);
  } finally {
    await model.close();
    await app.close();
    await db.destroy();
    await root.query("DROP DATABASE " + name + " WITH (FORCE)");
    await root.end();
  }
});
