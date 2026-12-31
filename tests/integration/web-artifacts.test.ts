import { webArtifacts as ruFixture } from "./ru-locales.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createDatabase, migrate, sql, migrator } from "@runoza/db";
import { newSession } from "@runoza/auth";
import { createStorage } from "@runoza/storage";
import { FakeExecutor } from "@runoza/execution";
import { createApp } from "../../apps/server/src/app.ts";
import { runArtifactTool } from "../../packages/agent/src/artifact-tools.ts";

test("static artifacts enforce publication, per-file access, invitation revocation and organization boundaries", async () => {
  const url = process.env.TEST_DATABASE_URL!;
  assert.ok(url && process.env.TEST_S3_ENDPOINT);
  const pool = new Pool({ connectionString: url }),
    name = "sites" + randomUUID().replaceAll("-", "");
  await pool.query("CREATE DATABASE " + name);
  const uri = new URL(url);
  uri.pathname = "/" + name;
  const db = createDatabase(uri.href);
  const storage = createStorage({
    endpoint: process.env.TEST_S3_ENDPOINT!,
    region: "us-east-1",
    bucket: name,
    accessKey: process.env.S3_ACCESS_KEY!,
    secretKey: process.env.S3_SECRET_KEY!,
    pathStyle: true,
  });
  const origin = "http://127.0.0.1:53476",
    key = "ab".repeat(32);
  const app = createApp(async () => {}, false, {
    db,
    storage,
    config: {
      publicOrigin: origin,
      encryptionKey: key,
      providerEncryptionKey: key,
      bootstrapToken: "x".repeat(32),
      allowInsecureOidc: false,
    },
  });
  const previous = process.env.PUBLIC_ORIGIN;
  process.env.PUBLIC_ORIGIN = origin;
  try {
    await migrate(db);
    await storage.provision();
    const org = randomUUID(),
      other = randomUUID();
    await sql`INSERT INTO organizations(id,name) VALUES (${org},'One'),(${other},'Two')`.execute(
      db,
    );
    async function actor(organization_id = org) {
      const id = randomUUID(),
        email = id + "@example.org";
      await sql`INSERT INTO users(id,name,email) VALUES (${id},'Test',${email})`.execute(
        db,
      );
      await sql`INSERT INTO memberships VALUES (${organization_id},${id},'member')`.execute(
        db,
      );
      const s = await newSession(db, id);
      return {
        id,
        email,
        organization_id,
        headers: {
          cookie: "runoza_session=" + s.raw,
          origin,
          "x-csrf-token": s.csrf,
        },
      };
    }
    const owner = await actor(),
      invited = await actor(),
      member = await actor(),
      outside = await actor(other);
    const ws = new FakeExecutor();
    for (const [path, data] of Object.entries({
      "index.html":
        '<!doctype html><html><head><link rel="stylesheet" href="style.css"><script type="module" src="lib/app.js"></script></head><body><img src="logo.svg"></body></html>',
      "style.css": "body {color: rgb(1,2,3)}",
      "logo.svg":
        '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="9"/>',
      "main.js":
        'document.title=await fetch("./data.json").then(r=>r.json()).then(j=>j.title);',
      "data.json": '{"title":"Ready"}',
      "next.json": '{"title":"Updated"}',
    }))
      await ws.writeFile(path, data, null);
    type Actor = typeof owner;
    const invoke = (
      user: Actor,
      tool: string,
      input: Record<string, unknown>,
    ) =>
      runArtifactTool(
        db,
        storage,
        user,
        "artifact_" + tool,
        input,
        new AbortController().signal,
        async () => ws,
        async () => {},
      ) as Promise<{
        id: string;
        revision: number;
        url: string;
        text?: string;
      }>;
    const get = (url: string, user?: Actor) =>
      app.inject({ url, headers: user?.headers });
    const draft = await invoke(owner, "create", { name: ruFixture.sky });
    const ref = draft.id;
    const api = "/api/v1/artifacts/" + ref;
    async function change(
      tail: string,
      payload: Record<string, string>,
      user = owner,
      status = 200,
    ) {
      const result = await app.inject({
        url: api + tail,
        method: "PUT",
        headers: user.headers,
        payload,
      });
      assert.equal(result.statusCode, status, result.body);
    }
    const files = [
      "index.html",
      "style.css",
      "data.json",
      "logo.svg",
      "main.js",
    ].map((source) => ({
      source,
      path: source === "main.js" ? "lib/app.js" : source,
    }));
    await assert.rejects(
      invoke(owner, "publish", { ref, revision: 0 }),
      /INDEX_REQUIRED/,
    );
    await assert.rejects(
      invoke(owner, "upload", {
        ref,
        revision: 0,
        files: [{ source: "index.html", path: "../index.html" }],
      }),
      /ARTIFACT_PATH/,
    );
    await assert.rejects(
      runArtifactTool(
        db,
        storage,
        owner,
        "artifact_upload",
        { ref, revision: 0, files },
        AbortSignal.timeout(5000),
        async () => ws,
        async () => {},
        {
          hashes: new Map([["index.html", "0".repeat(64)]]),
          revision: 0,
        },
      ),
      /FILE_CONFLICT/,
    );
    const staged = await invoke(owner, "upload", { ref, revision: 0, files });
    await assert.rejects(
      runArtifactTool(
        db,
        storage,
        owner,
        "artifact_visibility",
        { ref, visibility: "only_me" },
        AbortSignal.timeout(5000),
        async () => ws,
        async () => {},
        { hashes: new Map(), revision: 0 },
      ),
      /ARTIFACT_CHANGED/,
    );
    assert.equal(staged.url, null);
    const live = await invoke(owner, "publish", {
      ref,
      revision: staged.revision,
    });
    const root = new URL(live.url).pathname;
    assert.match(
      live.url,
      /^http:\/\/127\.0\.0\.1:53476\/a\/%D0%BD%D0%B5%D0%B1%D0%BE-[0-9a-f]{20}\/$/,
    );
    const html = await get(root, owner);
    assert.equal(html.statusCode, 200, html.body);
    const csp = String(html.headers["content-security-policy"]);
    assert.match(csp, /sandbox allow-scripts/);
    assert.doesNotMatch(csp, /allow-same-origin/);
    assert.equal((await get(root)).statusCode, 404);
    assert.equal((await get(root + "lib/app.js", invited)).statusCode, 404);
    await change(
      "/member",
      { email: outside.email, role: "viewer" },
      owner,
      404,
    );
    await change("/member", { email: invited.email, role: "viewer" });
    const base = new URL(
      (await get(root, invited)).body.match(/<base href="([^"]+)"/)![1]!,
    ).pathname;
    assert.equal((await get(base + "lib/app.js")).statusCode, 200);
    await assert.rejects(
      invoke(invited, "publish", { ref, revision: 3 }),
      /FORBIDDEN/,
    );
    await change("/visibility", { visibility: "public" }, invited, 403);
    await change("/member", { email: invited.email, role: "editor" });
    assert.equal((await get(base + "lib/app.js")).statusCode, 404);
    await assert.rejects(
      invoke(invited, "visibility", { ref, visibility: "organization" }),
      /FORBIDDEN/,
    );
    const current = await invoke(invited, "read", { ref: live.url });
    const patch = {
      ref: root,
      revision: current.revision,
      files: [{ source: "next.json", path: "data.json" }],
    };
    const updated = await invoke(invited, "upload", patch);
    await assert.rejects(invoke(invited, "upload", patch), /CHANGED/);
    assert.match((await get(root + "data.json", owner)).body, /Ready/);
    assert.match(
      (await invoke(owner, "read", { ref: live.url, path: "data.json" })).text!,
      /Updated/,
    );
    assert.equal(
      (
        await invoke(invited, "publish", {
          ref: root,
          revision: updated.revision,
          name: "New name",
        })
      ).url,
      live.url,
    );
    assert.match((await get(root + "data.json", owner)).body, /Updated/);
    await invoke(owner, "visibility", { ref, visibility: "organization" });
    assert.equal((await get(root, member)).statusCode, 200);
    assert.equal((await get(root, outside)).statusCode, 404);
    await invoke(owner, "visibility", { ref, visibility: "private" });
    assert.equal((await get(root, member)).statusCode, 404);
    assert.equal((await get(root, invited)).statusCode, 200);
    await invoke(owner, "visibility", { ref, visibility: "only_me" });
    assert.equal((await get(root, invited)).statusCode, 404);
    await assert.rejects(
      invoke(owner, "visibility", { ref, visibility: "public" }),
      /VISIBILITY/,
    );
    await change("/visibility", { visibility: "public" });
    assert.equal((await get(root)).statusCode, 200);
    assert.match((await get(root + "data.json")).body, /Updated/);
    assert.equal(
      (await get("/api/v1/artifacts", outside)).json().artifacts.length,
      0,
    );
    assert.equal(
      (
        await app.inject({
          url: api,
          method: "DELETE",
          headers: member.headers,
        })
      ).statusCode,
      403,
    );
    assert.equal(
      (await app.inject({ url: api, method: "DELETE", headers: owner.headers }))
        .statusCode,
      200,
    );
    assert.equal((await get(root)).statusCode, 404);
    for await (const file of storage.objects()) assert.fail(file.key);
    assert.ifError((await migrator(db).migrateDown()).error);
    await migrate(db);
  } finally {
    if (previous === undefined) delete process.env.PUBLIC_ORIGIN;
    else process.env.PUBLIC_ORIGIN = previous;
    await app.close();
    storage.close();
    await db.destroy();
    await pool.query("DROP DATABASE " + name + " WITH (FORCE)");
    await pool.end();
  }
});
