import { skillPackages as ruFixture } from "./ru-locales.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import {
  parseSkillDocument,
  skillPath,
  unpackSkillZip,
} from "../../packages/resources/src/skill-packages.ts";
const document =
  "---\nname: render-stl\ndescription: Render STL files\ndisable-model-invocation: true\nallowed-tools: execute\n---\nUse references/format.md.\n";
test("skill frontmatter retains invocation policy without granting foreign permissions", () => {
  const skill = parseSkillDocument(document);
  assert.equal(skill.name, "render-stl");
  assert.equal(skill.manifest.manualOnly, true);
  assert.deepEqual(skill.manifest.unsupported, []);
  assert.deepEqual(skill.manifest.allowedTools, ["execute"]);
  assert.equal(skill.content, "Use references/format.md.\n");
  for (const text of [
    "no frontmatter",
    "---\nname: ../escape\ndescription: no\n---\nx",
    "---\nname: good\nname: duplicate\ndescription: no\n---\nx",
  ])
    assert.throws(() => parseSkillDocument(text));
});
test("package paths and case aliases cannot escape or hide executable configuration", () => {
  for (const path of [
    "../SKILL.md",
    "/SKILL.md",
    "a/../../b",
    "a\\b",
    ".env",
    "a/.ssh/key",
    "C:/x",
    "a//b",
    "a/./b",
  ])
    assert.equal(skillPath(path), false, path);
  assert.equal(skillPath(ruFixture.fileName), true);
  const good = unpackSkillZip(
    zipSync({
      "SKILL.md": strToU8(document),
      "references/format.md": strToU8("format"),
    }),
  );
  assert.equal(good.length, 2);
  for (const files of [
    { "SKILL.md": strToU8(document), "../escape": strToU8("x") },
    { "SKILL.md": strToU8(document), "skill.md": strToU8("x") },
    { "no-manifest": strToU8("x") },
  ] as Record<string, Uint8Array>[])
    assert.throws(() => unpackSkillZip(zipSync(files)));
});
test("ZIP expansion is bounded by actual output and requires complete file streams", () => {
  const bomb = zipSync({
    "SKILL.md": strToU8(document),
    "asset.txt": new Uint8Array(11 * 1024 * 1024),
  });
  assert.ok(bomb.length < 20000);
  assert.throws(() => unpackSkillZip(bomb));
  const zip = zipSync({
    "SKILL.md": strToU8(document),
    "asset.txt": strToU8("x".repeat(5000)),
  });
  assert.throws(() => unpackSkillZip(zip.subarray(0, 60)));
});

test("one package root, nested paths and explicit metadata survive Finder ZIPs", () => {
  const archive = zipSync({
    "outer/monthly/SKILL.md": strToU8(document),
    "outer/monthly/scripts/sample.py": strToU8("print(42)"),
    "__MACOSX/outer/monthly/._SKILL.md": strToU8("ignored"),
    "outer/.DS_Store": strToU8("ignored"),
  });
  assert.deepEqual(
    unpackSkillZip(archive).map((f) => f.path),
    ["SKILL.md", "scripts/sample.py"],
  );
  for (const name of [
    "elsewhere/file",
    "s/SKILL.md",
    "outer/monthly/another/SKILL.md",
    "outer/monthly/.env",
    "outer/monthly/scripts/../secret",
  ]) {
    assert.throws(() =>
      unpackSkillZip(
        zipSync({
          "outer/monthly/SKILL.md": strToU8(document),
          [name]: strToU8("bad"),
        }),
      ),
    );
  }
  const doc = parseSkillDocument(
    document.replace(
      "allowed-tools: execute",
      "metadata:\n  version: 3\n  author: Sam\n  category: Finance\nallowed-tools: [execute, read_file, execute]",
    ),
  );
  assert.equal(doc.manifest.author, "Sam");
  assert.equal(doc.manifest.category, "Finance");
  assert.equal(doc.manifest.metadata?.version, "3");
  assert.deepEqual(doc.manifest.allowedTools, ["execute", "read_file"]);
  assert.throws(() =>
    parseSkillDocument(
      document.replace("allowed-tools: execute", "metadata: [1,2]"),
    ),
  );
  assert.throws(() =>
    parseSkillDocument(document.replace("Use references/format.md.", "  ")),
  );
});
