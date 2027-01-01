import { checkInstructionLanguage } from "../tool-contract.ts";
import { skillLibrary as ruFixture } from "./ru-locales.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import {
  scanSkillDirectory,
  searchableSkills,
  type CatalogExtension,
} from "@runoza/resources";
import { searchQueryAllowed } from "@runoza/permissions";
import {
  localizedSkillDescription,
  pinnedSkillContext,
  scriptCopyExample,
} from "@runoza/contracts";
test("A single package script gets a copy example bound to its version without overwriting files", () => {
  const files = [{ path: "scripts/deck.py" }, { path: "assets/example.json" }];
  assert.deepEqual(scriptCopyExample("v1", files), {
    versionId: "v1",
    path: "scripts/deck.py",
    destination: "deck.py",
    expectedHash: null,
  });
  assert.equal(
    scriptCopyExample("v2", [...files, { path: "scripts/other.mjs" }]),
    undefined,
  );
  assert.equal(
    scriptCopyExample("v2", [{ path: "scripts/nested/run.py" }]),
    undefined,
  );
});
test("Every bundled skill has valid English metadata, belongs to a set, and can precede a web search", async () => {
  const entries = await scanSkillDirectory(
    resolve("packages/agent/src/skills"),
    true,
  );
  const members = new Set(entries.flatMap((e) => e.members ?? []));
  assert.equal(entries.filter((x) => x.members).length, 6);
  assert.equal(members.size, 24);
  assert.deepEqual(
    entries.find((e) => e.name === "widgets")?.doc?.manifest.allowedTools,
    [
      "widget_create",
      "widget_read",
      "widget_update",
      "artifact_create",
      "artifact_upload",
      "artifact_publish",
    ],
  );
  assert.deepEqual(
    entries.find((e) => e.name === "artifacts")?.doc?.manifest.allowedTools,
    [
      "artifact_list",
      "artifact_create",
      "artifact_read",
      "artifact_upload",
      "artifact_publish",
      "artifact_visibility",
    ],
  );
  for (const entry of entries) {
    const candidate = { ...entry, source: "builtin" };
    assert.match(
      localizedSkillDescription(candidate, "ru"),
      ruFixture.cyrillic,
    );
    assert.equal(
      localizedSkillDescription({ ...candidate, source: "organization" }, "ru"),
      entry.description,
    );
    checkInstructionLanguage(entry.name + " " + entry.description, entry.key);
    if (!entry.doc) continue;
    checkInstructionLanguage(entry.doc.content, entry.key);
    assert.ok(members.has(entry.key), entry.key);
    assert.match(entry.name, /^[a-z0-9-]+$/);
    assert.ok(entry.description.length <= 160, entry.key);
    assert.equal(entry.doc.manifest.manualOnly, false);
    assert.ok(
      searchQueryAllowed(
        "Python tomllib library added version",
        "Search online for the first Python version with tomllib",
        [{ tool: "skills_read", output: entry.doc.content }],
      ),
      entry.key,
    );
  }
  assert.equal(
    entries.some((e) => e.name === "captcha"),
    false,
  );
});
test("localized search matches device skills without translating their model metadata", () => {
  const skill: CatalogExtension = {
    id: "builtin:runoza-browser",
    name: "Runóza Browser",
    description: "Navigate visible tabs.",
    source: "builtin",
    kind: "skill",
    enabled: true,
    available: true,
    pinned: true,
    reason: null,
    versionId: "builtin:runoza-browser",
  };
  const page = searchableSkills([skill], ruFixture.tabs);
  assert.equal(page.skills[0]?.description, skill.description);
  checkInstructionLanguage(JSON.stringify(page), skill.name);
  checkInstructionLanguage(pinnedSkillContext([skill]), skill.name);
});

test("Only pinned metadata enters context and catalog search pages use relevance, likes and stable IDs", () => {
  const items: CatalogExtension[] = Array.from({ length: 34 }, (_, i) => ({
    id: String(i),
    name: "code-" + i,
    description: "review",
    source: "builtin",
    kind: "skill",
    enabled: false,
    pinned: i === 0,
    available: i !== 33,
    likes: i,
    reason: null,
    versionId: "v" + i,
  }));
  const prompt = pinnedSkillContext(items);
  assert.match(prompt, /code-0/);
  assert.doesNotMatch(prompt, /code-1/);
  const first = searchableSkills(items, "review");
  assert.equal(first.skills[0]?.id, "32");
  assert.ok(!("versionId" in first.skills[0]!));
  assert.equal(first.nextOffset, 20);
  const second = searchableSkills(items, "review", 20);
  assert.equal(second.skills.length, 13);
  assert.equal(second.nextOffset, null);
  assert.equal(searchableSkills(items, "code-24").skills[0]?.id, "24");
});
