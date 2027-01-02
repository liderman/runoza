import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { sql, createDatabase, migrator, assertSchema } from "@runoza/db";
import {
  memorySpace,
  memoryItem,
  changeMemory,
  searchMemory,
  memorySummary,
  enableVectors,
  memorySource,
} from "@runoza/resources";

test("memory migration, access boundaries, conflicts, search, revocation and rollback", async () => {
  const uri = new URL(process.env.TEST_DATABASE_URL!),
    root = new Pool({ connectionString: uri.href });
  const name = "memory_" + randomUUID().replaceAll("-", "");
  await root.query("CREATE DATABASE " + name);
  uri.pathname = "/" + name;
  const db = createDatabase(uri.href);
  try {
    assert.ifError((await migrator(db).migrateTo("067_widgets")).error);
    assert.ifError((await migrator(db).migrateToLatest()).error);
    await assertSchema(db);
    const org = randomUUID(),
      project = randomUUID();
    async function actor(organization_id = org) {
      const id = randomUUID();
      await sql`INSERT INTO organizations(id,name) VALUES(${organization_id},'Test') ON CONFLICT DO NOTHING`.execute(
        db,
      );
      await sql`INSERT INTO users(id,name,email,system_admin) VALUES(${id},'Test',${id + "@example.test"},true)`.execute(
        db,
      );
      await sql`INSERT INTO memberships VALUES(${organization_id},${id},'org_admin')`.execute(
        db,
      );
      await sql`INSERT INTO feature_flags VALUES(${organization_id},'{"memory":true}') ON CONFLICT DO NOTHING`.execute(
        db,
      );
      return { organization_id, id };
    }
    const owner = await actor(),
      editor = await actor(),
      viewer = await actor(),
      admin = await actor(),
      foreign = await actor(randomUUID());
    await sql`INSERT INTO projects(id,organization_id,owner_id,name) VALUES(${project},${org},${owner.id},'Project')`.execute(
      db,
    );
    await sql`INSERT INTO project_members VALUES(${project},${editor.id},'editor'),(${project},${viewer.id},'viewer')`.execute(
      db,
    );
    for (const u of [admin, foreign])
      await assert.rejects(memorySpace(db, u, project), /NOT_FOUND/);
    await assert.rejects(memorySpace(db, viewer, project, true), /FORBIDDEN/);
    const personal = await memorySpace(db, owner),
      team = await memorySpace(db, editor, project, true),
      read = await memorySpace(db, viewer, project);
    const record = await changeMemory(db, personal, "save", {
      text: "Use PostgreSQL for ORDER-217",
      pinned: true,
    });
    assert.equal(
      (
        await changeMemory(db, personal, "save", {
          text: "use   postgresql for order-217",
        })
      ).action,
      "NOOP",
    );
    assert.equal((await memorySummary(db, personal)).length, 1);
    assert.equal(
      (
        await searchMemory(db, personal, {
          query: "ORDER-217",
          period: "half_year",
        })
      ).items.length,
      1,
    );
    assert.equal(
      (await searchMemory(db, team, { query: "ORDER-217" })).items.length,
      0,
    );
    await assert.rejects(memoryItem(db, team, record.id), /NOT_FOUND/);
    const before = new Date().toISOString();
    await new Promise((resolve) => setTimeout(resolve, 10));
    const change = await changeMemory(db, personal, "update", {
      ...record,
      text: "Use SQLite instead",
    });
    await assert.rejects(
      changeMemory(db, personal, "update", { ...record, text: "old" }),
      /VERSION_CONFLICT/,
    );
    assert.equal(
      (await searchMemory(db, personal, { as_of: before })).items[0].version,
      1,
    );
    assert.equal(
      (await memoryItem(db, personal, record.id, true)).versions?.length,
      1,
    );
    await changeMemory(db, personal, "forget", change);
    assert.deepEqual(await memorySummary(db, personal), []);
    assert.equal(
      (
        await changeMemory(
          db,
          personal,
          "save",
          { text: "Use SQLite instead" },
          { source: "import" },
        )
      ).action,
      "NOOP",
    );
    const previous = await changeMemory(db, personal, "save", {
      text: "First decision",
    });
    const replacement = await changeMemory(
      db,
      personal,
      "save",
      { text: "Final decision" },
      {
        source: "extracted",
        review: true,
        operation: "SUPERSEDE",
        target_id: previous.id,
        target_version: 1,
      },
    );
    await changeMemory(db, personal, "accept", replacement);
    await changeMemory(db, personal, "forget", { id: previous.id, version: 2 });
    const retained = await memoryItem(db, personal, replacement.id);
    assert.equal(retained.status, "active");
    assert.equal(retained.target_id, null);
    const candidate = await changeMemory(
      db,
      team,
      "save",
      { text: "Team rule" },
      { source: "extracted", review: true },
    );
    await assert.rejects(memoryItem(db, read, candidate.id), /NOT_FOUND/);
    await changeMemory(db, team, "accept", candidate);
    assert.equal((await memoryItem(db, read, candidate.id)).status, "active");
    const conversation = randomUUID(),
      msg = randomUUID();
    await sql`INSERT INTO conversations(id,organization_id,owner_id,title) VALUES(${conversation},${org},${owner.id},'Title')`.execute(
      db,
    );
    await sql`INSERT INTO messages(id,conversation_id,role,content,memory_mode) VALUES(${msg},${conversation},'user','Select option two','write')`.execute(
      db,
    );
    const linked = await changeMemory(db, personal, "save", {
      text: "Option two",
      message_id: msg,
    });
    await sql`UPDATE conversations SET project_id=${project} WHERE id=${conversation}`.execute(
      db,
    );
    await assert.rejects(memoryItem(db, personal, linked.id), /NOT_FOUND/);
    await assert.rejects(memorySource(db, team, msg), /NOT_FOUND/);
    await sql`DELETE FROM project_members WHERE user_id=${editor.id}`.execute(
      db,
    );
    await assert.rejects(memorySpace(db, editor, project), /NOT_FOUND/);
    if (
      (
        await sql`SELECT 1 FROM pg_available_extensions WHERE name='vector'`.execute(
          db,
        )
      ).rows.length
    )
      await enableVectors(db);
    else await assert.rejects(enableVectors(db));
    assert.equal(
      (await searchMemory(db, read, { query: "team" })).items.length,
      1,
    );
    assert.ifError((await migrator(db).migrateDown()).error);
    assert.ifError((await migrator(db).migrateToLatest()).error);
  } finally {
    await db.destroy();
    await root.query("DROP DATABASE " + name);
    await root.end();
  }
});
