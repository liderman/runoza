import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { newSession, secretBox } from "@runoza/auth";
import { createDatabase, migrate, sql } from "@runoza/db";
import { readWidget, saveWidget } from "@runoza/resources";
import { agentFiles } from "../../packages/agent/src/agent-files.ts";
import { checkToolDescriptions } from "../tool-contract.ts";
import { limitToolResult } from "../../packages/agent/src/result-budget.ts";
import { widgetTools } from "../../packages/agent/src/widgets.ts";
import { createApp } from "../../apps/server/src/app.ts";
import type { WidgetDefinition } from "@runoza/contracts";
test("widget history, private state, ACL checks, revisions, forks and stale inputs", async () => {
  const url = new URL(process.env.TEST_DATABASE_URL!),
    name = "widget_test_" + randomUUID().replaceAll("-", ""),
    root = new Pool({ connectionString: url.href });
  await root.query("CREATE DATABASE " + name);
  url.pathname = "/" + name;
  const db = createDatabase(url.href),
    key = "ac".repeat(32),
    origin = "http://127.0.0.1:53225";
  const app = createApp(async () => {}, false, {
    db,
    config: {
      publicOrigin: origin,
      bootstrapToken: key,
      encryptionKey: key,
      providerEncryptionKey: key,
      allowInsecureOidc: false,
    },
  });
  try {
    await migrate(db);
    const org = randomUUID(),
      provider = randomUUID(),
      project = randomUUID();
    await sql`INSERT INTO organizations(id,name) VALUES (${org},'Studio')`.execute(
      db,
    );
    await sql`INSERT INTO feature_flags(organization_id,flags) VALUES (${org},'{"chat":true,"code":true,"skills":false}')`.execute(
      db,
    );
    await sql`INSERT INTO provider_connections(id,organization_id,name,kind,base_url,secret_ciphertext,models) VALUES (${provider},${org},'Test','compatible','https://example.test/v1',${secretBox(key).seal("fixture", "provider:" + provider)},'["test"]')`.execute(
      db,
    );
    await sql`INSERT INTO provider_models(provider_id,id,enabled) VALUES (${provider},'test',true)`.execute(
      db,
    );
    async function actor() {
      const id = randomUUID();
      await sql`INSERT INTO users(id,name,email) VALUES (${id},'Test',${id + "@example.org"})`.execute(
        db,
      );
      await sql`INSERT INTO memberships VALUES (${org},${id},'member')`.execute(
        db,
      );
      const session = await newSession(db, id);
      return {
        id,
        headers: {
          cookie: "runoza_session=" + session.raw,
          origin,
          "x-csrf-token": session.csrf,
        },
      };
    }
    const user = await actor(),
      viewer = await actor(),
      outsider = await actor();
    await sql`INSERT INTO projects(id,name,organization_id,owner_id) VALUES(${project},'Reports',${org},${user.id})`.execute(
      db,
    );
    await sql`INSERT INTO project_members VALUES (${project},${viewer.id},'viewer')`.execute(
      db,
    );
    async function api(
      path: string,
      payload?: object,
      actor = user,
      status = 200,
    ) {
      const response = await app.inject({
        method: payload ? "POST" : "GET",
        url: "/api/v1" + path,
        headers: actor.headers,
        ...(payload ? { payload } : {}),
      });
      assert.equal(response.statusCode, status, response.body.slice(0, 200));
      return response.json();
    }
    const chat = await api("/conversations", {
      title: "Orders",
      projectId: project,
    });
    const base = "/conversations/" + chat.id;
    const create = async (extra: object = {}, status = 200) =>
      api(
        base + "/runs",
        {
          providerId: provider,
          requestId: randomUUID(),
          model: "test",
          content: "Report",
          ...extra,
        },
        user,
        status,
      );
    const run = await create();
    const start = async (id: string) =>
      sql`UPDATE chat_runs SET status='running' WHERE id=${id}`.execute(db);
    const finish = async (id: string) =>
      sql`UPDATE chat_runs SET status='completed',finished_at=now() WHERE id=${id}`.execute(
        db,
      );
    await start(run.id);
    const spec: WidgetDefinition = {
      title: "Orders",
      summary: "Report",
      panels: [
        { type: "bar", columns: ["Month", "Orders"], rows: [["March", 84]] },
      ],
    };
    const first = await saveWidget(db, run.id, "a", spec);
    assert.equal((await saveWidget(db, run.id, "a", spec)).key, first.key);
    await finish(run.id);
    await assert.rejects(
      saveWidget(db, run.id, "late", spec),
      /WIDGET_UNAVAILABLE/,
    );
    const path = base + "/widgets/" + first.key;
    await api(path, undefined, outsider, 404);
    await api(path + "/state", {
      state: { "0": { filters: { "0": "March" } } },
    });
    assert.deepEqual((await api(path, undefined, viewer)).state, {});
    const input = { key: first.key, panel: 0, rows: [0] };
    const body = { selection: input, body: "Check March" };
    await api(path + "/comments", body, viewer, 403);
    await api(path + "/comments", body);
    const comment = (await api(path, undefined, viewer)).comments[0];
    await api(path + "/comments", { parent: comment.id, resolved: true });
    assert((await api(path)).comments[0].resolved);
    await api(
      path + "/comments",
      { ...body, selection: { key: "000000000000" } },
      user,
      400,
    );
    await create({ widgetSelections: [{ key: "000000000000" }] }, 400);
    const run2 = await create({ widgetSelections: [input] });
    await start(run2.id);
    const old = await readWidget(db, run2.id, first.key);
    const next = await saveWidget(
      db,
      run2.id,
      "b",
      { ...spec, summary: "Updated" },
      old,
    );
    assert.equal(next.version, 2);
    assert.equal(next.family, first.key);
    assert.notEqual(next.key, first.key);
    await assert.rejects(
      saveWidget(db, run2.id, "stale", spec, old),
      /WIDGET_VERSION_CONFLICT/,
    );
    assert.equal((await api(path)).record.summary, "Report");
    await finish(run2.id);
    const selected = (await api(base)).messages.find(
      (m: { widget_refs?: unknown[] }) => m.widget_refs?.length,
    );
    const fromQuestion = await api(base + "/fork", { messageId: selected.id });
    const [saved] = fromQuestion.draftWidgetReferences;
    assert.notEqual(saved.reference.key, first.key);
    assert.deepEqual(saved.reference.rows, [0]);
    assert.equal(saved.family, saved.reference.key);
    const cloned = await api(
      "/conversations/" + fromQuestion.id + "/widgets/" + saved.reference.key,
    );
    assert.equal(cloned.record.summary, "Report");
    const fork = await api(base + "/fork", { messageId: next.messageId });
    const copied = await api("/conversations/" + fork.id);
    const widgets = copied.messages.flatMap(
      (m: { widgets?: unknown[] }) => m.widgets ?? [],
    );
    assert.equal(widgets.length, 2);
    assert.equal(widgets[0].family, widgets[1].family);
    assert.notEqual(widgets[0].family, first.family);
    await api(
      "/conversations/" + fork.id + "/widgets/" + first.key,
      undefined,
      user,
      404,
    );
    const run3 = await create();
    await api(base + "/move", { source: project, members: [] }, user, 409);
    await start(run3.id);
    const files = agentFiles(db, run3.id, async () => {});
    const file = "runoza-files/report.json";
    const rows = Array.from({ length: 1200 }, (_, i) => [
      "Sample measurement number " + i,
      i,
    ]);
    await files.write(
      file,
      JSON.stringify([{ type: "line", columns: ["Test", "Score"], rows }]),
      null,
    );
    const tools = widgetTools(db, run3.id, "auto", undefined, undefined, files);
    checkToolDescriptions(
      tools.map((tool) => ({
        function: limitToolResult(tool, async () => assert.fail()),
      })),
    );
    const call = async (name: string, args: Record<string, unknown>) => {
      const response = await tools
        .find((t) => t.name === name)!
        .execute(randomUUID(), args);
      const part = response.content[0];
      assert(part.type === "text");
      return JSON.parse(part.text);
    };
    const args = { title: "Large input", summary: "Sample scores", file };
    const created = await call("widget_create", args);
    assert.equal(created.version, 1);
    const page = await call("widget_read", { key: created.key, offset: 50 });
    assert.equal(page.panels[0].rows.length, 25);
    assert.equal(page.panels[0].totalRows, 1200);
    assert.equal(page.nextOffset, 75);
    assert.equal(page.panels[0].rows[0][1], 50);
    const edit = { panel: 0, row: 50, column: 1, value: 199 };
    const target = { key: created.key, version: 1 };
    assert(
      (
        await call("widget_update", {
          ...target,
          edits: [edit, { ...edit, row: 1201 }],
        })
      ).error,
    );
    const before = await readWidget(db, run3.id, created.key);
    assert.equal(before.definition.panels?.[0]?.rows?.[50][1], 50);
    const revised = await call("widget_update", { ...target, edits: [edit] });
    assert.equal(revised.key, created.key);
    const after = await readWidget(db, run3.id, created.key);
    assert.equal(after.definition.panels?.[0]?.rows?.[50][1], 199);
    assert.equal(after.definition.panels?.[0]?.rows?.[1199][1], 1199);
    assert(
      (await call("widget_create", { ...args, file: "/tmp/file.json" })).error,
    );
    assert.deepEqual(
      widgetTools(db, run3.id, "text").map((t) => t.name),
      ["widget_read"],
    );
    await finish(run3.id);
    // Moving is atomic and never creates a chat-specific grant. Old libraries
    // and saved widget preferences are not transferred to new participants.
    const move = base + "/move";
    const access = { email: outsider.id + "@example.org", role: "editor" };
    const ownerOnly = { source: project, members: [] };
    await api(move, ownerOnly, viewer, 403);
    await api(
      move,
      {
        ...ownerOnly,
        name: "Failed move",
        members: [access, { email: "missing@example.org", role: "viewer" }],
      },
      user,
      404,
    );
    assert.equal((await api("/projects")).projects.length, 1);
    assert.equal((await api(base)).conversation.project_id, project);
    const privateFile = randomUUID();
    await sql`INSERT INTO files(id,organization_id,owner_id,project_id,name,size,media_type,status,object_key,text_content)
      VALUES(${privateFile},${org},${user.id},${project},'original.txt',3,'text/plain','ready',${privateFile},'old')`.execute(
      db,
    );
    await sql`INSERT INTO message_attachments(message_id,file_id) VALUES(${selected.id},${privateFile})`.execute(
      db,
    );
    const attachments = async (person = user) =>
      (await api(base, undefined, person)).messages.find(
        (m: { id: string }) => m.id === selected.id,
      ).attachments;
    assert.equal((await attachments()).length, 1);
    const switched = await api(move, {
      source: project,
      name: "Team",
      members: [access],
    });
    assert(switched.projectId);
    assert.deepEqual(await attachments(outsider), []);
    assert.equal(
      (await api("/projects", undefined, outsider)).projects[0].shared,
      true,
    );
    await api(path, undefined, viewer, 404);
    const shared = await api(path, undefined, outsider);
    assert.equal(shared.comments[0].body, "Check March");
    assert.deepEqual(shared.state, {});
    await api(
      path + "/comments",
      { parent: comment.id, body: "Confirmed" },
      outsider,
    );
    const back = {
      source: switched.projectId,
      projectId: project,
      members: [],
    };
    await api(move, { source: switched.projectId, members: [] }, outsider, 403);
    await api(move, back, user, 409);
    assert.equal((await api(base)).conversation.project_id, switched.projectId);
    await api(move, {
      ...back,
      members: [{ email: viewer.id + "@example.org", role: "viewer" }],
    });
    await api(path, undefined, outsider, 404);
    assert.equal((await api(path, undefined, viewer)).comments.length, 2);
    await api(move, ownerOnly);
    await api(base, undefined, viewer, 404);
    assert.equal((await api(base)).conversation.project_id, null);
    await api(move, {
      source: "",
      projectId: project,
      members: [{ email: viewer.id + "@example.org", role: "viewer" }],
    });
    assert.equal(
      (await api(base, undefined, viewer)).conversation.accessRole,
      "viewer",
    );
    assert.equal((await api(path)).state[0].filters[0], "March");
    assert.equal((await attachments(viewer)).length, 1);
    await sql`DELETE FROM project_members WHERE user_id=${viewer.id}`.execute(
      db,
    );
    await api(path, undefined, viewer, 404);
  } finally {
    await app.close();
    await db.destroy();
    await root.query("DROP DATABASE " + name);
    await root.end();
  }
});
