import assert from "node:assert/strict";
import test from "node:test";
import { editContent, planEdit } from "../../packages/agent/src/file-edit.ts";
import { FileRevisions } from "../../packages/agent/src/file-revisions.ts";
import { installResource } from "../../packages/execution/src/install-resource.ts";
import type { Executor } from "@runoza/execution";

test("exact matches take priority, ambiguous ranges never select a best guess", () => {
  const block = "start\n  longValue(12345)\nend";
  const variant = block.replace("12345", "12354");
  assert.equal(
    editContent(variant + "\n" + block, block, "done"),
    variant + "\ndone",
  );
  assert.throws(
    () => editContent(block + "\n" + block, block, "done"),
    /FILE_EDIT_AMBIGUOUS/,
  );
  assert.throws(
    () => editContent(variant + "\n" + variant, block, "done"),
    /FILE_EDIT_AMBIGUOUS/,
  );
  assert.throws(
    () => editContent("start\nreturn false\nend", block, "done"),
    /FILE_EDIT_MATCH/,
  );
  assert.throws(
    () =>
      editContent(
        "{\n  longValue(12354)\n}",
        "{\n  longValue(12345)\n}",
        "done",
      ),
    /FILE_EDIT_MATCH/,
  );
  assert.throws(
    () => editContent("a\nb\nc", "a\nx\nc", "done"),
    /FILE_EDIT_MATCH/,
  );
  assert.throws(
    () => editContent("a\nb\nc", "a\nb\nc\n", "done"),
    /FILE_EDIT_MATCH/,
  );
});

test("bounded line recovery preserves offsets, indentation, CRLF and adjacent text", () => {
  const text = "Привет😀\r\n    let value = 2;\r\n    ready();\r\nlast";
  const from = "  let value = 2;\n  ready();\n";
  const to = "  let value = 3;\n  go();\n";
  const edit = planEdit(text, from, to);
  assert.equal(edit.offset, "Привет😀\r\n".length);
  assert.equal(
    edit.deleteCount,
    "    let value = 2;\r\n    ready();\r\n".length,
  );
  assert.equal(
    editContent(text, from, to),
    "Привет😀\r\n    let value = 3;\r\n    go();\r\nlast",
  );
  assert.equal(
    editContent(text, "    let value = 2;\n    ready();", ""),
    "Привет😀\r\n\r\nlast",
  );
  assert.throws(() => editContent("abc", "c", "\ud800"), /FILE_EDIT_INPUT/);
  assert.throws(() => editContent("😀", "\ud83d", "broken"), /FILE_EDIT_INPUT/);
  assert.throws(
    () => editContent("a".repeat(1048575) + "b", "b", "bc"),
    /FILE_SIZE/,
  );
});

test("only the owner's read can resolve a near match and review sees the real replacement", () => {
  const revisions = new FileRevisions();
  const actual = "def run():\n    return value(12354)\n# end";
  const args = {
    path: "code.py",
    oldText: actual.replace("12354", "12345"),
    newText: "ok",
  };
  revisions.seen("A", args.path, "rev1", actual);
  assert.deepEqual(revisions.resolve("A", "edit_file", args), {
    ...args,
    oldText: actual,
    expectedHash: "rev1",
  });
  assert.throws(
    () => revisions.resolve("B", "edit_file", args),
    /FILE_READ_REQUIRED/,
  );
  const stale = { ...args, expectedHash: "other" };
  assert.deepEqual(revisions.resolve("A", "edit_file", stale), stale);
  assert.equal(revisions.source("A", args.path, "other"), undefined);
  assert.throws(
    () => planEdit(actual, args.oldText, args.newText, false),
    /FILE_EDIT_MATCH/,
  );
  revisions.searched("A", [{ path: args.path, sha256: "rev2", text: actual }]);
  assert.equal(revisions.source("A", args.path, "rev1"), undefined);
  assert.throws(
    () => revisions.resolve("A", "edit_file", args),
    /FILE_READ_REQUIRED/,
  );
  assert.deepEqual(
    revisions.resolve("A", "edit_file", { ...args, oldText: actual }),
    { ...args, oldText: actual, expectedHash: "rev2" },
  );
});

test("an uncertain worker write is never replayed through the shell", async () => {
  for (const reply of [
    undefined,
    { output: "", exitCode: 0 },
    { output: "{}", exitCode: 0 },
    { output: "no acknowledgement", exitCode: 1 },
  ]) {
    let requests = 0;
    const ex = {
      fileSession: {
        run: async () => {
          requests++;
          if (!reply) throw Error("EXECUTION_UNKNOWN");
          return reply;
        },
      },
      execute: () => assert.fail("no replay"),
    } as unknown as Executor;
    await assert.rejects(
      installResource(
        ex,
        "resource",
        Buffer.alloc(60001),
        null,
        new AbortController().signal,
      ),
      /EXECUTION_UNKNOWN/,
    );
    assert.equal(requests, 1);
  }
});
