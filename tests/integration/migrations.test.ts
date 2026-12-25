import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import {
  createDatabase,
  migrator,
  migrate,
  assertSchema,
  sql,
} from "@runoza/db";
import { migrateJobs, createJobs } from "@runoza/jobs";
const url = process.env.TEST_DATABASE_URL;
if (!url)
  throw new Error(
    "TEST_DATABASE_URL is required; use an isolated test PostgreSQL",
  );
test("upgrade, concurrent migrations, idempotence, schema mismatch and durable queue", async () => {
  const name = "runoza_test_" + randomUUID().replaceAll("-", "");
  const admin = new Pool({ connectionString: url });
  await admin.query(`CREATE DATABASE ${name}`);
  const isolated = new URL(url);
  isolated.pathname = "/" + name;
  const db = createDatabase(isolated.href);
  try {
    await assert.rejects(assertSchema(db));
    const first = await migrator(db).migrateTo("001_foundation");
    assert.equal(first.error, undefined);
    const marker = (
      await sql<{
        installation_id: string;
      }>`SELECT installation_id FROM installation`.execute(db)
    ).rows[0]!.installation_id;
    await assert.rejects(assertSchema(db));
    assert.equal(
      (await migrator(db).migrateTo("045_managed_rollback")).error,
      undefined,
    );
    const legacy = randomUUID(),
      custom = randomUUID();
    await sql`INSERT INTO organizations(id,name) VALUES (${legacy}::uuid,'Legacy default'),(${custom}::uuid,'Custom limit')`.execute(
      db,
    );
    await sql`INSERT INTO assistant_settings(organization_id,max_agent_steps) VALUES (${legacy}::uuid,64),(${custom}::uuid,96)`.execute(
      db,
    );
    await sql`INSERT INTO feature_flags(organization_id,flags) VALUES (${legacy},'{"code":false,"mcp":false,"skills":true}')`.execute(
      db,
    );
    await Promise.all([migrate(db), migrate(db)]);
    const saved = async () =>
      (
        await sql<{
          flags: Record<string, boolean>;
        }>`SELECT flags FROM feature_flags WHERE organization_id=${legacy}`.execute(
          db,
        )
      ).rows[0]!.flags;
    const defaults = async () =>
      (
        await sql<{
          flags: Record<string, boolean>;
        }>`INSERT INTO feature_flags(organization_id) VALUES (${custom}) RETURNING flags`.execute(
          db,
        )
      ).rows[0]!.flags;
    assert.deepEqual(await saved(), { code: false, mcp: false, skills: true });
    assert.deepEqual(await defaults(), {
      chat: true,
      code: true,
      mcp: true,
      skills: true,
      schedules: true,
    });
    assert.ifError(
      (await migrator(db).migrateTo("052_browser_settings")).error,
    );
    await sql`DELETE FROM feature_flags WHERE organization_id=${custom}`.execute(
      db,
    );
    assert.equal((await defaults()).code, false);
    await migrate(db);
    assert.deepEqual(await saved(), { code: false, mcp: false, skills: true });
    const limits = (
      await sql<{
        organization_id: string;
        max_agent_steps: number;
      }>`SELECT organization_id,max_agent_steps FROM assistant_settings`.execute(
        db,
      )
    ).rows;
    assert.equal(
      limits.find((x) => x.organization_id === legacy)?.max_agent_steps,
      2000,
    );
    assert.equal(
      limits.find((x) => x.organization_id === custom)?.max_agent_steps,
      96,
    );
    await assertSchema(db);
    assert.deepEqual(await migrate(db), []);
    assert.equal(
      (
        await sql<{
          installation_id: string;
        }>`SELECT installation_id FROM installation`.execute(db)
      ).rows[0]!.installation_id,
      marker,
    );
    await sql`INSERT INTO kysely_migration(name,timestamp) VALUES ('999_future','2026-11-11T00:00:00Z')`.execute(
      db,
    );
    await assert.rejects(assertSchema(db));
    await sql`DELETE FROM kysely_migration WHERE name='999_future'`.execute(db);
    const version = await migrateJobs(isolated.href);
    assert.ok(version);
    assert.equal(await migrateJobs(isolated.href), version);
    await sql`UPDATE pgboss.version SET version = version + 1`.execute(db);
    const incompatible = createJobs(isolated.href);
    try {
      await assert.rejects(incompatible.start());
    } finally {
      await incompatible.stop();
    }
    await sql`UPDATE pgboss.version SET version = version - 1`.execute(db);
    const boss = createJobs(isolated.href);
    await boss.start();
    const id = await boss.send("system.ping", { requestId: randomUUID() });
    await boss.stop();
    const restarted = createJobs(isolated.href);
    await restarted.start();
    try {
      const jobs = await restarted.fetch("system.ping");
      assert.equal(jobs[0]?.id, id);
      await restarted.complete("system.ping", id!);
    } finally {
      await restarted.stop();
    }
  } finally {
    await db.destroy();
    await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
    await admin.end();
  }
});
