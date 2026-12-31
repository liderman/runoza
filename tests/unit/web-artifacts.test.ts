import { webArtifacts as ruFixture } from "./ru-locales.ts";
import { resolve } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import type { Database } from "@runoza/db";
import {
  webFileType,
  webReference,
  scanSkillDirectory,
} from "@runoza/resources";
import { artifactTools } from "../../packages/agent/src/artifact-tools.ts";
import { skillLoader } from "../../packages/agent/src/agent-team-store.ts";
import { dataBlock } from "../../packages/agent/src/tool-output.ts";

test("the built-in skill pins all available artifact tools with their actual input schemas", async () => {
  const entries = await scanSkillDirectory(
    resolve("packages/agent/src/skills"),
    true,
  );
  const doc = entries.find((x) => x.name === "artifacts")!.doc!;
  const read = {
    name: "skills_read",
    label: "skills_read",
    description: "Read",
    parameters: { type: "object" as const, properties: {} },
    execute: async () => ({
      content: [
        dataBlock({
          name: "artifacts",
          manifest: doc.manifest,
          instructions: doc.content,
        }),
      ],
      details: {},
    }),
  };
  const tools: AgentTool[] = artifactTools.map((t) => ({
    ...read,
    name: t.name,
    parameters: t.inputSchema,
    description: t.description,
  }));
  const load = (active: AgentTool[]) =>
    skillLoader(
      {} as Database,
      "run",
      read,
      new AbortController().signal,
      active,
      [],
    )("version");
  const skill = await load(tools);
  assert.deepEqual(
    skill.allowedTools,
    tools.map((t) => t.name),
  );
  for (const tool of tools) assert.ok(skill.pinned.includes(tool.name));
  assert.match(skill.pinned, /inputSchema/);
  assert.match(skill.pinned, /source/);
  assert.equal((await load([])).pinned, "");
});
test("artifact links resolve only on the configured origin and paths stay inside the app", () => {
  const slug = "sky-1234567890abcdefabcd",
    origin = "https://example.test",
    path = "/a/" + slug + "/";
  const localized = ruFixture.slug;
  assert.equal(
    webReference("/a/" + encodeURIComponent(localized) + "/", origin),
    localized,
  );
  for (const ref of [path, origin + path])
    assert.equal(webReference(ref, origin), slug);
  for (const ref of [
    "https://other.example" + path,
    "//example.test" + path,
    path + "index.html",
    path + "../",
  ])
    assert.throws(() => webReference(ref, origin));
  for (const file of [
    "../app.js",
    "/a.js",
    "lib/../a.js",
    "%2f.js",
    "a\\b.js",
    "a//b.js",
    "a.php",
    ".env",
    "x.css/constructor",
    "noext",
  ])
    assert.throws(() => webFileType(file));
  assert.equal(webFileType(ruFixture.imagePath), "image/png");
});
