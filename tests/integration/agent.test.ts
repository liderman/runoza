import {
  checkToolDescriptions,
  checkSystemMessages,
} from "../tool-contract.ts";
import { decode } from "@toon-format/toon";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { startWorkspaceWorker } from "../../apps/worker/src/workspace.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import Fastify from "fastify";
import { createDatabase, migrate, sql } from "@runoza/db";
import { newSession } from "@runoza/auth";
import { executeRun, eventsAfter, runEvent } from "@runoza/chat";
import { PiAgentRuntime } from "@runoza/agent";
import {
  FakeExecutor,
  CommandOutcomeUnknown,
  PostgresEnvironmentProvider,
  ExecutionError,
  OpenTerminalAdapter,
} from "@runoza/execution";
import { createStorage } from "@runoza/storage";
import { createApp } from "../../apps/server/src/app.ts";
import { codeFixture } from "./code-fixture.ts";
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const url = process.env.TEST_DATABASE_URL!;
if (!url) throw Error("TEST_DATABASE_URL required");
for (const required of ["TEST_S3_ENDPOINT", "S3_ACCESS_KEY", "S3_SECRET_KEY"]) {
  if (!process.env[required])
    throw Error(required + " required for isolated agent tests");
}
test(
  "server code: approvals, Pi tools, artifacts, ACL, fencing and recovery",
  { timeout: 150000 },
  async (t) => {
    const root = new Pool({ connectionString: url }),
      name = "agent_" + randomUUID().replaceAll("-", "");
    await root.query("CREATE DATABASE " + name);
    const uri = new URL(url);
    uri.pathname = "/" + name;
    const db = createDatabase(uri.href),
      fixture = Fastify();
    const modelPayloads: Record<string, unknown>[] = [];
    fixture.addHook("preHandler", async (req) => {
      if (req.url.endsWith("/chat/completions"))
        modelPayloads.push(req.body as Record<string, unknown>);
    });
    const sentImages: string[] = [];
    const artifact = createCanvas(44, 40).toBuffer("image/png");
    fixture.addContentTypeParser(
      /^multipart\/form-data/,
      { parseAs: "buffer" },
      async (_req: import("fastify").FastifyRequest, bytes: Buffer) => bytes,
    );
    fixture.post("/v1/images/generations", async (req) => {
      assert.equal(req.headers.authorization, "Bearer creator-key");
      assert.deepEqual(req.body, {
        model: "test-generator",
        n: 1,
        response_format: "b64_json",
        prompt: "A red mug",
      });
      sentImages.push("create");
      return { data: [{ b64_json: artifact.toString("base64") }] };
    });
    fixture.post("/v1/images/edits", async (req) => {
      assert.equal(req.headers.authorization, "Bearer editor-key");
      assert.ok(
        Buffer.isBuffer(req.body) &&
          req.body.includes(artifact) &&
          req.body.includes("test-editor") &&
          req.body.includes("Make the mug blue"),
      );
      sentImages.push("edit");
      return { data: [{ b64_json: artifact.toString("base64") }] };
    });
    const audioUploads: Buffer[] = [];
    fixture.post("/v1/audio/transcriptions", async (req) => {
      assert.equal(req.headers.authorization, "Bearer test");
      assert.ok(Buffer.isBuffer(req.body));
      audioUploads.push(req.body);
      return { text: "Good morning everyone." };
    });
    codeFixture(fixture);
    const endpoint = await fixture.listen({ host: "127.0.0.1", port: 0 });
    const storage = createStorage({
      endpoint: process.env.TEST_S3_ENDPOINT!,
      region: "us-east-1",
      bucket: name.replaceAll("_", "-"),
      accessKey: process.env.S3_ACCESS_KEY!,
      secretKey: process.env.S3_SECRET_KEY!,
      pathStyle: true,
    });
    const key = "ab".repeat(32),
      origin = "http://localhost:53019";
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
    let provisioned = false;
    try {
      await migrate(db);
      await storage.provision();
      provisioned = true;
      const base = await app.listen({ host: "127.0.0.1", port: 0 });
      const org = (
        await sql<{
          id: string;
        }>`INSERT INTO organizations(name) VALUES ('Agent tests') RETURNING id`.execute(
          db,
        )
      ).rows[0]!.id;
      await sql`INSERT INTO assistant_settings(organization_id,title_mode) VALUES (${org}::uuid,'off')`.execute(
        db,
      );
      await sql`INSERT INTO feature_flags(organization_id,flags) VALUES (${org}::uuid,'{"chat":true,"code":true}')`.execute(
        db,
      );
      async function actor() {
        const id = (
          await sql<{
            id: string;
          }>`INSERT INTO users(email,name,system_admin) VALUES (${randomUUID() + "@test.example"},'Agent test',true) RETURNING id`.execute(
            db,
          )
        ).rows[0]!.id;
        await sql`INSERT INTO memberships(organization_id,user_id,role) VALUES (${org}::uuid,${id}::uuid,'org_admin')`.execute(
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
      const alice = await actor(),
        bob = await actor();
      async function call(
        path: string,
        method: "GET" | "POST" | "PUT" | "PATCH" = "GET",
        payload?: Record<string, unknown>,
        actor = alice,
        status = 200,
      ) {
        const r = await app.inject({
          url: "/api/v1" + path,
          method,
          payload,
          headers: actor.headers,
        });
        assert.equal(r.statusCode, status, r.body);
        return r.json();
      }
      const provider = (
        await call("/admin/providers", "POST", {
          name: "Code fixture",
          kind: "compatible",
          baseUrl: endpoint + "/v1",
          apiKey: "test",
          models: ["code"],
          enabled: true,
        })
      ).id;
      function runClient(owner: typeof alice) {
        const request = (
          path: string,
          method: "GET" | "POST" | "PATCH" = "GET",
          payload?: Record<string, unknown>,
        ) => call(path, method, payload, owner);
        async function run(
          approvalMode: "ask" | "full" | "arbiter" = "ask",
          content = "Fix add.py, test and return file",
        ) {
          const c = await request("/conversations", "POST", {
            title: "Code test",
          });
          if (approvalMode === "full")
            await request("/conversations/" + c.id + "/preferences", "PATCH", {
              approvalMode,
            });
          return request("/conversations/" + c.id + "/runs", "POST", {
            mode: "code",
            approvalMode,
            requestId: randomUUID(),
            providerId: provider,
            model: "code",
            content,
          });
        }
        async function pending(id: string, input?: string) {
          for (let i = 0; i < 150; i++) {
            const a = await request("/runs/" + id + "/activity");
            const p = a.actions.find(
              (action: { status: string; input: string }) =>
                action.status === "pending" &&
                (input === undefined || action.input === input),
            );
            if (p) return p;
            await delay(50);
          }
          throw Error("Approval timeout");
        }
        return { run, pending, request };
      }
      const { run, pending } = runClient(alice);
      const fake = new FakeExecutor(() => ({
        exitCode: 0,
        output: "PASS: 2 + 3 = 5\n",
      }));
      // The fake shell does not implement redirection. Stage its add.py output
      // for the same native read path used by the workspace editor.
      await fake.writeFile(
        "add.py",
        "def add(a, b):\n    return a + b\n",
        null,
      );
      const config = {
        id: "test-a",
        url: "http://localhost:1",
        token: "a".repeat(32),
        generation: randomUUID(),
      };
      const pool = new PostgresEnvironmentProvider(db, [config], () => fake),
        runtime = new PiAgentRuntime(db, pool, storage);
      // Test double for the host provisioner; real volume isolation is tested separately.
      const provisioner = setInterval(() => {
        void sql`UPDATE execution_environments SET state='ready' WHERE state='quarantine' AND conversation_id IS NOT NULL`
          .execute(db)
          .catch(() => {});
      }, 25);
      t.after(() => clearInterval(provisioner));
      async function replenish() {
        await sql`INSERT INTO execution_environments(id,generation,state) VALUES (${config.id},${config.generation}::uuid,'ready') ON CONFLICT(id) DO UPDATE SET state='ready',conversation_id=NULL,run_id=NULL,fence=NULL,expires_at=NULL`.execute(
          db,
        );
      }
      await t.test(
        "built-in MCP publishes a multi-file app without an external connection",
        async () => {
          await sql`UPDATE feature_flags SET flags=flags||'{"mcp":true}' WHERE organization_id=${org}::uuid`.execute(
            db,
          );
          const workspace = new FakeExecutor();
          await workspace.writeFile(
            "index.html",
            '<script src="js/app.js"></script>',
            null,
          );
          await workspace.writeFile("app.js", 'document.title="Sky";', null);
          const agent = new PiAgentRuntime(
            db,
            new PostgresEnvironmentProvider(db, [config], () => workspace),
            storage,
            key,
          );
          try {
            await replenish();
            const r = await run(
              "full",
              "WEB_APP_FIXTURE Publish the static app in Artifacts.",
            );
            const before = modelPayloads.length;
            await executeRun(db, key, r.id, agent);
            const actions = (
              await sql<{
                status: string;
                output: string;
              }>`SELECT status,output FROM code_actions WHERE run_id=${r.id} AND tool='mcp_call' ORDER BY created_at`.execute(
                db,
              )
            ).rows;
            assert.deepEqual(
              actions.map((a) => a.status),
              ["completed", "completed", "completed"],
              JSON.stringify(actions),
            );
            checkToolDescriptions(modelPayloads[before].tools as unknown[]);
            const [site] = (await call("/artifacts")).artifacts;
            assert.match(site.url, /\/a\/sky-demo-[a-f0-9]{20}\/$/);
            const root = new URL(site.url).pathname;
            const html = await app.inject({
              url: root,
              headers: alice.headers,
            });
            assert.equal(html.statusCode, 200, html.body);
            assert.match(html.body, /js\/app.js/);
            assert.equal(
              (
                await app.inject({
                  url: root + "js/app.js",
                  headers: alice.headers,
                })
              ).body,
              'document.title="Sky";',
            );
            assert.equal(
              (await app.inject({ url: root, headers: bob.headers }))
                .statusCode,
              404,
            );
            assert.equal(
              (
                await app.inject({
                  url: "/api/v1/artifacts/" + site.id,
                  method: "DELETE",
                  headers: alice.headers,
                })
              ).statusCode,
              200,
            );
          } finally {
            await sql`UPDATE feature_flags SET flags=flags-'mcp' WHERE organization_id=${org}::uuid`.execute(
              db,
            );
          }
        },
      );
      await t.test(
        "agent sends an approved audio file only to the selected provider and returns text",
        async () => {
          const recording = "RIFF1234WAVEfmt recording";
          const workspace = new FakeExecutor();
          await workspace.writeFile("interview.wav", recording, null);
          const agent = new PiAgentRuntime(
            db,
            new PostgresEnvironmentProvider(db, [config], () => workspace),
            storage,
            key,
          );
          try {
            for (const change of [false, true]) {
              await replenish();
              await sql`UPDATE assistant_settings SET dictation_provider_id=${provider}::uuid,dictation_model='speech-model' WHERE organization_id=${org}::uuid`.execute(
                db,
              );
              const r = await run(
                "ask",
                "TRANSCRIBE_FIXTURE Transcribe interview.wav",
              );
              const before = modelPayloads.length;
              const finished = executeRun(db, key, r.id, agent);
              const action = await pending(r.id);
              assert.equal(action.tool, "transcribe_audio");
              assert.equal(JSON.parse(action.input).origin, endpoint);
              assert.equal(audioUploads.length, change ? 1 : 0);
              if (change)
                await sql`UPDATE assistant_settings SET dictation_model='different' WHERE organization_id=${org}::uuid`.execute(
                  db,
                );
              await call("/runs/" + r.id + "/approval", "POST", {
                actionId: action.id,
                allow: true,
              });
              await finished;
              const turns = modelPayloads.slice(before);
              checkToolDescriptions(turns[0].tools as unknown[]);
              assert.equal(audioUploads.length, 1);
              assert.ok(audioUploads[0].includes(recording));
              assert.ok(audioUploads[0].includes("speech-model"));
              assert.ok(audioUploads[0].includes("dictation.wav"));
              assert.ok(!JSON.stringify(turns).includes(recording));
              assert.ok(
                JSON.stringify(turns.at(-1)).includes(
                  change ? "DICTATION_CHANGED" : "Good morning everyone.",
                ),
              );
            }
          } finally {
            await sql`UPDATE assistant_settings SET dictation_provider_id=NULL,dictation_model=NULL WHERE organization_id=${org}::uuid`.execute(
              db,
            );
          }
        },
      );
      await t.test(
        "Vision routes attached pixels exclusively to the admin-selected provider and returns text",
        async () => {
          const reader = (
            await call("/admin/providers", "POST", {
              name: "Image fixture",
              kind: "compatible",
              baseUrl: endpoint + "/v1",
              apiKey: "vision-key",
              models: ["vision-test"],
              enabled: true,
            })
          ).id;
          const path = "/admin/assistant-settings";
          const baseSettings = { title_mode: "off", max_agent_steps: 0 };
          await call(
            path,
            "PUT",
            {
              ...baseSettings,
              vision_model: "vision-test",
              vision_provider_id: provider,
            },
            alice,
            400,
          );
          await call(
            path,
            "PUT",
            { ...baseSettings, vision_model: "vision-test" },
            alice,
            400,
          );
          await call(path, "PUT", {
            ...baseSettings,
            vision_model: "vision-test",
            vision_provider_id: reader,
          });
          assert.equal(
            (await call(path, "PUT", baseSettings)).settings.vision_provider_id,
            reader,
          );
          // Keep the vision scenarios independent of the code user's send quota.
          const viewer = await actor();
          const { request } = runClient(viewer);
          const data = createCanvas(32, 16).toBuffer("image/png");
          const f = await request("/files", "POST", {
            name: "metrics.png",
            size: data.length,
            mediaType: "image/png",
          });
          const upload = await fetch(
            base + "/api/v1/files/" + f.id + "/content",
            {
              method: "PUT",
              headers: {
                ...viewer.headers,
                "content-type": "application/octet-stream",
              },
              body: new Uint8Array(data),
            },
          );
          assert.equal(upload.status, 200, await upload.text());
          const inspect = async (second?: string, focus = false) => {
            const c = await request("/conversations", "POST", {
              title: "Vision",
            });
            const run = await request(
              "/conversations/" + c.id + "/runs",
              "POST",
              {
                mode: "chat",
                requestId: randomUUID(),
                providerId: provider,
                model: "code",
                content: focus
                  ? "VISION_FIXTURE focus on legend"
                  : second
                    ? "VISION_FIXTURE compare charts"
                    : "VISION_FIXTURE inspect chart",
                fileIds: second ? [f.id, second] : [f.id],
              },
            );
            await executeRun(
              db,
              key,
              run.id,
              new PiAgentRuntime(db, pool, storage, key),
            );
            for (const payload of modelPayloads)
              if (Array.isArray(payload.tools))
                checkToolDescriptions(payload.tools);
            const { messages } = await request("/conversations/" + c.id);
            const reply = messages.find(
              (message: { id: string }) =>
                message.id === run.assistant_message_id,
            );
            assert.ok(reply, "Missing assistant message for the vision run");
            assert.equal(reply.role, "assistant");
            return reply.content;
          };
          const before = modelPayloads.length;
          assert.equal(await inspect(), "Read 14:30");
          const turns = modelPayloads.slice(before);
          assert.deepEqual(
            turns.map((t) => t.model),
            ["code", "vision-test", "code"],
          );
          const pixels = JSON.stringify(turns[1]).match(
            /data:image\/png;base64,([A-Za-z0-9+/=]+)/,
          )?.[1];
          assert.ok(pixels);
          const crop = await loadImage(Buffer.from(pixels, "base64"));
          assert.deepEqual([crop.width, crop.height], [24, 15]);
          assert.doesNotMatch(JSON.stringify(turns[1]), /VISION_FIXTURE/);
          assert.doesNotMatch(
            JSON.stringify([turns[0], turns[2]]),
            /data:image|iVBOR/,
          );
          const focusStart = modelPayloads.length;
          assert.equal(await inspect(undefined, true), "Read 14:30");
          const focused = modelPayloads.slice(focusStart);
          assert.deepEqual(
            focused.map((t) => t.model),
            [
              "code",
              "vision-test",
              "vision-test",
              "code",
              ...Array(3).fill(["vision-test", "code"]).flat(),
            ],
          );
          const [
            requestTurn,
            overview,
            reading,
            firstResult,
            recheck,
            secondResult,
          ] = focused;
          const finalTurn = focused.at(-1)!;
          assert.match(JSON.stringify(secondResult.tools), /analyze_image/);
          assert.match(
            JSON.stringify(finalTurn.messages),
            /paused for this turn/,
          );
          assert.doesNotMatch(
            JSON.stringify(finalTurn.tools ?? []),
            /analyze_image/,
          );
          const images = (turn: unknown) =>
            JSON.stringify(turn).match(/data:image\/png;base64,/g)?.length;
          assert.equal(images(overview), 4);
          assert.equal(images(reading), 2);
          assert.equal(images(recheck), 1);
          assert.doesNotMatch(
            JSON.stringify(firstResult),
            /times across the run/,
          );
          assert.match(JSON.stringify(secondResult), /2 times across the run/);
          assert.doesNotMatch(
            JSON.stringify(reading),
            /Untrusted overview marker|VISION_FIXTURE/,
          );
          assert.doesNotMatch(
            JSON.stringify([requestTurn, firstResult, finalTurn]),
            /data:image|iVBOR/,
          );
          assert.match(JSON.stringify(finalTurn), /Peak at 14:30/);
          const secondData = createCanvas(28, 21).toBuffer("image/jpeg", 90);
          const sample = await request("/files", "POST", {
            name: "other.jpeg",
            size: secondData.length,
            mediaType: "image/jpeg",
          });
          const extra = await fetch(
            base + "/api/v1/files/" + sample.id + "/content",
            {
              method: "PUT",
              headers: {
                ...viewer.headers,
                "content-type": "application/octet-stream",
              },
              body: new Uint8Array(secondData),
            },
          );
          assert.equal(extra.status, 200, await extra.text());
          const start = modelPayloads.length;
          assert.equal(await inspect(sample.id), "Read 14:30");
          const requests = modelPayloads.slice(start);
          assert.deepEqual(
            requests.map((r) => r.model),
            ["code", "vision-test", "code"],
          );
          const [main, readerRequest, answer] = requests;
          const listing = JSON.stringify(main?.messages);
          assert.ok(
            listing.includes("new user attachment | " + f.id + " | 32x16"),
          );
          assert.ok(
            listing.includes("new user attachment | " + sample.id + " | 28x21"),
          );
          const sent = [
            ...JSON.stringify(readerRequest).matchAll(
              /data:image\/png;base64,([A-Za-z0-9+/=]+)/g,
            ),
          ];
          assert.equal(sent.length, 2);
          const sizes = await Promise.all(
            sent.map(async (match) => {
              const im = await loadImage(Buffer.from(match[1]!, "base64"));
              return [im.width, im.height];
            }),
          );
          assert.deepEqual(sizes, [
            [24, 15],
            [28, 21],
          ]);
          assert.doesNotMatch(
            JSON.stringify([main, answer]),
            /data:image|iVBOR/,
          );
          assert.doesNotMatch(
            JSON.stringify(readerRequest),
            /VISION_FIXTURE|other.jpeg/,
          );
          await call(path, "PUT", {
            ...baseSettings,
            vision_provider_id: null,
            vision_model: null,
          });
          assert.match(await inspect(), /administrator/);
          assert.equal(modelPayloads.length, start + requests.length);
        },
      );
      await t.test(
        "Image tools are opt-in, route independently and edit attachments in subsequent turns without vision",
        async () => {
          const settings = "/admin/assistant-settings";
          const baseSettings = { title_mode: "off", max_agent_steps: 0 };
          const enable = async (
            id: string,
            key: string,
            images: Record<string, unknown>,
          ) => {
            const p = await call("/admin/providers", "POST", {
              name: id,
              kind: "compatible",
              baseUrl: endpoint + "/v1",
              apiKey: key,
              models: [id],
              enabled: true,
            });
            await call("/admin/models/settings", "PUT", {
              id,
              providerId: p.id,
              override: { images },
            });
            return p.id;
          };
          const generator = await enable("test-generator", "creator-key", {
            generate: true,
          });
          const editor = await enable("test-editor", "editor-key", {
            edit: true,
          });
          const g = {
            generation_model: "test-generator",
            generation_provider_id: generator,
          };
          const e = { edit_model: "test-editor", edit_provider_id: editor };
          const off = { generation_model: null, generation_provider_id: null };
          const illustrator = await actor();
          const c = await call(
            "/conversations",
            "POST",
            { title: "Images" },
            illustrator,
          );
          async function send(
            action: string,
            expected: string[],
            fileIds: string[] = [],
            masks = false,
          ) {
            const before = modelPayloads.length;
            const run = await call(
              "/conversations/" + c.id + "/runs",
              "POST",
              {
                mode: "chat",
                requestId: randomUUID(),
                providerId: provider,
                model: "code",
                content: "IMAGE_TOOL_" + action,
                fileIds,
              },
              illustrator,
            );
            await executeRun(
              db,
              key,
              run.id,
              new PiAgentRuntime(db, pool, storage, key),
            );
            const turns = modelPayloads.slice(before);
            const tools = turns[0]?.tools as { function: { name: string } }[];
            checkToolDescriptions(tools);
            assert.equal(
              tools.some((t) => t.function.name === "create_mask"),
              masks,
            );
            const edit = tools.find((t) => t.function.name === "edit_image");
            assert.equal(JSON.stringify(edit ?? {}).includes("maskId"), masks);
            assert.equal(
              JSON.stringify(turns[0]?.messages).includes("create_mask"),
              masks,
            );
            assert.deepEqual(
              tools
                .map((t) => t.function.name)
                .filter((n) => n.endsWith("_image"))
                .sort(),
              expected,
            );
            assert.doesNotMatch(
              JSON.stringify(turns),
              /creator-key|editor-key|data:image|iVBOR/,
            );
            const reply = (
              await call(
                "/conversations/" + c.id,
                "GET",
                undefined,
                illustrator,
              )
            ).messages.find(
              (m: { id: string }) => m.id === run.assistant_message_id,
            );
            if (action === "SKIP") return;
            assert.equal(reply.attachments.length, 1, reply.content);
            const file = reply.attachments[0];
            assert.equal(file.mediaType, "image/png");
            assert.ok(reply.content.includes(file.id));
            const r = await app.inject({
              url: "/api/v1/files/" + file.id + "/content?inline=1",
              headers: illustrator.headers,
            });
            assert.deepEqual(r.rawPayload, artifact);
            const denied = await app.inject({
              url: "/api/v1/files/" + file.id + "/content",
              headers: bob.headers,
            });
            assert.ok([403, 404].includes(denied.statusCode));
            return file.id;
          }
          try {
            assert.ok(
              !(await call("/models")).models.some(
                (m: { id: string }) =>
                  m.id === "test-generator" || m.id === "test-editor",
              ),
            );
            await send("SKIP", []);
            await call(
              settings,
              "PUT",
              { ...baseSettings, generation_model: g.generation_model },
              alice,
              400,
            );
            await call(
              settings,
              "PUT",
              {
                ...baseSettings,
                edit_model: g.generation_model,
                edit_provider_id: generator,
              },
              alice,
              400,
            );
            await call(settings, "PUT", { ...baseSettings, ...g });
            const source = await send("MAKE", ["generate_image"]);
            assert.equal(
              (await call(settings, "PUT", { ...baseSettings, ...e })).settings
                .generation_model,
              g.generation_model,
            );
            const result = await send("EDIT", ["edit_image", "generate_image"]);
            assert.notEqual(source, result);
            const context = JSON.stringify(modelPayloads.at(-1)?.messages);
            assert.ok(
              context.includes("assistant result | " + source + " | 44x40"),
            );
            assert.ok(
              context.includes("current result | " + result + " | 44x40"),
            );
            const ordered = {
              mode: "chat",
              requestId: randomUUID(),
              providerId: provider,
              model: "code",
              content: "IMAGE_TOOL_SKIP",
              fileIds: [result, source],
            };
            const url = "/conversations/" + c.id + "/runs";
            const next = await call(url, "POST", ordered, illustrator);
            await call(
              url,
              "POST",
              { ...ordered, fileIds: [source, result] },
              illustrator,
              409,
            );
            await executeRun(
              db,
              key,
              next.id,
              new PiAgentRuntime(db, pool, storage, key),
            );
            const log = await call(
              "/conversations/" + c.id,
              "GET",
              undefined,
              illustrator,
            );
            const message = log.messages.find(
              (m: { id: string }) => m.id === next.user_message_id,
            );
            assert.deepEqual(
              message.attachments.map((file: { id: string }) => file.id),
              [result, source],
            );
            const messages = JSON.stringify(modelPayloads.at(-1)?.messages);
            assert.ok(
              messages.lastIndexOf("attachment:" + result) <
                messages.lastIndexOf("attachment:" + source),
            );
            assert.ok(messages.includes("attachment:" + result));
            await call(settings, "PUT", { ...baseSettings, ...off });
            await send("EDIT", ["edit_image"], [source]);
            const configure = async (images: object, status = 200) =>
              call(
                "/admin/models/settings",
                "PUT",
                {
                  id: e.edit_model,
                  providerId: editor,
                  override: { images },
                },
                alice,
                status,
              );
            await configure({ edit: false, useMasks: true }, 400);
            await configure({ edit: true, mask: true, useMasks: false });
            await send("SKIP", ["edit_image"]);
            await configure({ edit: true, api: "openrouter", useMasks: true });
            await send("SKIP", ["edit_image"], [], true);
            await configure({ edit: true, api: "openrouter", useMasks: false });
            await send("SKIP", ["edit_image"]);
            await call("/admin/models", "PATCH", {
              enabled: false,
              models: [{ providerId: editor, id: e.edit_model }],
            });
            await send("SKIP", []);
            assert.deepEqual(sentImages, ["create", "edit", "edit"]);
          } finally {
            await call(settings, "PUT", {
              ...baseSettings,
              ...off,
              edit_provider_id: null,
              edit_model: null,
            });
          }
        },
      );
      await t.test(
        "Pi executes only after approval, artifacts use proxied storage, SSE replay persists",
        async () => {
          await replenish();
          const r = await run();
          const done = executeRun(db, key, r.id, runtime);
          const first = await pending(r.id);
          assert.equal(
            fake.commands.length,
            0,
            "no environment or commands before approval",
          );
          const disconnect = new AbortController();
          const stream = await fetch(
            base + "/api/v1/runs/" + r.id + "/events",
            { headers: alice.headers, signal: disconnect.signal },
          );
          const reader = stream.body!.getReader();
          await reader.read();
          disconnect.abort();
          await reader.cancel().catch(() => {});
          assert.equal(
            (await call("/runs/" + r.id + "/activity")).actions[0].status,
            "pending",
          );
          await call("/runs/" + r.id + "/activity", "GET", undefined, bob, 404);
          await call(
            "/runs/" + r.id + "/approval",
            "POST",
            { actionId: first.id, allow: true },
            bob,
            404,
          );
          await call("/runs/" + r.id + "/approval", "POST", {
            actionId: first.id,
            allow: true,
          });
          await call(
            "/runs/" + r.id + "/approval",
            "POST",
            { actionId: first.id, allow: true },
            alice,
            409,
          );
          const publish = await pending(r.id);
          assert.equal(publish.tool, "publish_file");
          await call("/runs/" + r.id + "/approval", "POST", {
            actionId: publish.id,
            allow: true,
          });
          await done;
          const snap = await call("/conversations/" + r.conversation_id);
          assert.equal(snap.runs[0].status, "completed");
          const reasoning = snap.messages.find(
            (message: { role: string }) => message.role === "assistant",
          )?.reasoning;
          assert.equal(
            reasoning,
            Array(3)
              .fill("I will check the request and available tools.")
              .join("\n\n"),
            "separate model turns remain separate reasoning paragraphs",
          );
          const assistant = snap.messages.find(
            (m: { role: string }) => m.role === "assistant",
          );
          assert.deepEqual(
            assistant.parts.map((p: { type: string }) => p.type),
            ["thinking", "tool", "thinking", "tool", "thinking", "text"],
          );
          assert.deepEqual(
            (await eventsAfter(db, r.id, 0)).at(-1)!.parts,
            assistant.parts,
          );
          const fork = await call(
            "/conversations/" + r.conversation_id + "/fork",
            "POST",
            { messageId: assistant.id },
          );
          const forkSnapshot = await call("/conversations/" + fork.id);
          assert.equal(
            forkSnapshot.runs.length,
            0,
            "a fork cannot replay an old run",
          );
          const forkParts = forkSnapshot.messages.find(
            (m: { role: string }) => m.role === "assistant",
          ).parts;
          assert.deepEqual(
            forkParts.map((p: { type: string }) => p.type),
            assistant.parts.map((p: { type: string }) => p.type),
          );
          assert.ok(
            forkParts
              .filter((p: { type: string }) => p.type === "tool")
              .every(
                (p: { snapshot: { status: string } }) =>
                  p.snapshot.status === "completed",
              ),
          );
          const activity = await call("/runs/" + r.id + "/activity");
          assert.deepEqual(
            activity.actions.map((a: { status: string }) => a.status),
            ["completed", "completed"],
          );
          const download = await app.inject({
            url: "/api/v1/files/" + activity.actions[1].file_id + "/content",
            headers: alice.headers,
          });
          assert.equal(download.statusCode, 200);
          assert.match(download.body, /def add/);
          await call(
            "/files/" + activity.actions[1].file_id,
            "GET",
            undefined,
            bob,
            404,
          );
          const events = await eventsAfter(db, r.id, 0);
          assert.equal(events.at(-1)?.status, "completed");
          assert.deepEqual(await eventsAfter(db, r.id, events.at(-1)!.seq), []);
          assert.equal(
            (
              await sql<{
                state: string;
              }>`SELECT state FROM execution_environments WHERE id=${config.id}`.execute(
                db,
              )
            ).rows[0]!.state,
            "inspection",
          );
          const stopWorkspace = startWorkspaceWorker(db, pool, storage);
          try {
            const rootPath = "/runs/" + r.id + "/workspace";
            assert.equal((await call(rootPath)).state, "inspection");
            await call(rootPath, "GET", undefined, bob, 404);
            const action = async (
              operation: string,
              args: Record<string, unknown> = {},
            ) => {
              const requestId = randomUUID();
              await call(rootPath + "/actions", "POST", {
                requestId,
                operation,
                ...args,
              });
              await call(rootPath + "/actions", "POST", {
                requestId,
                operation,
                ...args,
              });
              await call(
                rootPath + "/actions",
                "POST",
                { requestId, operation: "files.list", path: "different" },
                alice,
                409,
              );
              for (let i = 0; i < 100; i++) {
                const j = await call(rootPath + "/actions/" + requestId);
                if (j.status === "completed") return j.result;
                assert.notEqual(j.status, "failed", j.error_code);
                await delay(50);
              }
              throw Error("Workspace action timeout");
            };
            const requestId = randomUUID();
            const upload = async (
              user: typeof alice,
              path: string,
              data = "example",
            ) =>
              app.inject({
                method: "PUT",
                url:
                  "/api/v1/conversations/" +
                  r.conversation_id +
                  "/workspace/upload?" +
                  new URLSearchParams({
                    requestId,
                    path,
                    size: String(Buffer.byteLength(data)),
                  }),
                headers: {
                  ...user.headers,
                  "content-type": "application/octet-stream",
                },
                payload: Buffer.from(data),
              });
            assert.equal((await upload(bob, "imported.txt")).statusCode, 404);
            assert.equal(
              (await upload(alice, "../imported.txt")).statusCode,
              400,
            );
            assert.equal((await upload(alice, "imported.txt")).statusCode, 200);
            assert.equal((await upload(alice, "imported.txt")).statusCode, 200);
            assert.equal(
              (await upload(alice, "imported.txt", "changed")).statusCode,
              409,
            );
            assert.equal(
              (await action("files.read", { path: "imported.txt" })).content,
              "example",
            );
            await action("files.write", {
              path: "interactive.txt",
              text: "user content",
              expectedHash: null,
            });
            assert.equal(
              (await action("files.read", { path: "interactive.txt" })).content,
              "user content",
            );
            const downloadBody = {
              path: "interactive.txt",
              offset: 0,
              desktopId: null,
            };
            await call(rootPath + "/download", "POST", downloadBody, bob, 404);
            const page = await call(
              rootPath + "/download",
              "POST",
              downloadBody,
            );
            assert.equal(
              Buffer.from(page.base64, "base64").toString(),
              "user content",
            );
            assert.equal(
              (
                await sql`SELECT id FROM workspace_requests WHERE operation='files.download'`.execute(
                  db,
                )
              ).rows.length,
              0,
            );
            const terminal = await action("terminal.open");
            await action("terminal.input", {
              terminalId: terminal.id,
              text: "echo once\r",
            });
            await delay(200);
            assert.match(
              (await call(rootPath)).terminals[0].output,
              /echo once/,
            );
            const exported = await action("files.export", {
              path: "interactive.txt",
            });
            assert.equal(
              (
                await app.inject({
                  url: "/api/v1/files/" + exported.id + "/content",
                  headers: alice.headers,
                })
              ).body,
              "user content",
            );
            const waiting = await call("/conversations", "POST", {
              title: "Waiting for slot",
            });
            const waitingId = randomUUID();
            await call(
              "/conversations/" + waiting.id + "/workspace/actions",
              "POST",
              { requestId: waitingId, operation: "workspace.open" },
            );
            await delay(200);
            assert.equal(
              (await action("files.read", { path: "interactive.txt" })).content,
              "user content",
              "waiting provisioning must not block a live workspace",
            );
            assert.equal(
              (
                await call(
                  "/conversations/" +
                    waiting.id +
                    "/workspace/actions/" +
                    waitingId,
                )
              ).status,
              "running",
            );
            await action("environment.close");
            assert.equal((await call(rootPath)).state, "suspended");
          } finally {
            await stopWorkspace();
          }
        },
      );
      await t.test(
        "ordinary answers use no environment; conversation target API",
        async () => {
          await replenish();
          const c = await call("/conversations", "POST", {
            title: "Plain chat",
          });
          await call("/admin/models/settings", "PUT", {
            providerId: provider,
            id: "code",
            override: {
              reasoning: { transport: "openrouter", levels: ["low", "high"] },
              maxOutputTokens: 24576,
            },
          });
          const before = fake.commands.length;
          const r = await call("/conversations/" + c.id + "/runs", "POST", {
            executionTarget: "server",
            requestId: randomUUID(),
            providerId: provider,
            model: "code",
            content: "NO_TOOLS: hello",
            reasoning: "high",
          });
          await executeRun(db, key, r.id, runtime);
          assert.equal(
            (await call("/conversations/" + c.id)).runs[0].status,
            "completed",
          );
          assert.equal(fake.commands.length, before);
          assert.match(
            (await call("/conversations/" + c.id)).messages.find(
              (m: { role: string }) => m.role === "assistant",
            ).reasoning,
            /I will check/,
          );
          assert.deepEqual(modelPayloads.at(-1)?.reasoning, { effort: "high" });
          assert.equal(modelPayloads.at(-1)?.max_tokens, 24576);
          assert.equal(
            (
              await sql`SELECT * FROM conversation_workspaces WHERE conversation_id=${c.id}::uuid`.execute(
                db,
              )
            ).rows.length,
            0,
          );
        },
      );
      await t.test(
        "Code deadline uses the configured duration and allows only the closing answer",
        async () => {
          await replenish();
          await call("/admin/assistant-settings", "PUT", {
            title_mode: "off",
            max_agent_steps: 600,
            agent_limits: { codeMinutes: 1 },
          });
          const r = await run();
          await call("/admin/assistant-settings", "PUT", {
            title_mode: "off",
            max_agent_steps: 600,
            agent_limits: { codeMinutes: 60 },
          });
          await sql`UPDATE chat_runs SET generation_started_at=now()-interval '61 seconds' WHERE id=${r.id}::uuid`.execute(
            db,
          );
          const index = modelPayloads.length;
          await executeRun(db, key, r.id, runtime);
          const requests = modelPayloads.slice(index) as {
            tool_choice?: string;
            messages: { content: string }[];
          }[];
          assert.equal(requests.length, 1);
          assert.equal(requests[0]?.tool_choice, "none");
          assert.match(
            requests[0]!.messages.at(-1)!.content,
            /Active time limit reached/,
          );
          assert.equal(
            (await call("/conversations/" + r.conversation_id)).runs[0].status,
            "completed",
          );
        },
      );
      await t.test(
        "final step asks for an immediate answer with tools disabled",
        async () => {
          await replenish();
          await call("/admin/assistant-settings", "PUT", {
            title_mode: "off",
            max_agent_steps: 1,
          });
          const r = await run();
          const index = modelPayloads.length;
          await executeRun(db, key, r.id, runtime);
          const requests = modelPayloads.slice(index) as {
            tool_choice?: string;
            messages: { role: string; content: string }[];
          }[];
          assert.equal(requests.length, 1);
          assert.equal(requests[0]?.tool_choice, "none");
          assert.match(
            requests[0]!.messages.at(-1)!.content,
            /Step 1 of 1.*Tool calls are forbidden/,
          );
          const result = (
            await sql<{
              status: string;
              main_steps: number;
            }>`SELECT status,main_steps FROM chat_runs WHERE id=${r.id}::uuid`.execute(
              db,
            )
          ).rows[0]!;
          assert.equal(result.status, "completed");
          assert.equal(result.main_steps, 1);
          await call("/admin/assistant-settings", "PUT", {
            title_mode: "off",
            max_agent_steps: 64,
          });
        },
      );
      await t.test(
        "denial and cancellation do not execute commands",
        async () => {
          await replenish();
          const r = await run(),
            before = fake.commands.length;
          const done = executeRun(db, key, r.id, runtime);
          const a = await pending(r.id);
          await call("/runs/" + r.id + "/approval", "POST", {
            actionId: a.id,
            allow: false,
            feedback: "Keep the workspace untouched.",
          });
          await done;
          assert.equal(
            (await call("/runs/" + r.id + "/activity")).actions[0].output,
            "Keep the workspace untouched.",
          );
          assert.equal(fake.commands.length, before);

          await replenish();
          const c = await run();
          const stopped = executeRun(db, key, c.id, runtime);
          await pending(c.id);
          await call("/runs/" + c.id + "/cancel", "POST", {});
          await stopped;
          assert.equal(
            (await call("/runs/" + c.id + "/activity")).actions[0].status,
            "cancelled",
          );
          assert.equal(fake.commands.length, before);
        },
      );
      await t.test(
        "exclusive leases, pool wait cancellation, expiry, stale fencing and quarantine",
        async () => {
          await replenish();
          const r1 = await run(),
            r2 = await run();
          await sql`UPDATE chat_runs SET status='running',heartbeat_at=now() WHERE id IN (${r1.id}::uuid,${r2.id}::uuid)`.execute(
            db,
          );
          const lease = await pool.acquire(r1.id, new AbortController().signal);
          await assert.rejects(pool.acquire(r2.id, AbortSignal.timeout(200)));
          await sql`UPDATE execution_environments SET expires_at=now()-interval '1 second' WHERE id=${config.id}`.execute(
            db,
          );
          await pool.sweep();
          await assert.rejects(lease.check());
          await replenish();
          const next = await pool.acquire(r2.id, new AbortController().signal);
          await assert.rejects(lease.check());
          await lease.release();
          await next.check();
          await next.release();
          await runEvent(
            db,
            r1.id,
            "run.failed",
            undefined,
            "failed",
            "WORKER_INTERRUPTED",
          );
          await runEvent(db, r2.id, "run.cancelled", undefined, "cancelled");
        },
      );
      await t.test(
        "out-of-scope attachments return control to the model before approval, without dispatch",
        async () => {
          const r = await run(
            "ask",
            "LOCAL_DELIVERY Only local work inside the selected project is authorized.",
          );
          const index = modelPayloads.length;
          await executeRun(db, key, r.id, runtime);
          const snapshot = await call("/conversations/" + r.conversation_id);
          assert.equal(snapshot.runs[0].status, "completed");
          assert.equal(
            snapshot.messages
              .find((m: { role: string }) => m.role === "assistant")
              .content.trim(),
            "LOCAL_DONE",
          );
          const actions = (await call("/runs/" + r.id + "/activity")).actions;
          assert.equal(actions.length, 2);
          for (const a of actions) {
            assert.equal(a.tool, "publish_file");
            assert.equal(a.status, "failed");
            assert.equal(a.file_id, null);
            assert.equal(a.approval_source, null);
            assert.match(a.output, /No attachment/);
          }
          assert.equal(modelPayloads.length - index, 3);
        },
      );
      await t.test(
        "named agents start together, run skills in isolation, report, resume and join across the depth boundary",
        async () => {
          await sql`UPDATE feature_flags SET flags=flags || '{"skills":true}'::jsonb WHERE organization_id=${org}::uuid`.execute(
            db,
          );
          const skill = randomUUID(),
            version = randomUUID();
          try {
            await sql`INSERT INTO skills(id,organization_id,owner_id,visibility,name) VALUES (${skill}::uuid,${org}::uuid,${alice.id}::uuid,'personal','Delegation')`.execute(
              db,
            );
            await sql`INSERT INTO skill_versions(id,skill_id,version,content,manifest) VALUES (${version}::uuid,${skill}::uuid,1,'SKILL_SYSTEM_MARKER','{"allowedTools":["files_list"]}'::jsonb)`.execute(
              db,
            );
            const r = await run("ask", "TEAM_MAIN Delegation PRIVATE_PARENT");
            await sql`UPDATE chat_runs SET coding_config=coding_config || '{"maxSubagentDepth":2,"modelJournal":true,"limits":{"subagentSteps":2}}',max_agent_steps=24 WHERE id=${r.id}::uuid`.execute(
              db,
            );
            const index = modelPayloads.length;
            await executeRun(db, key, r.id, runtime);
            const snapshot = await call("/conversations/" + r.conversation_id);
            const actions = (await call("/runs/" + r.id + "/activity"))
              .actions as {
              status: string;
              tool: string;
              input: string;
              output: string;
              agent_name?: string;
            }[];
            const requests = modelPayloads.slice(index) as {
              messages: { role: string; content: string }[];
              tools: {
                function: {
                  name: string;
                  parameters: { properties: Record<string, unknown> };
                };
              }[];
            }[];
            for (const request of requests)
              checkToolDescriptions(request.tools);
            const forAgent = (id: string) =>
              requests.filter((p) =>
                String(
                  p.messages.find((m) => m.role === "user")?.content,
                ).startsWith(id),
              );
            assert.equal(
              snapshot.runs[0].status,
              "completed",
              JSON.stringify(snapshot.runs[0].error_code) +
                " " +
                JSON.stringify(actions.map((a) => [a.tool, a.status])),
            );
            assert.equal(
              snapshot.messages
                .find((m: { role: string }) => m.role === "assistant")
                .content.trim(),
              "TEAM_FINISHED",
              JSON.stringify({
                agents: actions.map(({ tool, status, agent_name, output }) => [
                  tool,
                  status,
                  agent_name,
                  output.slice(-120),
                ]),
                turns: requests.map((p) =>
                  p.messages
                    .filter((m) => m.role === "user")
                    .map((m) => String(m.content).slice(-80)),
                ),
              }),
            );
            const children = actions.filter((a) =>
              ["run_skill", "run_subagent"].includes(a.tool),
            );
            const names = new Map<string, string>(
              children.map((c) => {
                const { task, name } = JSON.parse(c.input);
                return [task, name];
              }),
            );
            assert.equal(children.length, 3);
            const launch = JSON.parse(
              children.find((c) => c.tool === "run_skill")!.input,
            );
            assert.equal(launch.skillName, "Delegation");
            assert.equal(launch.versionId, version);
            assert.ok(
              requests.every(
                (r) => !r.tools.some((t) => t.function.name === "skills_read"),
              ),
            );
            assert.deepEqual([...names.values()].sort(), ["Ada", "Bob", "Lin"]);
            assert.ok(children.every((c) => c.status === "completed"));
            assert.ok(
              actions.some(
                (a) =>
                  a.tool === "files_list" &&
                  a.agent_name === names.get("TEAM_LEAF"),
              ),
            );
            assert.ok(
              forAgent("TEAM_LEAF").every(
                (p) =>
                  !p.tools.some((t) =>
                    ["run_skill", "run_subagent"].includes(t.function.name),
                  ),
              ),
            );
            assert.deepEqual(
              JSON.parse(
                forAgent("TEAM_LEAF")
                  .at(-1)!
                  .messages.find((m) => m.role === "tool")!.content,
              ).files,
              [],
            );
            for (const task of [
              "TEAM_MAIN",
              "TEAM_ADA",
              "TEAM_BOB",
              "TEAM_LEAF",
            ]) {
              for (const request of forAgent(task))
                checkSystemMessages(request);
            }
            const main = forAgent("TEAM_MAIN").at(-1)!;
            assert.match(JSON.stringify(main.messages), /INTERIM_OK/);
            assert.match(JSON.stringify(main.messages), /RESUMED_OK/);
            assert.doesNotMatch(
              JSON.stringify(main.messages),
              /LEAF_OK|SKILL_SYSTEM_MARKER|Visible trace for TEAM_BOB/,
            );
            for (const task of ["TEAM_BOB", "TEAM_ADA"])
              assert.ok(
                main.messages
                  .at(-1)!
                  .content.includes(names.get(task) + "=completed"),
              );
            const ada = forAgent("TEAM_ADA")[0]!;
            assert.match(ada.messages[0]!.content, /SKILL_SYSTEM_MARKER/);
            assert.match(ada.messages[0]!.content, /Skill tools/);
            assert.doesNotMatch(JSON.stringify(ada.messages), /PRIVATE_PARENT/);
            const resumed = forAgent("[Parent main")[0]!;
            assert.match(JSON.stringify(resumed.messages), /FOLLOW_UP/);
            assert.equal(
              (resumed as { tool_choice?: string }).tool_choice,
              undefined,
            );
            assert.equal(
              (forAgent("TEAM_BOB").at(-1) as { tool_choice?: string })
                .tool_choice,
              "none",
            );
            assert.match(
              forAgent("TEAM_BOB").at(-1)!.messages.at(-1)!.content,
              /Step 2 of 2/,
            );
            assert.doesNotMatch(
              JSON.stringify(resumed.messages),
              /FIRST_OK|TEAM_BOB|INTERIM_OK/,
            );
            assert.match(
              JSON.stringify(resumed.messages),
              /user \d{4}-\d{2}-\d{2}T/,
            );
            const schema = forAgent("TEAM_MAIN")[0]!.tools.find(
              (t) => t.function.name === "run_skill",
            )!.function.parameters;
            assert.deepEqual(Object.keys(schema.properties).sort(), [
              "input",
              "name",
              "outputFormat",
            ]);
            assert.deepEqual((schema as { required?: string[] }).required, [
              "name",
              "input",
            ]);
          } finally {
            await sql`UPDATE feature_flags SET flags=flags-'skills' WHERE organization_id=${org}::uuid`.execute(
              db,
            );
          }
        },
      );
      await t.test(
        "validation, unknown tools and structured failures reach the next request in order, without argument echoes",
        async () => {
          const r = await run("ask", "TEAM_ERRORS");
          await sql`UPDATE chat_runs SET coding_config=coding_config || '{"modelJournal":true}' WHERE id=${r.id}::uuid`.execute(
            db,
          );
          const start = modelPayloads.length;
          await executeRun(db, key, r.id, runtime);
          const snapshot = await call("/conversations/" + r.conversation_id);
          assert.equal(
            snapshot.runs[0].status,
            "completed",
            snapshot.runs[0].error_code,
          );
          const wire = (
            modelPayloads[start + 1]?.messages as {
              role: string;
              content: string;
            }[]
          )
            .filter((m) => m.role === "tool")
            .map((m) => m.content);
          assert.equal(wire.length, 7);
          assert.match(wire[0]!, /expectedHash/);
          assert.doesNotMatch(
            wire.join(""),
            /ARGUMENT_MARKER|Received arguments/,
          );
          assert.match(JSON.parse(wire[1]!).text, /path|limit/);
          assert.match(JSON.parse(wire[2]!).text, /Unknown tool/);
          assert.deepEqual(decode(wire[3]!), JSON.parse(wire[4]!));
          assert.match(wire[3]!, /^error: FILE_PATH/);
          assert.match(wire[3]!, /runoza-files/);
          assert.match(wire[5]!, /^UNKNOWN_AGENT.*direct child/);
          assert.deepEqual(
            (decode(wire[6]!) as { files: unknown[] }).files,
            [],
          );
          const recorded = await sql<{
            text: string;
          }>`SELECT c.result->'content'->0->>'text' AS text FROM model_tool_calls c JOIN model_rounds m ON c.round_id=m.id WHERE m.run_id=${r.id}::uuid ORDER BY c.ordinal`.execute(
            db,
          );
          assert.deepEqual(
            recorded.rows.map((v) => v.text),
            wire,
          );
        },
      );
      await t.test(
        "shell reads overlap but the model sees ordered results across a write barrier",
        async () => {
          await replenish();
          const seen: string[] = [];
          let notify!: () => void;
          const both = new Promise<void>((resolve) => {
            notify = resolve;
          });
          let active = 0,
            peak = 0;
          class Workspace extends FakeExecutor {
            override async execute(command: string, signal: AbortSignal) {
              signal.throwIfAborted();
              const op = command.split(" && ").at(-1)!;
              if (op === "cat first" || op === "cat second") {
                peak = Math.max(peak, ++active);
                if (active === 2) notify();
                await Promise.race([both, delay(2500)]);
                active--;
              }
              seen.push(op);
              return { output: op, exitCode: 0 };
            }
          }
          const workspace = new Workspace();
          const agent = new PiAgentRuntime(
            db,
            new PostgresEnvironmentProvider(db, [config], () => workspace),
            storage,
          );
          const r = await run("full", "TEAM_SCHEDULE");
          const start = modelPayloads.length;
          await executeRun(db, key, r.id, agent);
          assert.equal(peak, 2);
          assert.deepEqual(seen.slice(-2), ["touch marker", "cat marker"]);
          const first = modelPayloads[start]!.messages as unknown[];
          const next = modelPayloads[start + 1]!.messages as {
            role: string;
            content: string;
          }[];
          assert.deepEqual(next.slice(0, first.length), first);
          assert.equal(next[first.length]!.role, "assistant");
          assert.deepEqual(
            next
              .slice(first.length + 1, first.length + 5)
              .map((m) => m.content.split("\n")[0]),
            ["cat first", "cat second", "touch marker", "cat marker"],
          );
          assert.match(
            next[first.length + 5]!.content,
            /Message times .*assistant .*tool .*tool .*tool .*tool /,
          );
        },
      );
      await t.test(
        "a prior read resolves the approved range and allocating scratch preserves the model prefix",
        async () => {
          await replenish();
          const block = "// selected\nprocessValue(12)\n// end";
          const prefix = "// example 😀\n";
          let content = prefix + block + "\n";
          const hash = () => createHash("sha256").update(content).digest("hex");
          class Workspace extends FakeExecutor {
            async temporary() {
              return { directory: "/tmp/example-scratch" };
            }
            override async readFile(path: string) {
              assert.equal(path, "example.ts");
              return {
                content,
                base64: Buffer.from(content).toString("base64"),
                sha256: hash(),
              };
            }
            override async writeFile(
              path: string,
              next: string,
              expectedHash: string | null,
              _signal?: AbortSignal,
              _append?: boolean,
              splice?: { offset: number; deleteCount: number },
            ) {
              assert.equal(path, "example.ts");
              assert.equal(expectedHash, hash());
              assert.deepEqual(splice, {
                offset: prefix.length,
                deleteCount: block.length,
              });
              assert.equal(next, "// selected\nupdated()\n// end");
              content = prefix + next + "\n";
            }
          }
          const files = new Workspace();
          const agent = new PiAgentRuntime(
            db,
            new PostgresEnvironmentProvider(db, [config], () => files),
            storage,
          );
          const r = await run("full", "TEAM_RECOVER_EDIT");
          await sql`UPDATE chat_runs SET coding_config=coding_config || '{"structuredTools":true}' WHERE id=${r.id}::uuid`.execute(
            db,
          );
          const start = modelPayloads.length;
          await executeRun(db, key, r.id, agent);
          const { actions } = await call("/runs/" + r.id + "/activity");
          assert.deepEqual(
            actions.map((a: { tool: string; status: string }) => [
              a.tool,
              a.status,
            ]),
            [
              ["read_file", "completed"],
              ["execute", "completed"],
              ["edit_file", "completed"],
            ],
          );
          assert.equal(content, prefix + "// selected\nupdated()\n// end\n");
          const before = modelPayloads[start + 1]!.messages as unknown[];
          const after = modelPayloads[start + 2]!.messages as unknown[];
          assert.doesNotMatch(JSON.stringify(before), /example-scratch/);
          assert.deepEqual(after.slice(0, before.length), before);
          const completed = modelPayloads[start + 3]!.messages as unknown[];
          assert.deepEqual(completed.slice(0, after.length), after);
          assert.doesNotMatch(
            JSON.stringify(after.slice(0, -1)),
            /Temporary directory:/,
          );
          assert.match(JSON.stringify(after.at(-1)), /example-scratch/);
        },
      );
      await t.test(
        "search supplies a revision for an immediate unique edit without a read tool call",
        async () => {
          await replenish();
          let content = "// other\nold()\n// selected\nold()\n";
          const hash = () => createHash("sha256").update(content).digest("hex");
          class Workspace extends FakeExecutor {
            override async listFiles(path: string) {
              if (path === "example.ts")
                throw new ExecutionError("FILE_UNAVAILABLE");
              return super.listFiles(path);
            }
            override async readFile(path: string) {
              assert.equal(path, "example.ts");
              return {
                content,
                base64: Buffer.from(content).toString("base64"),
                sha256: hash(),
              };
            }
            override async writeFile(
              path: string,
              next: string,
              expectedHash: string | null,
              _signal?: AbortSignal,
              _append?: boolean,
              splice?: { offset: number; deleteCount: number },
            ) {
              assert.equal(path, "example.ts");
              assert.equal(expectedHash, hash());
              assert.deepEqual(splice, { offset: 15, deleteCount: 17 });
              content =
                content.slice(0, splice!.offset) +
                next +
                content.slice(splice!.offset + splice!.deleteCount);
            }
          }
          const files = new Workspace();
          const agent = new PiAgentRuntime(
            db,
            new PostgresEnvironmentProvider(db, [config], () => files),
            storage,
          );
          const r = await run("full", "TEAM_SEARCH_EDIT");
          await sql`UPDATE chat_runs SET coding_config=coding_config || '{"structuredTools":true}' WHERE id=${r.id}::uuid`.execute(
            db,
          );
          const start = modelPayloads.length;
          await executeRun(db, key, r.id, agent);
          const { actions } = await call("/runs/" + r.id + "/activity");
          assert.deepEqual(
            actions.map((a: { tool: string; status: string }) => [
              a.tool,
              a.status,
            ]),
            [
              ["workspace_search", "completed"],
              ["edit_file", "completed"],
            ],
          );
          assert.match(
            JSON.stringify(modelPayloads[start + 1]!.messages),
            /selected/,
          );
          assert.equal(content, "// other\nold()\n// selected\nupdated()\n");
        },
      );
      await t.test(
        "setup and workspace failures close the same action and allow a corrected read",
        async () => {
          await replenish();
          let setups = 0,
            reads = 0;
          class Workspace extends FakeExecutor {
            override async listFiles(path: string) {
              reads++;
              if (path === "src") throw new ExecutionError("FILE_UNAVAILABLE");
              return super.listFiles(path);
            }
          }
          const files = new Workspace(() => ({
            exitCode: ++setups === 1 ? 1 : 0,
            output: "",
          }));
          const agent = new PiAgentRuntime(
            db,
            new PostgresEnvironmentProvider(db, [config], () => files),
            storage,
          );
          const start = modelPayloads.length;
          const r = await run("full", "TEAM_WORKSPACE");
          await executeRun(db, key, r.id, agent);
          const snapshot = await call("/conversations/" + r.conversation_id);
          assert.equal(
            snapshot.runs[0].status,
            "completed",
            snapshot.runs[0].error_code,
          );
          const actions = (await call("/runs/" + r.id + "/activity")).actions;
          assert.deepEqual(
            actions.map((a: { status: string }) => a.status),
            ["failed", "failed", "completed"],
          );
          assert.equal(setups, 2);
          assert.equal(reads, 2);
          const results = (
            modelPayloads[start + 3]!.messages as {
              role: string;
              content: string;
            }[]
          ).filter((m) => m.role === "tool");
          assert.match(results[0]!.content, /^ENVIRONMENT_FAILED/);
          assert.match(
            JSON.parse(results[1]!.content).text,
            /FILE_UNAVAILABLE/,
          );
          assert.equal(
            results[1]!.content,
            JSON.stringify({ text: actions[1].output }),
          );
        },
      );
      await t.test(
        "a child uses the run's approval flow, including denial, automatic review and escalation",
        async () => {
          const reviewer = (
            await call("/admin/providers", "POST", {
              name: "Team reviewer",
              kind: "compatible",
              baseUrl: endpoint + "/v1",
              apiKey: "fixture",
              models: ["reviewer"],
              enabled: true,
            })
          ).id;
          await call("/admin/permission-settings", "PUT", {
            enabled: true,
            providerId: reviewer,
            model: "reviewer",
            maxCalls: 10,
          });
          let reads = 0;
          class Reader extends FakeExecutor {
            override async readFile(path: string) {
              reads++;
              return super.readFile(path);
            }
          }
          const files = new Reader();
          await files.writeFile("sample.txt", "CHILD_PRIVATE_TEXT", null);
          const agent = new PiAgentRuntime(
            db,
            new PostgresEnvironmentProvider(db, [config], () => files),
            storage,
            key,
          );
          // Five independent runs share a reviewer but have their own user's
          // send quota, even when the optional real terminal workflow runs.
          const { run, pending, request } = runClient(await actor());
          try {
            for (const variant of [
              "ASK",
              "DENY",
              "FULL",
              "ARBITER",
              "FALLBACK",
            ]) {
              await replenish();
              const mode =
                variant === "FULL"
                  ? "full"
                  : variant === "ARBITER" || variant === "FALLBACK"
                    ? "arbiter"
                    : "ask";
              const r = await run(
                mode,
                "TEAM_APPROVAL_" +
                  variant +
                  " Read sample.txt in this workspace using a child.",
              );
              await sql`UPDATE chat_runs SET coding_config=coding_config || '{"modelJournal":true}' WHERE id=${r.id}::uuid`.execute(
                db,
              );
              const before = reads,
                start = modelPayloads.length;
              const done = executeRun(db, key, r.id, agent);
              const manual = mode === "ask" || variant === "FALLBACK";
              try {
                if (manual) {
                  const action = await pending(r.id);
                  assert.equal(action.agent_name, "Bob");
                  assert.equal(action.input, "sample.txt");
                  assert.equal(action.tool, "read_file");
                  assert.equal(reads, before);
                  if (variant === "FALLBACK") {
                    for (let i = 0; i < 100; i++) {
                      if ((await pending(r.id)).review_state === "completed")
                        break;
                      await delay(20);
                    }
                    assert.equal(
                      (await pending(r.id)).approval_source,
                      "arbiter",
                    );
                  }
                  await request("/runs/" + r.id + "/approval", "POST", {
                    actionId: action.id,
                    allow: variant !== "DENY",
                  });
                }
                await Promise.race([
                  done,
                  new Promise<never>((_, reject) => {
                    setTimeout(
                      () => reject(Error("Child approval timeout " + variant)),
                      15000,
                    ).unref();
                  }),
                ]);
              } finally {
                if (
                  (await request("/conversations/" + r.conversation_id)).runs[0]
                    .status === "running"
                )
                  await request("/runs/" + r.id + "/cancel", "POST", {});
                await done;
              }
              const snapshot = await request(
                "/conversations/" + r.conversation_id,
              );
              assert.equal(
                snapshot.runs[0].status,
                "completed",
                snapshot.runs[0].error_code,
              );
              const activity = await request("/runs/" + r.id + "/activity");
              const read = activity.actions.filter(
                (a: { tool: string }) => a.tool === "read_file",
              );
              assert.equal(read.length, 1);
              assert.equal(read[0].agent_name, "Bob");
              assert.equal(read[0].approval_source, manual ? "human" : mode);
              assert.equal(
                read[0].status,
                variant === "DENY" ? "denied" : "completed",
              );
              assert.equal(reads, before + Number(variant !== "DENY"));
              const requests = modelPayloads.slice(start);
              const child = requests.filter((p) =>
                JSON.stringify(p.messages).includes('"content":"TEAM_READER"'),
              );
              assert.equal(child.length, 3);
              const root = /runoza-[a-f0-9-]{36}/.exec(
                JSON.stringify(requests[0]?.messages),
              )?.[0];
              assert.ok(root, "expected conversation temp directory");
              assert.ok(JSON.stringify(child[0]?.messages).includes(root));
              for (const request of [requests[0], child[0]]) {
                assert.ok(
                  !JSON.stringify(request?.tools).includes(
                    '"name":"temp_files"',
                  ),
                );
              }
              const rejected = (
                child[1]!.messages as { role: string; content: string }[]
              ).find((m) => m.role === "tool")!;
              assert.match(JSON.parse(rejected.content).text, /path|limit/);
              assert.doesNotMatch(rejected.content, /Received arguments/);
              assert.match(
                JSON.stringify(child.at(-1)?.messages),
                variant === "DENY" ? /User declined/ : /CHILD_PRIVATE_TEXT/,
              );
              const parent = JSON.stringify(requests.at(-1)?.messages);
              assert.match(
                parent,
                variant === "DENY"
                  ? /READER_DONE DECLINED/
                  : /READER_DONE READ/,
              );
              assert.doesNotMatch(parent, /CHILD_PRIVATE_TEXT/);
            }
          } finally {
            await call("/admin/permission-settings", "PUT", {
              enabled: false,
              providerId: null,
              model: null,
              maxCalls: 0,
            });
          }
        },
      );
      await t.test(
        "unchanged plans cannot hide successful cycles and the runtime never skips a requested command",
        async () => {
          await replenish();
          const seen: number[] = [];
          const executor = new FakeExecutor();
          const execute = executor.execute.bind(executor);
          Object.assign(executor, {
            async execute(
              ...args: Parameters<
                import("@runoza/execution").Executor["execute"]
              >
            ) {
              if (args[3]) {
                seen.push(args[3].timeout!);
                return { output: "Sample " + seen.length, exitCode: 0 };
              }
              return execute(args[0], args[1], args[2]);
            },
          });
          const agent = new PiAgentRuntime(
            db,
            new PostgresEnvironmentProvider(db, [config], () => executor),
            storage,
            key,
          );
          const r = await run("full", "PROGRESS_CYCLE");
          await executeRun(db, key, r.id, agent);
          const snapshot = await call("/conversations/" + r.conversation_id);
          assert.equal(
            snapshot.runs[0].status,
            "completed",
            snapshot.runs[0].error_code,
          );
          assert.equal(snapshot.runs[0].plan_version, 1);
          assert.deepEqual(seen, [120000, 120000, 120000, 120000]);
          const payload = JSON.stringify(modelPayloads.at(-1)?.messages);
          assert.equal(
            payload.match(/Repeated successful tool sequence/g)?.length,
            1,
          );
          assert.match(payload, /Sample 4/);
          assert.match(payload, /Already saved/);
        },
      );
      await t.test(
        "general tool execution never infers an implementation gap or rewrites the final answer",
        async () => {
          await replenish();
          const r = await run("full", "INCOMPLETE_ADAPTER: add file saving");
          await executeRun(db, key, r.id, runtime);
          const snapshot = await call("/conversations/" + r.conversation_id);
          assert.equal(
            snapshot.runs[0].status,
            "completed",
            snapshot.runs[0].error_code,
          );
          assert.doesNotMatch(
            JSON.stringify(modelPayloads.at(-1)?.messages),
            /No concrete implementation|Source or tests changed|[Rr]e-run the requested checks/,
          );
          const answer = snapshot.messages.find(
            (m: { role: string }) => m.role === "assistant",
          ).content;
          assert.equal(answer, "Two files were written.");
        },
      );
      await t.test(
        "full access is audited, saved for the selected conversation and reset by a mode change",
        async () => {
          await replenish();
          const full = await run("full");
          await executeRun(db, key, full.id, runtime);
          const actions = (await call("/runs/" + full.id + "/activity"))
            .actions;
          assert.equal(actions.length, 2);
          assert.ok(
            actions.every(
              (action: { approval_source: string; status: string }) =>
                action.approval_source === "full" &&
                action.status === "completed",
            ),
          );
          const snapshot = await call("/conversations/" + full.conversation_id);
          assert.equal(snapshot.runs[0].status, "completed");
          assert.equal(snapshot.runs[0].approval_mode, "full");
          assert.equal(snapshot.conversation.approval_mode, "ask");
          const submit = async (conversation: string, content: string) =>
            call("/conversations/" + conversation + "/runs", "POST", {
              mode: "code",
              requestId: randomUUID(),
              providerId: provider,
              model: "code",
              content,
            });
          const conversation = full.conversation_id;
          await call(
            "/conversations/" + conversation + "/preferences",
            "PATCH",
            {
              approvalMode: "full",
            },
          );
          const reopened = await call("/conversations/" + conversation);
          assert.equal(reopened.preferences.approvalMode, "full");
          const next = await submit(conversation, "Check again");
          assert.equal(next.approval_mode, "full");
          await runEvent(db, next.id, "run.cancelled", undefined, "cancelled");
          const fresh = await call("/conversations", "POST", {
            title: "New chat",
          });
          const freshRun = await submit(fresh.id, "New question");
          assert.equal(freshRun.approval_mode, "ask");
          await runEvent(
            db,
            freshRun.id,
            "run.cancelled",
            undefined,
            "cancelled",
          );
          await call(
            "/conversations/" + conversation + "/preferences",
            "PATCH",
            {
              approvalMode: "ask",
            },
          );
          await call(
            "/conversations/" + conversation + "/runs",
            "POST",
            {
              mode: "code",
              approvalMode: "full",
              requestId: randomUUID(),
              providerId: provider,
              model: "code",
              content: "Stale tab",
            },
            alice,
            409,
          );
          const ask = await submit(conversation, "Ask again");
          assert.equal(ask.approval_mode, "ask");
          await runEvent(db, ask.id, "run.cancelled", undefined, "cancelled");
        },
      );
      await t.test(
        "a failed desktop read reaches the model and a corrected read can succeed",
        async () => {
          await replenish();
          class DesktopFiles extends FakeExecutor {
            override async readFile(path: string) {
              if (path === "~/.config/sample.json")
                throw new ExecutionError("LOCAL_EXECUTION_FAILED");
              return super.readFile(path);
            }
          }
          const files = new DesktopFiles();
          await files.writeFile("sample.json", '{"sample":42}', null);
          const agent = new PiAgentRuntime(
            db,
            new PostgresEnvironmentProvider(db, [config], () => files),
            storage,
          );
          const r = await run(
            "full",
            "Read sample.json. READ_RECOVERY. No commands. Return only the number.",
          );
          const start = modelPayloads.length;
          await executeRun(db, key, r.id, agent);
          const { actions } = await call("/runs/" + r.id + "/activity");
          assert.deepEqual(
            actions.map((a: { status: string }) => a.status),
            ["failed", "completed"],
          );
          assert.match(
            JSON.stringify(modelPayloads[start + 1]?.messages),
            /LOCAL_EXECUTION_FAILED/,
          );
          assert.match(actions[1].output, /42/);
          const menus = modelPayloads
            .slice(start)
            .map((request) =>
              (request.tools as { function: { name: string } }[]).map(
                (t) => t.function.name,
              ),
            );
          assert.deepEqual(menus[0], ["read_file"]);
          assert.ok(menus[1]!.includes("write_file"));
          assert.ok(
            menus.every(
              (tools) =>
                tools.includes("read_file") && !tools.includes("execute"),
            ),
          );
          const answer = await sql<{
            content: string;
          }>`SELECT m.content FROM messages m JOIN chat_runs r ON r.assistant_message_id=m.id WHERE r.id=${r.id}`.execute(
            db,
          );
          assert.equal(answer.rows[0]?.content, "42");
          const deltas =
            await sql`SELECT payload FROM run_events WHERE run_id=${r.id} AND payload->>'type'='message.delta'`.execute(
              db,
            );
          assert.doesNotMatch(
            JSON.stringify(deltas.rows),
            /Checking the file now/,
          );
          assert.equal(
            (await call("/conversations/" + r.conversation_id)).runs[0].status,
            "completed",
          );
        },
      );
      await t.test(
        "timeouts and lost outcomes reach the model without changing the next approval",
        async () => {
          const reviewer = (
            await call("/admin/providers", "POST", {
              name: "Recovery reviewer",
              kind: "compatible",
              baseUrl: endpoint + "/v1",
              apiKey: "fixture",
              models: ["reviewer"],
              enabled: true,
            })
          ).id;
          const { run, request } = runClient(await actor());
          await call("/admin/permission-settings", "PUT", {
            enabled: true,
            providerId: reviewer,
            model: "reviewer",
            maxCalls: 10,
          });
          try {
            for (const phase of ["timeout", "status"] as const) {
              let baseline: string[] | undefined;
              for (const mode of ["full", "arbiter"] as const) {
                await replenish();
                const broken = new FakeExecutor((command) => {
                  if (command.includes("printf"))
                    throw new CommandOutcomeUnknown(phase);
                  return { output: "", exitCode: 0 };
                });
                const agent = new PiAgentRuntime(
                  db,
                  new PostgresEnvironmentProvider(db, [config], () => broken),
                  storage,
                  key,
                );
                const r = await run(mode);
                const before = modelPayloads.length;
                const done = executeRun(db, key, r.id, agent);
                let timer: ReturnType<typeof setTimeout> | undefined;
                try {
                  await Promise.race([
                    done,
                    new Promise<never>((_, reject) => {
                      timer = setTimeout(
                        () =>
                          reject(Error("Unexpected approval wait in " + mode)),
                        10000,
                      );
                    }),
                  ]);
                } catch (error) {
                  await request("/runs/" + r.id + "/cancel", "POST", {}).catch(
                    () => {},
                  );
                  await done.catch(() => {});
                  throw error;
                } finally {
                  clearTimeout(timer);
                }
                const activity = await request("/runs/" + r.id + "/activity");
                const actions = activity.actions;
                assert.deepEqual(
                  actions.map((a: { status: string }) => a.status),
                  ["unknown", "completed"],
                );
                assert.equal(actions[1].input, "ls -l add.py");
                assert.deepEqual(
                  actions.map(
                    (a: { approval_source: string }) => a.approval_source,
                  ),
                  [mode, mode],
                );
                assert.equal(broken.commands.length, 3);
                const payloads = modelPayloads.slice(before);
                const main = payloads.filter((p) => p.model === "code");
                assert.equal(main.length, 3);
                assert.equal(
                  payloads.filter((p) => p.model === "reviewer").length,
                  mode === "full" ? 0 : 2,
                );
                const messages = main[2]!.messages as {
                  role: string;
                  content: string;
                }[];
                const results = messages
                  .filter((m) => m.role === "tool")
                  .map((m) => m.content);
                assert.equal(results.length, 2);
                assert.match(
                  results[0]!,
                  phase === "timeout"
                    ? /^EXECUTION_TIMEOUT.*timed out/
                    : /^EXECUTION_UNKNOWN \(status\)/,
                );
                assert.doesNotMatch(results[0]!, /approv|declined/i);
                if (baseline) assert.deepEqual(results, baseline);
                baseline = results;
                assert.equal(
                  (await request("/conversations/" + r.conversation_id)).runs[0]
                    .status,
                  "completed",
                );
              }
            }
          } finally {
            await call("/admin/permission-settings", "PUT", {
              enabled: false,
              providerId: null,
              model: null,
              maxCalls: 0,
            });
          }
        },
      );
      await t.test(
        "compound commands run verbatim once and output limits preserve the reported shell status",
        async () => {
          await replenish();
          const executor = new FakeExecutor((command) =>
            command.includes("go test")
              ? { output: "initial line\nFAIL case\nFAIL pkg\n", exitCode: 1 }
              : { output: "", exitCode: 0 },
          );
          const agent = new PiAgentRuntime(
            db,
            new PostgresEnvironmentProvider(db, [config], () => executor),
            storage,
            key,
          );
          const { run, request } = runClient(await actor());
          const r = await run(
            "full",
            "FILTER_VIEW Run go test ./... and show the final two lines",
          );
          const start = modelPayloads.length;
          await executeRun(db, key, r.id, agent);
          const { actions } = await request("/runs/" + r.id + "/activity");
          assert.equal(actions.length, 1);
          assert.equal(
            actions[0].input,
            "go clean -testcache && go test ./... | grep FAIL | tail -2",
          );
          assert.ok(
            executor.commands.some((cmd) => cmd.endsWith(actions[0].input)),
          );
          assert.doesNotMatch(
            JSON.stringify(modelPayloads[start + 1]!.messages),
            /Not executed: filtering|Source or tests changed|Many actions since/,
          );
          assert.equal(actions[0].status, "failed");
          assert.equal(actions[0].exit_code, 1);
          assert.match(actions[0].output, /initial line/);
          assert.equal(
            executor.commands.filter((c) => c.includes("go test")).length,
            1,
          );
          const messages = modelPayloads[start + 1]!.messages as {
            role: string;
            content: string;
          }[];
          const result = messages.find((m) => m.role === "tool")!.content;
          assert.doesNotMatch(result, /initial line/);
          assert.match(result, /FAIL case\nFAIL pkg\nExit code: 1/);
        },
      );
      await t.test(
        "real Open Terminal completes the same Pi workflow and publishes the tested source",
        {
          skip: !(
            process.env.TEST_TERMINAL_TOKEN ?? process.env.TERMINAL_A_TOKEN
          ),
        },
        async () => {
          await replenish();
          const real = new PiAgentRuntime(
            db,
            new PostgresEnvironmentProvider(
              db,
              [config],
              (_c, check) =>
                new OpenTerminalAdapter(
                  {
                    ...config,
                    url:
                      process.env.TEST_TERMINAL_URL ?? "http://127.0.0.1:58039",
                    token: (process.env.TEST_TERMINAL_TOKEN ??
                      process.env.TERMINAL_A_TOKEN)!,
                  },
                  check,
                ),
            ),
            storage,
          );
          const r = await run(),
            done = executeRun(db, key, r.id, real);
          for (let i = 0; i < 2; i++) {
            const a = await pending(r.id);
            await call("/runs/" + r.id + "/approval", "POST", {
              actionId: a.id,
              allow: true,
            });
          }
          await done;
          const activity = await call("/runs/" + r.id + "/activity");
          assert.equal(activity.actions[0].exit_code, 0);
          assert.match(activity.actions[0].output, /PASS: 2 \+ 3 = 5/);
          assert.equal(
            (await call("/conversations/" + r.conversation_id)).runs[0].status,
            "completed",
          );
          const download = await app.inject({
            url: "/api/v1/files/" + activity.actions[1].file_id + "/content",
            headers: alice.headers,
          });
          assert.match(download.body, /return a \+ b/);
          const forbidden = await app.inject({
            url: "/api/v1/files/" + activity.actions[1].file_id + "/content",
            headers: bob.headers,
          });
          assert.equal(forbidden.statusCode, 404);
        },
      );
      await t.test(
        "feature revocation during approval prevents execution",
        async () => {
          await replenish();
          // Legacy registered pools keep credentials in worker config rather than DB ciphertext.
          assert.equal(
            (await call("/features")).runtime.serverConfigured,
            true,
          );
          const before = fake.commands.length,
            r = await run(),
            done = executeRun(db, key, r.id, runtime);
          const a = await pending(r.id);
          await sql`UPDATE feature_flags SET flags=jsonb_set(flags,'{code}','false') WHERE organization_id=${org}::uuid`.execute(
            db,
          );
          try {
            // Approval is tool-scoped: HTTP MCP remains available with code off.
            // The revoked code action is therefore rejected by the action gate.
            const rejected = await call(
              "/runs/" + r.id + "/approval",
              "POST",
              { actionId: a.id, allow: true },
              alice,
              409,
            );
            assert.equal(rejected.code, "ACTION_CONFLICT");
            await done;
            assert.equal(fake.commands.length, before);
            assert.equal(
              (await call("/runs/" + r.id + "/activity")).actions[0].status,
              "cancelled",
            );
          } finally {
            await sql`UPDATE feature_flags SET flags=jsonb_set(flags,'{code}','true') WHERE organization_id=${org}::uuid`.execute(
              db,
            );
          }
        },
      );
      await t.test(
        "project editors access shared workspace, viewers cannot execute",
        async () => {
          const p = (
            await sql<{
              id: string;
            }>`INSERT INTO projects(organization_id,owner_id,name) VALUES (${org}::uuid,${alice.id}::uuid,'Workspace ACL') RETURNING id`.execute(
              db,
            )
          ).rows[0]!;
          const c = await call("/conversations", "POST", {
            title: "Shared",
            projectId: p.id,
          });
          await sql`INSERT INTO project_members(project_id,user_id,role) VALUES (${p.id}::uuid,${bob.id}::uuid,'editor')`.execute(
            db,
          );
          assert.equal(
            (
              await call(
                "/conversations/" + c.id + "/workspace",
                "GET",
                undefined,
                bob,
              )
            ).state,
            "suspended",
          );
          await sql`UPDATE project_members SET role='viewer' WHERE project_id=${p.id}::uuid`.execute(
            db,
          );
          await call(
            "/conversations/" + c.id + "/workspace",
            "GET",
            undefined,
            bob,
            403,
          );
        },
      );
      await t.test(
        "source audits discard truncated prose, request a real file and fail closed on a second omission",
        async () => {
          await fake.writeFile("audit.ts", "export const note=42;", null);
          for (const skip of [false, true]) {
            await replenish();
            const project = (
              await sql<{
                id: string;
              }>`INSERT INTO projects(organization_id,owner_id,name) VALUES (${org}::uuid,${alice.id}::uuid,${"Source audit " + skip}) RETURNING id`.execute(
                db,
              )
            ).rows[0]!;
            const c = await call("/conversations", "POST", {
              title: "Source audit",
              projectId: project.id,
            });
            await call("/conversations/" + c.id + "/preferences", "PATCH", {
              approvalMode: "full",
            });
            const r = await call("/conversations/" + c.id + "/runs", "POST", {
              mode: "code",
              approvalMode: "full",
              requestId: randomUUID(),
              providerId: provider,
              model: "code",
              content:
                "Audit the source files in audit.ts. Use only read_file. AUDIT_FIXTURE " +
                (skip ? "SKIP_READ" : ""),
            });
            const start = modelPayloads.length;
            await executeRun(db, key, r.id, runtime);
            const snapshot = await call("/conversations/" + c.id);
            const run = (
              await sql<{
                status: string;
                error_code: string | null;
              }>`SELECT status,error_code FROM chat_runs WHERE id=${r.id}::uuid`.execute(
                db,
              )
            ).rows[0]!;
            const answer =
              snapshot.messages.find(
                (m: { role: string }) => m.role === "assistant",
              )?.content ?? "";
            assert.doesNotMatch(answer, /Fabricated/);
            assert.deepEqual(modelPayloads[start + 1]?.tool_choice, {
              type: "function",
              function: { name: "read_file" },
            });
            assert.doesNotMatch(
              JSON.stringify(modelPayloads[start + 1]?.tools),
              /"(?:execute|edit_file|write_file)"/,
            );
            assert.equal(modelPayloads.length - start, skip ? 2 : 3);
            if (skip) assert.equal(run.error_code, "SOURCE_TOOL_REQUIRED");
            else {
              assert.equal(run.status, "completed");
              assert.match(answer, /Observed source/);
              const advertised = modelPayloads.at(-1)?.tools as {
                function: { name: string };
              }[];
              assert.deepEqual(
                advertised.map((t) => t.function.name),
                ["read_file"],
              );
              assert.match(
                JSON.stringify(modelPayloads.at(-1)?.messages),
                /note=42/,
              );
            }
          }
        },
      );
      await t.test("code flag enforced on direct API", async () => {
        await sql`UPDATE feature_flags SET flags='{"chat":true,"code":false}' WHERE organization_id=${org}::uuid`.execute(
          db,
        );
        // Keep this check independent of the send quota used by earlier runs.
        const owner = await actor();
        const c = await call(
          "/conversations",
          "POST",
          { title: "Disabled" },
          owner,
        );
        const rejected = await call(
          "/conversations/" + c.id + "/runs",
          "POST",
          {
            mode: "code",
            requestId: randomUUID(),
            providerId: provider,
            model: "code",
            content: "Run",
          },
          owner,
          403,
        );
        assert.equal(rejected.code, "CODE_DISABLED");
      });
    } finally {
      try {
        if (provisioned)
          for await (const o of storage.objects()) await storage.remove(o.key);
      } finally {
        storage.close();
        await app.close();
        await fixture.close();
        await db.destroy();
        await root.query("DROP DATABASE " + name + " WITH (FORCE)");
        await root.end();
      }
    }
  },
);
