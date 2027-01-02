import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { Pool } from "pg";
import { createDatabase, sql, migrate } from "@runoza/db";
import { secretBox, newSession } from "@runoza/auth";
import {
  memoryTick,
  memorySettings,
  memorySpace,
  searchMemory,
  indexMemory,
} from "@runoza/resources";
import { createApp } from "../../apps/server/src/app.ts";
import { memoryMenu } from "../../packages/agent/src/memory.ts";

test("isolated memory API, main agent tools, worker leases, hybrid generations and privacy", async () => {
  const uri = new URL(process.env.TEST_DATABASE_URL!),
    root = new Pool({ connectionString: uri.href });
  const name = "memory_" + randomUUID().replaceAll("-", "");
  await root.query("CREATE DATABASE " + name);
  uri.pathname = "/" + name;
  const db = createDatabase(uri.href),
    key = "ec".repeat(32),
    origin = "http://localhost:53021";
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
  const calls: string[] = [];
  const provider = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    calls.push(body.model);
    const data = body.input?.map((_: string, index: number) => ({
      index,
      embedding: body.model === "small" ? [0, 1] : [1, 2, 0],
    }));
    const changes = [
      {
        op: "ADD",
        text: "Use concise answers",
        quote: "Keep it short",
        kind: "preference",
      },
    ];
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify(
        data
          ? { data }
          : {
              choices: [{ message: { content: JSON.stringify({ changes }) } }],
            },
      ),
    );
  });
  await new Promise<void>((resolve) =>
    provider.listen(0, "127.0.0.1", resolve),
  );
  try {
    await migrate(db);
    const org = randomUUID(),
      id = randomUUID(),
      pid = randomUUID(),
      chat = randomUUID(),
      run = randomUUID(),
      user = randomUUID(),
      assistant = randomUUID();
    const url =
      "http://127.0.0.1:" + (provider.address() as { port: number }).port;
    await sql`INSERT INTO organizations VALUES(${org},'Test')`.execute(db);
    await sql`INSERT INTO users(id,name,email,system_admin) VALUES(${id},'Test','test@example.test',true)`.execute(
      db,
    );
    await sql`INSERT INTO memberships VALUES(${org},${id},'org_admin')`.execute(
      db,
    );
    await sql`INSERT INTO feature_flags VALUES(${org},'{"memory":true,"chat":true}')`.execute(
      db,
    );
    await sql`INSERT INTO provider_connections(id,organization_id,name,kind,base_url,secret_ciphertext,models) VALUES(${pid},${org},'Synthetic','compatible',${url},${secretBox(key).seal("fake", "provider:" + pid)},'["model"]')`.execute(
      db,
    );
    const session = await newSession(db, id);
    const headers = {
      origin,
      cookie: "runoza_session=" + session.raw,
      "x-csrf-token": session.csrf,
    };
    const api = async (payload: object, admin = false, status = 200) => {
      const result = await app.inject({
        method: admin ? "PUT" : "POST",
        url: "/api/v1/" + (admin ? "admin/" : "") + "memory",
        headers,
        payload,
      });
      assert.equal(result.statusCode, status, result.body);
      return result.json();
    };
    const model = (model: string) => ({ model, url, id: pid });
    const config = {
      extract: model("llm"),
      internalOnly: true,
      internal: [{ id: pid, url }],
      concurrency: 1,
    };
    await api({ action: "save", config }, true);
    await api({ action: "preferences", collect: true });
    await api({
      action: "save",
      input: { text: "Use tabs for examples", pinned: true },
    });
    await sql`INSERT INTO conversations(id,organization_id,owner_id,title) VALUES(${chat},${org},${id},'Synthetic')`.execute(
      db,
    );
    await sql`INSERT INTO messages(id,conversation_id,role,content,memory_mode) VALUES(${user},${chat},'user','Keep it short','write'),(${assistant},${chat},'assistant','OK','write')`.execute(
      db,
    );
    await sql`INSERT INTO chat_runs(id,conversation_id,owner_id,request_id,request_hash,provider_id,model,user_message_id,assistant_message_id,status,memory_mode) VALUES(${run},${chat},${id},${randomUUID()},'test',${pid},'model',${user},${assistant},'running','write')`.execute(
      db,
    );
    const menu = () => memoryMenu(db, run, false, async () => {}, key);
    const enabled = (await menu())!;
    assert.equal(enabled.tools.length, 7);
    assert.match(enabled.prompt, /Use tabs/);
    assert.equal(
      (await memoryMenu(db, run, true, async () => {}, key))!.tools.length,
      4,
    );
    const save = enabled.tools.find((t) => t.name === "memory_save")!;
    const first = await save.execute("test", {
      text: "Use the staging database",
    });
    assert(first.content.length);
    await save.execute("test", { text: "A retry should not save this" });
    assert.equal((await api({ action: "list" })).items.length, 2);
    await sql`UPDATE chat_runs SET memory_mode='read' WHERE id=${run}`.execute(
      db,
    );
    assert.equal((await menu())!.tools.length, 4);
    await assert.rejects(save.execute("retry", { text: "Not allowed" }));
    await sql`UPDATE chat_runs SET memory_mode='off' WHERE id=${run}`.execute(
      db,
    );
    assert.equal(await menu(), undefined);
    assert.equal(calls.length, 0);
    await sql`UPDATE chat_runs SET memory_mode='write',status='completed' WHERE id=${run}`.execute(
      db,
    );
    await sql`UPDATE chat_runs SET created_at=now()-interval '11 minutes' WHERE id=${run}::uuid`.execute(
      db,
    );
    await sql`UPDATE memory_jobs SET due_at=now()`.execute(db);
    await Promise.all([memoryTick(db, key), memoryTick(db, key)]);
    assert.deepEqual(calls, ["llm"]);
    const review = await api({ action: "list", input: { status: "review" } });
    assert.equal(review.items.length, 1);
    const item = review.items[0];
    await api({
      action: "accept",
      input: { id: item.id, version: item.version },
    });
    const space = await memorySpace(db, { id, organization_id: org });
    assert.equal(
      (await searchMemory(db, space, { query: "Keep it" }, true)).items.length,
      1,
    );
    if (
      (
        await sql`SELECT 1 FROM pg_available_extensions WHERE name='vector'`.execute(
          db,
        )
      ).rows.length
    ) {
      await api({ action: "vector" }, true);
      let previous = await memorySettings(db, org);
      for (const m of ["large", "small", "same-size", "replacement"]) {
        await api(
          {
            action: "save",
            revision: previous.revision,
            config: { ...config, embedding: model(m) },
          },
          true,
        );
        const current = await memorySettings(db, org);
        assert.notEqual(current.generation, previous.generation);
        assert.equal(current.ready, false);
        await indexMemory(db, org, key, current);
        const indexed = await memorySettings(db, org);
        assert.equal(indexed.dimensions, m === "small" ? 2 : 3);
        assert.equal(indexed.ready, true);
        const results = await searchMemory(
          db,
          space,
          { query: "unmatched", purpose: "test" },
          false,
          key,
        );
        assert(results.items.length > 0);
        previous = indexed;
      }
    }
    await api(
      { action: "save", config: { ...config, internal: [] } },
      true,
      400,
    );
    const archive = await api({ action: "export" });
    const duplicate = await api({
      action: "import",
      items: archive.items,
      confirm: true,
    });
    assert.equal(duplicate.added, 0);
    const imported = await api({
      action: "import",
      items: [{ ...archive.items[0], text: "A new item", id: randomUUID() }],
      confirm: true,
    });
    assert.equal(imported.added, 1);
    assert.equal(
      (await searchMemory(db, space, { mode: "recent" }, true)).items.length,
      1,
    );
    // No requests leave the fixture. Simulate an asynchronous provider that
    // returns results out of order, followed by a lost acknowledgement.
    const remote = "https://openrouter.ai/api/v1";
    await sql`UPDATE provider_connections SET base_url=${remote} WHERE id=${pid}`.execute(
      db,
    );
    const settings = await memorySettings(db, org);
    await api(
      {
        action: "save",
        revision: settings.revision,
        config: {
          extract: { id: pid, url: remote, model: "test" },
          batchSize: 2,
          batchWait: 1,
        },
      },
      true,
    );
    const addPair = async () => {
      const u = randomUUID(),
        a = randomUUID();
      await sql`INSERT INTO messages(id,conversation_id,role,content,memory_mode) VALUES(${u},${chat},'user','Keep it short','write'),(${a},${chat},'assistant','OK','write')`.execute(
        db,
      );
      await sql`INSERT INTO chat_runs(id,conversation_id,owner_id,request_id,request_hash,provider_id,model,user_message_id,assistant_message_id,status,memory_mode) VALUES(${randomUUID()},${chat},${id},${randomUUID()},'test',${pid},'model',${u},${a},'completed','write')`.execute(
        db,
      );
    };
    await addPair();
    await addPair();
    await api({ action: "history", confirm: true });
    const original = globalThis.fetch;
    let ids: string[] = [],
      sent = 0;
    globalThis.fetch = async (path, options) => {
      if (path === remote + "/batches") {
        sent++;
        if (sent === 3)
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        if (sent > 1) throw Error("Lost acknowledgement");
        ids = JSON.parse(String(options?.body)).requests.map(
          (r: { custom_id: string }) => r.custom_id,
        );
        return Response.json({ id: "batch-synthetic" });
      }
      const endpoint = remote + "/batches/batch-synthetic/results?limit=100";
      if (path === endpoint)
        return Response.json({
          data: [{ custom_id: ids[0], error: { type: "failed" } }],
          has_more: true,
          next_cursor: "second/page",
        });
      assert.equal(path, endpoint + "&cursor=second%2Fpage");
      return Response.json({
        data: [
          {
            custom_id: ids[1],
            response: {
              status_code: 200,
              body: {
                choices: [
                  {
                    message: {
                      content: JSON.stringify({
                        changes: [
                          {
                            op: "ADD",
                            text: "Short examples",
                            quote: "Keep it short",
                          },
                        ],
                      }),
                    },
                  },
                ],
              },
            },
          },
        ],
      });
    };
    try {
      await memoryTick(db, key);
      assert.equal(ids.length, 2);
      await sql`UPDATE memory_jobs SET due_at=now()`.execute(db);
      await memoryTick(db, key);
      assert.equal(
        (await api({ action: "list", input: { status: "review" } })).items
          .length,
        1,
      );
      const failures = await sql<{
        fault: string;
      }>`SELECT fault FROM memory_jobs`.execute(db);
      assert.deepEqual(failures.rows, [{ fault: "BATCH_UNRESOLVED" }]);
      await addPair();
      await api({ action: "history", confirm: true });
      await sql`UPDATE memory_jobs SET due_at=now()-interval '2 minutes'`.execute(
        db,
      );
      await memoryTick(db, key);
      await sql`UPDATE memory_jobs SET expires=now()-interval '1 minute'`.execute(
        db,
      );
      await memoryTick(db, key);
      assert.equal(sent, 2);
      assert(
        (
          await sql`SELECT 1 FROM memory_jobs WHERE fault='BATCH_UNKNOWN'`.execute(
            db,
          )
        ).rows.length,
      );
      await addPair();
      await api({ action: "history", confirm: true });
      await sql`UPDATE memory_jobs SET due_at=now()-interval '2 minutes'`.execute(
        db,
      );
      await memoryTick(db, key);
      await memoryTick(db, key);
      assert.equal(sent, 3);
      assert.equal(
        (
          await sql`SELECT 1 FROM memory_jobs WHERE fault='BATCH_REJECTED' AND attempts=4 AND batch_id IS NULL`.execute(
            db,
          )
        ).rows.length,
        1,
      );
      await api({ action: "run" }, true);
      await sql`UPDATE memory_jobs SET due_at=now()-interval '2 minutes'`.execute(
        db,
      );
      await memoryTick(db, key);
      assert.equal(sent, 4);
      assert.equal(
        (
          await sql`SELECT 1 FROM memory_jobs WHERE fault='BATCH_UNKNOWN'`.execute(
            db,
          )
        ).rows.length,
        2,
      );
    } finally {
      globalThis.fetch = original;
    }
    await api({ action: "clear", confirm: true });
    assert.equal((await api({ action: "list" })).items.length, 0);
  } finally {
    provider.close();
    await app.close();
    await db.destroy();
    await root.query("DROP DATABASE " + name);
    await root.end();
  }
});
