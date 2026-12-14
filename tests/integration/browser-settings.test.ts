import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import {
  sql,
  createDatabase,
  migrate,
  assertSchema,
  migrator,
} from "@runoza/db";
import { newSession } from "@runoza/auth";
import { createApp } from "../../apps/server/src/app.ts";

test("browser settings upgrade, rollback, access control and audit", async () => {
  const uri = new URL(process.env.TEST_DATABASE_URL!),
    root = new Pool({ connectionString: uri.href });
  const name = "browser_" + randomUUID().replaceAll("-", "");
  await root.query("CREATE DATABASE " + name);
  uri.pathname = "/" + name;
  const db = createDatabase(uri.href),
    key = "ec".repeat(32),
    origin = "http://localhost:53021",
    org = randomUUID();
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
  try {
    assert.ifError((await migrator(db).migrateTo("051_search")).error);
    const upgrade = () => migrator(db).migrateTo("052_browser_settings");
    assert.ifError((await upgrade()).error);
    assert.deepEqual((await upgrade()).results, []);
    assert.ifError((await migrator(db).migrateDown()).error);
    const table = await sql<{
      name: string | null;
    }>`select to_regclass('browser_settings') as name`.execute(db);
    assert.equal(table.rows[0]?.name, null);
    // A manually created table must not be silently accepted as a valid upgrade.
    await sql`CREATE TABLE browser_settings(id integer)`.execute(db);
    assert.ok((await upgrade()).error);
    await assert.rejects(assertSchema(db), /Incompatible application schema/);
    await sql`DROP TABLE browser_settings`.execute(db);
    await migrate(db);
    await assertSchema(db);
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
      client = await actor(false);
    const path = "/api/v1/admin/browser-settings";
    const value = { captchaBypassEnabled: true };
    async function check(
      status: number,
      headers: Record<string, string>,
      payload?: object,
      url = path,
    ) {
      const result = await app.inject({
        method: payload ? "PUT" : "GET",
        url,
        headers,
        payload,
      });
      assert.equal(result.statusCode, status, result.body);
      return result.json();
    }
    await check(401, {});
    await check(401, { origin }, value);
    await check(401, {}, undefined, "/api/v1/browser-settings");
    await check(403, client.headers);
    await check(403, client.headers, value);
    await check(403, { ...admin.headers, "x-csrf-token": "invalid" }, value);
    await check(
      403,
      { ...admin.headers, origin: "https://invalid.test" },
      value,
    );
    await check(400, admin.headers, {});
    await check(400, admin.headers, { captchaBypassEnabled: "invalid" });
    assert.deepEqual(await check(200, admin.headers), {
      captchaBypassEnabled: false,
      captchaModel: null,
      models: [],
    });
    assert.deepEqual(await check(200, admin.headers, value), value);
    assert.deepEqual(
      await check(200, client.headers, undefined, "/api/v1/browser-settings"),
      value,
    );
    const events =
      await sql`SELECT actor_id FROM audit_events WHERE event='browser.settings.updated'`.execute(
        db,
      );
    assert.deepEqual(events.rows, [{ actor_id: admin.id }]);
    const providerId = randomUUID();
    const selection = { providerId, id: "helper" };
    const choice = { ...value, captchaModel: selection };
    await check(400, admin.headers, choice);
    await sql`INSERT INTO provider_connections(id,organization_id,name,kind,base_url,secret_ciphertext,models)
      VALUES (${providerId},${org},'Fixture','compatible','http://localhost:3000','unused','["helper"]')`.execute(
      db,
    );
    await sql`INSERT INTO provider_models(provider_id,id,enabled) VALUES (${providerId},'helper',true)`.execute(
      db,
    );
    assert.deepEqual(await check(200, admin.headers, choice), choice);
    const other = await actor(true, randomUUID());
    await check(400, other.headers, { ...choice, captchaBypassEnabled: false });
    assert.deepEqual((await check(200, other.headers)).models, []);
    await check(200, admin.headers, value);
    const configured = await check(200, admin.headers);
    assert.deepEqual(configured.captchaModel, selection);
    assert.equal(configured.models[0].id, "helper");
    assert.deepEqual(
      await check(200, client.headers, undefined, "/api/v1/browser-settings"),
      value,
    );
    await sql`UPDATE provider_models SET enabled=false WHERE provider_id=${providerId}`.execute(
      db,
    );
    await check(400, admin.headers, choice);
    await check(200, admin.headers, { ...value, captchaModel: null });
    assert.equal((await check(200, admin.headers)).captchaModel, null);
    assert.ifError((await migrator(db).migrateTo("054_captcha_model")).error);
    assert.ifError((await migrator(db).migrateDown()).error);
    await migrate(db);
    assert.equal((await check(200, admin.headers)).captchaBypassEnabled, true);
    await sql`delete from browser_settings`.execute(db);
    await check(500, admin.headers);
    await check(500, admin.headers, value);
  } finally {
    await app.close();
    await db.destroy();
    await root.query("DROP DATABASE " + name + " WITH (FORCE)");
    await root.end();
  }
});
