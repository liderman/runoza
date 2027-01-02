import test from "node:test";
import assert from "node:assert/strict";
import {
  vectors,
  fuse,
  validatedScores,
  batchRows,
  memoryWindow,
  memoryHash,
} from "@runoza/resources";
import { memoryInputSchema, memorySettingsSchema } from "@runoza/contracts";
test("vector requests reject missing, reordered duplicate, zero and mixed-dimension rows", () => {
  assert.deepEqual(
    vectors(
      [
        { index: 1, embedding: [2] },
        { index: 0, embedding: [1] },
      ],
      2,
    ),
    [[1], [2]],
  );
  for (const data of [
    [],
    [{ index: 0, embedding: [0] }],
    [{ index: 0, embedding: [NaN] }],
    [{ index: 1, embedding: [1] }],
    [
      { index: 0, embedding: [1] },
      { index: 1, embedding: [1, 2] },
    ],
  ])
    assert.throws(() => vectors(data, Math.max(1, data.length)));
});
test("RRF orders shared results first without dropping lexical hits", () => {
  const a = { id: "a" },
    b = { id: "b" },
    c = { id: "c" };
  assert.deepEqual(fuse([a, b], [c, b]), [b, a, c]);
  assert.notEqual(memoryHash("Enable CLI"), memoryHash("Do not enable CLI"));
});
test("ranking accepts only a complete finite score set", () => {
  assert.equal(validatedScores(["a"], [{ id: "a", score: 0.8 }]).get("a"), 0.8);
  for (const x of [
    [],
    [{ id: "b", score: 1 }],
    [{ id: "a", score: -1 }],
    [{ id: "a", score: NaN }],
  ])
    assert.throws(() => validatedScores(["a"], x));
});
test("batch matching handles unknown, duplicate and reordered custom IDs", () => {
  const ok = (custom_id: string) => ({
    custom_id,
    response: { status_code: 200, body: { custom_id } },
  });
  const rows = batchRows([ok("b"), ok("c"), ok("a"), ok("a")], ["a", "b", "d"]);
  assert.equal(rows.get("b")?.custom_id, "b");
  assert.equal(rows.get("a"), null);
  assert.equal(rows.has("c"), false);
  assert.equal(rows.has("d"), false);
});
test("overnight windows belong to the day they started", () => {
  const c = { timezone: "Europe/Berlin", days: [1], start: 22, end: 5 };
  assert.equal(memoryWindow(c, new Date("2026-03-03T02:00:00Z")), true);
  assert.equal(memoryWindow(c, new Date("2026-03-03T05:00:00Z")), false);
  assert.equal(memoryWindow(c, new Date("2026-03-03T22:00:00Z")), false);
});
test("memory inputs do not grant rights or allow unbounded background settings", () => {
  assert(!memoryInputSchema.safeParse({ role: "owner" }).success);
  assert(!memorySettingsSchema.safeParse({ concurrency: 500 }).success);
  assert(!memorySettingsSchema.safeParse({ backgroundTimeoutSec: 91 }).success);
  assert(!memorySettingsSchema.safeParse({ rankTimeoutMs: 0 }).success);
  assert(!memorySettingsSchema.safeParse({ queryTimeoutMs: 30001 }).success);
  assert(
    memorySettingsSchema.safeParse({
      rankTimeoutMs: 15000,
      queryTimeoutMs: 2500,
    }).success,
  );
  assert(
    memorySettingsSchema.safeParse({
      concurrency: 2,
      candidates: 3,
      batchSize: 25,
      embeddingSize: 16,
    }).success,
  );
});

import { toolAllowedInIntent, portableMemory } from "@runoza/contracts";
test("plan mode permits only read operations and rejects fabricated archive grants", () => {
  for (const t of ["memory_search", "memory_read", "chat_search", "chat_read"])
    assert(toolAllowedInIntent("plan", t));
  for (const t of ["memory_save", "memory_update", "memory_forget"])
    assert.equal(toolAllowedInIntent("plan", t), false);
  assert.equal(
    portableMemory.safeParse({
      text: "test",
      version: 1,
      role: "owner",
      author_id: "untrusted",
    }).success,
    false,
  );
});

import { writeMemoryArchive, readMemoryArchive } from "@runoza/contracts";
test("portable archive groups Markdown without allowing path names from topics", () => {
  const file = {
    format: "runoza-memory",
    version: 1,
    items: [{ topic: "../test", text: "<data>" }],
  };
  assert.deepEqual(
    JSON.parse(readMemoryArchive(writeMemoryArchive(file))),
    file,
  );
  assert.throws(() => readMemoryArchive(new Uint8Array(0)));
});

import { zipSync, strToU8 } from "fflate";
test("foreign archives only accept bounded Markdown documents without paths outside the archive", () => {
  const content = strToU8("A\n\nB");
  const safe = zipSync({ "memory/notes.md": content });
  assert.throws(() => readMemoryArchive(safe));
  assert.deepEqual(JSON.parse(readMemoryArchive(safe, true)), {
    memories: ["A", "B"],
  });
  for (const name of [
    "../private.md",
    "/absolute.md",
    "a.js",
    "notes.html",
    "nested/../a.md",
  ]) {
    assert.throws(() => readMemoryArchive(zipSync({ [name]: content }), true));
  }
});
import { completionBody, completionResult } from "@runoza/resources";
test("model-specific JSON compatibility still requires a single object", () => {
  const ref = { id: "test", url: "https://example.test", model: "model" };
  const normal = completionBody(ref, "test", []);
  assert.deepEqual(normal.response_format, { type: "json_object" });
  assert(!normal.chat_template_kwargs);
  const tuned = completionBody(
    { ...ref, promptJson: true, disableThinking: true, maxOutput: 2000 },
    "test",
    [],
  );
  assert.equal(tuned.response_format, undefined);
  assert.equal(tuned.chat_template_kwargs?.enable_thinking, false);
  assert.equal(tuned.max_tokens, 2000);
  const parse = (content: string) =>
    completionResult({ choices: [{ message: { content } }] });
  assert.deepEqual(parse("```json\n{}\n```"), {});
  for (const v of ["[]", "text {}", "null", "{}{}", ""])
    assert.throws(() => parse(v));
});
