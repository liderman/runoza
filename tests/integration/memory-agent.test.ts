import { checkToolDescriptions } from "../tool-contract.ts";
import { checkSystemMessages } from "../tool-contract.ts";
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
test("main agent receives scoped memory, retrieves evidence as TOON and drops the menu when off", async () => {
  const uri = new URL(process.env.TEST_DATABASE_URL!),
    root = new Pool({ connectionString: uri.href });
  const name = "memo_" + randomUUID().replaceAll("-", "");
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

    const observed: {
      tools: { function: { name: string } }[];
      messages: { role: string; content: string }[];
    }[] = [];
    model.post("/v1/chat/completions", async (req, reply) => {
      const body = req.body as (typeof observed)[number];
      observed.push(body);
      const args =
        observed.length === 1
          ? { query: "examples", purpose: "Read preference" }
          : null;
      const delta = args
        ? {
            tool_calls: [
              {
                index: 0,
                id: "lookup",
                type: "function",
                function: {
                  name: "memory_search",
                  arguments: JSON.stringify(args),
                },
              },
            ],
          }
        : { content: "Complete" };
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

    const admin = await actor(true);
    async function call(
      url: string,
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

      assert.equal(response.statusCode, status, response.body);
      return response.json();
    }
    await sql`INSERT INTO feature_flags(organization_id,flags) VALUES (${org},'{"chat":true,"code":true,"memory":true}')`.execute(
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

    await call("/memory", "POST", {
      action: "save",
      input: { text: "Use tabs for examples", pinned: true },
    });
    for (const memoryMode of ["read", "off"]) {
      const chat = await call("/conversations", "POST", { title: "Memory" });
      const run = await call("/conversations/" + chat.id + "/runs", "POST", {
        requestId: randomUUID(),
        memoryMode,
        mode: "chat",
        content: "Find preferences",
        model: "fixture",
        providerId: provider,
      });
      await execute(run.id);
      const state = (
        await sql<{
          status: string;
          error_code: string;
          memory_mode: string;
        }>`select status,error_code,memory_mode from chat_runs where id=${run.id}`.execute(
          db,
        )
      ).rows[0];
      assert.equal(state.memory_mode, memoryMode);
      assert.equal(
        state.status,
        "completed",
        state.error_code ?? "unexpected run status",
      );
    }
    assert.equal(observed.length, 3);
    for (const body of observed) {
      checkSystemMessages(body);
      checkToolDescriptions(body.tools ?? []);
    }
    const names = observed[0].tools.map((t) => t.function.name);
    assert(names.includes("memory_search"));
    assert(!names.includes("memory_save"));
    assert.match(JSON.stringify(observed[0].messages), /Use tabs/);
    const answer = observed[1].messages.find((m) => m.role === "tool")!;
    assert.match(answer.content, /Use tabs/);
    assert.doesNotMatch(answer.content, /^\s*\{/);
    assert.doesNotMatch(
      JSON.stringify(observed[2]),
      /Use tabs|memory_search|memory_save|Saved context/,
    );
    const logs =
      await sql`SELECT input,output FROM code_actions WHERE tool='memory_search'`.execute(
        db,
      );
    assert.equal(logs.rows.length, 1);
    assert.doesNotMatch(JSON.stringify(logs.rows), /examples|Read preference/);
  } finally {
    await model.close();
    await app.close();
    await db.destroy();
    await root.query("DROP DATABASE " + name);
    await root.end();
  }
});
