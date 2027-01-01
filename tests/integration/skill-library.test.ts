import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  readFile,
  mkdtemp,
  mkdir,
  writeFile,
  rm,
  symlink,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Fastify from "fastify";
import { Pool } from "pg";
import { createDatabase, migrate, sql, migrator } from "@runoza/db";
import { newSession } from "@runoza/auth";
import { syncSkillLibrary } from "@runoza/resources";
import { PiAgentRuntime } from "@runoza/agent";
import { executeRun } from "@runoza/chat";
import type { StorageService } from "@runoza/storage";
import type { LibraryEntry } from "@runoza/contracts";
import { createApp } from "../../apps/server/src/app.ts";
test(
  "Skill library: managed sources, defaults, personal choices, visibility, chat tools and rollback",
  { timeout: 90000 },
  async () => {
    assert.ok(process.env.TEST_DATABASE_URL);
    const root = new Pool({ connectionString: process.env.TEST_DATABASE_URL }),
      name = "library_" + randomUUID().replaceAll("-", "");
    await root.query("CREATE DATABASE " + name);
    const uri = new URL(process.env.TEST_DATABASE_URL!);
    uri.pathname = "/" + name;
    const db = createDatabase(uri.href),
      key = "ab".repeat(32),
      origin = "http://localhost:53019";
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
    const tmp = await mkdtemp(join(tmpdir(), "runoza-skills-"));
    const llm = Fastify();
    try {
      assert.ifError((await migrator(db).migrateToLatest()).error);
      const org = (
        await sql<{
          id: string;
        }>`INSERT INTO organizations(name) VALUES ('Library tests') RETURNING id`.execute(
          db,
        )
      ).rows[0]!.id;
      await sql`INSERT INTO feature_flags(organization_id,flags) VALUES (${org}::uuid,'{"chat":true,"code":true,"files":true,"skills":true,"mcp":true}')`.execute(
        db,
      );
      await sql`INSERT INTO assistant_settings(organization_id,title_mode) VALUES (${org}::uuid,'off')`.execute(
        db,
      );
      async function actor(admin = false) {
        const id = (
          await sql<{
            id: string;
          }>`INSERT INTO users(email,name,system_admin) VALUES (${randomUUID() + "@example.test"},'Test',${admin}) RETURNING id`.execute(
            db,
          )
        ).rows[0]!.id;
        await sql`INSERT INTO memberships(organization_id,user_id,role) VALUES (${org}::uuid,${id}::uuid,${admin ? "org_admin" : "member"})`.execute(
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
      const admin = await actor(true),
        alice = await actor(),
        bob = await actor();
      await app.ready();
      async function call(
        u: typeof alice,
        path: string,
        method: "GET" | "POST" | "PUT" | "PATCH" = "GET",
        payload?: any,
        status = 200,
      ) {
        const r = await app.inject({
          url: "/api/v1" + path,
          method,
          headers: u.headers,
          payload,
        });
        assert.equal(r.statusCode, status, r.body);
        return r.json();
      }

      const path = "/skills/library";
      const list = async (user = alice): Promise<LibraryEntry[]> =>
        (await call(user, path)).items;
      const item = async (name: string, user = alice) =>
        (await list(user)).find((x) => x.name === name)!;
      const preference = (
        user: typeof alice,
        id: string,
        action: string,
        enabled: boolean | null,
        pinned = false,
        status = 200,
      ) =>
        call(user, path + "/" + id, "PUT", { action, enabled, pinned }, status);
      const file = join(tmp, "SKILL.md");
      const manifest =
        "---\nname: local-guide\ndescription: Check the widget\n---\n";
      await writeFile(file, manifest + "LOCAL_V1");
      await mkdir(join(tmp, "scripts"));
      const helper = join(tmp, "scripts", "parse.py");
      await writeFile(helper, "print(123)");
      await writeFile(join(tmp, "scripts", "SKILLSET.json"), "{}");
      await writeFile(
        join(tmp, "SKILLSET.json"),
        JSON.stringify({
          name: "local-set",
          category: "Local",
          description: "Widget checklist",
          skills: ["local-guide"],
        }),
      );
      await symlink(tmp, join(tmp, "loop"));
      assert.deepEqual((await syncSkillLibrary(db, org, [tmp])).errors, []);
      const initial = await list();
      assert.equal(initial.length, 32);
      assert.ok(
        (await item("Data analysis")).members.includes(
          (await item("widgets")).id,
        ),
      );
      assert.equal(
        initial.filter((x) => x.source === "builtin" && x.enabled && x.pinned)
          .length,
        30,
      );
      const office = await item("Office documents"),
        pdf = await item("pdf");
      assert.equal(office.members.length, 5);
      const slides = await item("presentations");
      assert.ok(office.members.includes(slides.id));
      const generator = await app.inject({
        url:
          "/api/v1/skills/versions/" +
          slides.versionId +
          "/resource?path=scripts%2Fdeck.py",
        headers: bob.headers,
      });
      assert.equal(generator.statusCode, 200);
      assert.equal(
        generator.body,
        await readFile(
          "packages/agent/src/skills/presentations/scripts/deck.py",
          "utf8",
        ),
      );
      assert.ok(office.members.includes(pdf.id));
      const local = await item("local-guide");
      assert.equal(local.enabled, false);
      await syncSkillLibrary(db, org, [tmp]);
      assert.equal((await item("local-guide")).versionId, local.versionId);
      const resource = (version: string) =>
        app.inject({
          url:
            "/api/v1/skills/versions/" +
            version +
            "/resource?path=scripts%2Fparse.py",
          headers: bob.headers,
        });
      assert.equal((await resource(local.versionId!)).body, "print(123)");
      await writeFile(helper, "print(456)");
      await syncSkillLibrary(db, org, [tmp]);
      const updated = await item("local-guide");
      assert.equal(updated.version, 2);
      assert.equal((await resource(updated.versionId!)).body, "print(456)");
      assert.equal((await resource(local.versionId!)).body, "print(123)");
      await writeFile(file, manifest + "LOCAL_V2");
      await syncSkillLibrary(db, org, [tmp]);
      assert.equal((await item("local-guide")).version, 3);
      assert.equal(
        (await call(alice, "/skills/versions/" + local.versionId)).content,
        "LOCAL_V1",
      );
      assert.deepEqual(
        (await syncSkillLibrary(db, org, [tmp, join(tmp, "loop")])).errors,
        [],
      );
      await writeFile(
        file,
        manifest.replace("Check the widget", '"Bad\\0label"') + "V3",
      );
      assert.deepEqual((await syncSkillLibrary(db, org, [tmp])).errors, [tmp]);
      await writeFile(file, "invalid");
      assert.deepEqual((await syncSkillLibrary(db, org, [tmp])).errors, [tmp]);
      assert.equal((await item("local-guide")).version, 3);
      await syncSkillLibrary(db, org, []);
      assert.equal(await item("local-guide"), undefined);
      await call(
        alice,
        "/skills/versions/" + local.versionId,
        "GET",
        undefined,
        404,
      );
      await call(alice, "/admin/skill-directories", "GET", undefined, 403);
      await call(admin, "/admin/skill-directories/refresh", "POST", {});
      await preference(alice, office.id, "defaults", false, false, 403);
      await preference(admin, office.id, "defaults", false);
      assert.equal((await item("pdf")).enabled, false);
      await preference(alice, office.id, "install", true, true);
      assert.equal((await item("pdf")).pinned, true);
      assert.equal((await item("pdf", bob)).enabled, false);
      await preference(alice, pdf.id, "install", false);
      assert.equal((await item("pdf")).enabled, false);
      await preference(alice, pdf.id, "install", null);
      assert.equal((await item("pdf")).enabled, true);
      await preference(alice, office.id, "install", null);
      assert.equal((await item("pdf")).enabled, false);
      await preference(admin, office.id, "defaults", true, true);
      await preference(admin, pdf.id, "defaults", false);
      assert.equal((await item("pdf")).enabled, false);
      await preference(admin, pdf.id, "defaults", null);
      assert.equal((await item("pdf")).pinned, true);

      const fields = {
        name: "Widget",
        description: "Widget assembly",
        category: "Automation",
      };
      const personal = await call(alice, "/skills", "POST", {
        name: "Private",
        description: "",
        visibility: "personal",
        content: "PRIVATE",
      });
      await call(
        alice,
        path,
        "POST",
        { ...fields, members: [personal.id] },
        400,
      );
      await call(alice, path, "POST", { ...fields, members: [office.id] }, 400);
      await call(
        alice,
        path,
        "POST",
        { ...fields, members: [pdf.id], content: "ambiguous" },
        400,
      );
      await call(
        alice,
        path,
        "POST",
        { ...fields, category: "Free form", content: "DOC" },
        400,
      );
      const single = await call(alice, path, "POST", {
        ...fields,
        content: "UNIQUE_INSTRUCTIONS",
      });
      const collection = await call(alice, path, "POST", {
        ...fields,
        name: "Widgets",
        description: "## Widgets\n\n- **Inspect** widgets",
        members: [single.id],
      });
      assert.equal((await item("Widgets", bob)).enabled, false);
      assert.equal((await item("Widget", bob)).author, "Test");
      await preference(bob, collection.id, "like", true);
      await preference(bob, collection.id, "like", true);
      assert.equal((await item("Widgets")).likes, 1);
      assert.equal((await item("Widgets")).liked, false);
      await preference(bob, collection.id, "like", false);
      assert.equal((await item("Widgets")).likes, 0);
      await preference(bob, single.id, "like", true);
      await preference(admin, collection.id, "defaults", true, true);
      assert.equal((await item("Widget", bob)).pinned, true);
      await preference(admin, collection.id, "defaults", false);

      const overlap = await call(alice, path, "POST", {
        ...fields,
        name: "Related",
        members: [single.id],
      });
      await preference(bob, collection.id, "install", true, true);
      await preference(bob, overlap.id, "install", true, false);
      assert.equal((await item("Widget", bob)).pinned, true);
      await preference(bob, collection.id, "install", false);
      assert.equal((await item("Widget", bob)).enabled, true);
      assert.equal((await item("Widget", bob)).pinned, false);
      await preference(bob, single.id, "install", false);
      assert.equal((await item("Widget", bob)).enabled, false);
      for (const id of [single.id, collection.id, overlap.id])
        await preference(bob, id, "install", null);

      const scripted = [
        ["skills_search", { query: "widget" }],
        ["skills_install", { name: "Widgets", pin: true }],
        ["run_skill", { name: "Widget", input: "REVIEW_INSTALLED_WIDGET" }],
        [
          "skills_publish",
          { ...fields, name: "Shared by agent", content: "public example" },
        ],
        [
          "skills_publish",
          { ...fields, name: "Shared collection", members: ["Widget"] },
        ],
        null,
        [
          "skills_publish",
          { ...fields, name: "Published in full", members: ["Widget"] },
        ],
      ] as const;
      let calls = 0;
      const prompts: string[] = [],
        childPrompts: string[] = [];
      llm.post("/v1/chat/completions", async (req, reply) => {
        const body = req.body as any;
        const child =
          body.messages.find((m: { role: string }) => m.role === "user")
            ?.content === "REVIEW_INSTALLED_WIDGET";
        (child ? childPrompts : prompts).push(JSON.stringify(body.messages));
        const pair = child ? null : scripted[calls++];
        const next = pair
          ? { name: pair[0], arguments: JSON.stringify(pair[1]) }
          : null;
        reply.header("content-type", "text/event-stream");
        const chunk = (delta: unknown, finish_reason: string | null) =>
          "data: " +
          JSON.stringify({
            id: "fixture",
            object: "chat.completion.chunk",
            created: 1,
            model: "fixture",
            choices: [{ index: 0, delta, finish_reason }],
          }) +
          "\n\n";
        return (
          chunk(
            next
              ? {
                  tool_calls: [
                    {
                      index: 0,
                      id: "tool-" + calls,
                      type: "function",
                      function: next,
                    },
                  ],
                }
              : { content: child ? "WIDGET_REVIEWED" : "LIBRARY_OK" },
            null,
          ) +
          chunk({}, next ? "tool_calls" : "stop") +
          "data: [DONE]\n\n"
        );
      });

      const endpoint = await llm.listen({ host: "127.0.0.1", port: 0 });
      const provider = (
        await call(admin, "/admin/providers", "POST", {
          name: "Fixture",
          kind: "compatible",
          baseUrl: endpoint + "/v1",
          apiKey: "fixture",
          models: ["fixture"],
          enabled: true,
        })
      ).id;
      const c = await call(bob, "/conversations", "POST", { title: "Catalog" });
      const run = await call(bob, "/conversations/" + c.id + "/runs", "POST", {
        requestId: randomUUID(),
        providerId: provider,
        model: "fixture",
        content:
          "Install widgets, run Widget and publish the demonstration skill and collection.",
      });
      const runtime = new PiAgentRuntime(
        db,
        {
          async acquire() {
            throw Error("unexpected workspace");
          },
          async sweep() {},
        },
        {} as StorageService,
        key,
      );
      let finished = false;
      const work = executeRun(db, key, run.id, runtime).finally(() => {
        finished = true;
      });
      let reviewed = 0;
      const until = Date.now() + 40000;
      while (!finished && Date.now() < until) {
        const pending = (
          await sql<{
            id: string;
          }>`SELECT id FROM code_actions WHERE run_id=${run.id}::uuid AND status='pending' AND tool='skills_publish'`.execute(
            db,
          )
        ).rows[0];
        if (pending) {
          await call(bob, "/runs/" + run.id + "/approval", "POST", {
            actionId: pending.id,
            allow: reviewed === 0,
          });
          reviewed++;
        }
        await new Promise((resolve) => setTimeout(resolve, 80));
      }
      if (!finished) await call(bob, "/runs/" + run.id + "/cancel", "POST", {});
      await work;
      assert.equal(reviewed, 2);
      assert.equal(childPrompts.length, 1);
      assert.match(childPrompts[0]!, /UNIQUE_INSTRUCTIONS/);
      assert.match(childPrompts[0]!, /Active skill/);
      assert.doesNotMatch(childPrompts[0]!, /Pinned skills\./);
      assert.ok(
        prompts.every((prompt) => !prompt.includes("UNIQUE_INSTRUCTIONS")),
      );
      assert.ok(prompts.some((prompt) => prompt.includes("WIDGET_REVIEWED")));
      assert.match(prompts[0]!, /bug-fix/);
      assert.ok(prompts[0]!.includes(slides.description));
      assert.ok(!prompts[0]!.includes(slides.versionId!));
      assert.equal(
        prompts[0]!.match(/Prefer the most specific skill/g)?.length,
        1,
      );
      assert.doesNotMatch(prompts[0]!, /skills_read/);
      assert.doesNotMatch(
        prompts[0]!,
        /UNIQUE_INSTRUCTIONS|Widget assembly|Establish the contract/,
      );
      assert.match(prompts[1]!, /Widgets/);
      for (const prompt of prompts.slice(0, 3)) {
        assert.match(prompt, /\[\d+\]\{name,description\}:/);
        assert.doesNotMatch(prompt, /UNIQUE_INSTRUCTIONS/);
        assert.ok(!prompt.includes(single.versionId));
      }
      assert.ok(await item("Shared by agent"));
      assert.equal(await item("Shared collection"), undefined);
      assert.equal((await item("Widget", bob)).pinned, true);
      const state = await call(bob, "/conversations/" + c.id);
      assert.equal(state.runs[0].status, "completed");
      await call(bob, "/conversations/" + c.id + "/preferences", "PATCH", {
        approvalMode: "full",
      });
      const second = await call(
        bob,
        "/conversations/" + c.id + "/runs",
        "POST",
        {
          requestId: randomUUID(),
          providerId: provider,
          model: "fixture",
          approvalMode: "full",
          content: "Publish the set in full access.",
        },
      );
      await executeRun(db, key, second.id, runtime);
      assert.deepEqual((await item("Published in full")).members, [single.id]);
      await sql`UPDATE feature_flags SET flags=flags||'{"skills":false}' WHERE organization_id=${org}::uuid`.execute(
        db,
      );
      assert.equal((await item("pdf")).available, false);
      await preference(bob, collection.id, "install", true, false, 403);
      await call(alice, path, "POST", { ...fields, content: "hidden" }, 403);
      await sql`UPDATE feature_flags SET flags=flags||'{"skills":true}' WHERE organization_id=${org}::uuid`.execute(
        db,
      );
      const down = await migrator(db).migrateDown();
      assert.ifError(down.error);
      await migrate(db);
      await syncSkillLibrary(db, org, []);
      assert.equal((await item("Widget")).id, single.id);
    } finally {
      await llm.close();
      await app.close();
      await db.destroy();
      await root.query("DROP DATABASE " + name + " WITH (FORCE)");
      await root.end();
      await rm(tmp, { recursive: true, force: true });
    }
  },
);
