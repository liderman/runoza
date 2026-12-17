import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import * as fs from "node:fs/promises";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  fileOperation,
  observeFileHashes,
} from "../../packages/execution/src/files.ts";
import { installResource } from "../../packages/execution/src/install-resource.ts";
import type { Executor } from "@runoza/execution";
const require = createRequire(import.meta.url);
const { createHost, safePath } = require("../../apps/desktop/src/host.cjs");
const {
  atomicFile,
  withFileLock,
} = require("../../apps/desktop/src/atomic-file.cjs");
const nativeFs = require("node:fs/promises");
const sha = (text: string | Buffer) =>
  createHash("sha256").update(text).digest("hex");
const signal = () => AbortSignal.timeout(30000);
function executor(root: string, inject = "", omitOutput = false): Executor {
  return {
    workspaceRoot: root,
    async execute(command: string, abort: AbortSignal) {
      const match = command.match(
        /exec\(base64\.b64decode\("([A-Za-z0-9+/=]+)"\)\)' ([A-Za-z0-9+/=]+)$/,
      );
      assert.ok(match, "expected the production Python transport envelope");
      const code = Buffer.from(match[1]!, "base64").toString("utf8");
      try {
        const result = await promisify(execFile)(
          "python3",
          ["-c", inject + code, match[2]!],
          {
            signal: abort,
            maxBuffer: 2097152,
          },
        );
        return { output: omitOutput ? "" : result.stdout, exitCode: 0 };
      } catch (error) {
        const e = error as Error & {
          code: number | string;
          stdout?: string;
          stderr?: string;
        };
        // Only completed process failures become execution results. Transport /
        // cancellation failures retain their original ambiguous semantics.
        if (typeof e.code !== "number") throw error;
        return {
          output: (e.stdout ?? "") + (e.stderr ?? ""),
          exitCode: e.code,
        };
      }
    },
  } as unknown as Executor;
}
const write = (
  e: Executor,
  content: string,
  hash: string | null,
  append = false,
) =>
  fileOperation(
    e,
    "write",
    "file.txt",
    { content, expectedHash: hash, append },
    signal(),
  );

test("server managed writers share one lock across text and resource replacement", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "runoza-atomic-server-"));
  try {
    for (const second of ["write", "install"] as const) {
      await fs.writeFile(join(root, "file.txt"), "before", { mode: 0o751 });
      await fs.chmod(join(root, "file.txt"), 0o751);
      // Widen the check/write window in both independent Python processes.
      const e = executor(
        root,
        "import os,time\n_original_fsync=os.fsync\ndef slow_fsync(fd):\n time.sleep(0.15)\n return _original_fsync(fd)\nos.fsync=slow_fsync\n",
      );
      const outcomes = await Promise.allSettled([
        write(e, "first", sha("before")),
        second === "write"
          ? write(e, "second", sha("before"))
          : installResource(
              e,
              "file.txt",
              Buffer.from("second"),
              sha("before"),
              signal(),
            ),
      ]);
      assert.equal(outcomes.filter((r) => r.status === "fulfilled").length, 1);
      const rejected = outcomes.find(
        (r) => r.status === "rejected",
      ) as PromiseRejectedResult;
      assert.match(String(rejected.reason), /FILE_CONFLICT/);
      assert.ok(
        ["first", "second"].includes(
          await fs.readFile(join(root, "file.txt"), "utf8"),
        ),
      );
      assert.equal((await fs.stat(join(root, "file.txt"))).mode & 0o777, 0o751);
      assert.deepEqual(await fs.readdir(root), ["file.txt"]);
      const current = await fs.readFile(join(root, "file.txt"));
      await installResource(
        e,
        "file.txt",
        Buffer.from("installed"),
        sha(current),
        signal(),
      );
      assert.equal((await fs.stat(join(root, "file.txt"))).mode & 0o777, 0o751);
    }
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("server create is exclusive, append preserves bytes, failed staged writes leave target intact", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "runoza-atomic-failure-"));
  try {
    const e = executor(root);
    const created = await Promise.allSettled([
      write(e, "one", null),
      write(e, "two", null),
    ]);
    assert.equal(created.filter((r) => r.status === "fulfilled").length, 1);
    const before = await fs.readFile(join(root, "file.txt"));
    await write(e, "\r\nЮ😀", sha(before), true);
    const expected = Buffer.concat([before, Buffer.from("\r\nЮ😀")]);
    assert.deepEqual(await fs.readFile(join(root, "file.txt")), expected);
    for (const injected of [
      "import os\n_original_write=os.write\ndef failed_write(fd,data):\n _original_write(fd,data[:2])\n raise OSError('fixture disk full')\nos.write=failed_write\n",
      "import os\ndef failed_sync(fd):\n raise OSError('fixture sync failure')\nos.fsync=failed_sync\n",
      "import os\ndef failed_replace(*args,**kwargs):\n raise OSError('fixture replace failure')\nos.replace=failed_replace\n",
    ]) {
      await assert.rejects(
        write(executor(root, injected), "replacement", sha(expected)),
      );
      assert.deepEqual(await fs.readFile(join(root, "file.txt")), expected);
      assert.deepEqual(await fs.readdir(root), ["file.txt"]);
    }
    await assert.rejects(
      write(executor(root, "", true), "committed", sha(expected)),
      /EXECUTION_UNKNOWN/,
    );
    assert.equal(
      await fs.readFile(join(root, "file.txt"), "utf8"),
      "committed",
    );
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("desktop hosts serialize text and resource writes, preserve mode and reject stale hashes", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "runoza-atomic-desktop-"));
  const hosts = [
    createHost({ approve: async () => true, pty: {} }),
    createHost({ approve: async () => true, pty: {} }),
  ];
  try {
    await fs.writeFile(join(root, "file.txt"), "before");
    await fs.chmod(join(root, "file.txt"), 0o751);
    const results = await Promise.allSettled([
      hosts[0].action(
        root,
        "files.write",
        { path: "file.txt", content: "first", expectedHash: sha("before") },
        "a",
      ),
      hosts[1].action(
        root,
        "files.install",
        {
          path: "file.txt",
          base64: Buffer.from("second").toString("base64"),
          expectedHash: sha("before"),
        },
        "b",
      ),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.match(
      String(
        (results.find((r) => r.status === "rejected") as PromiseRejectedResult)
          .reason,
      ),
      /FILE_CONFLICT/,
    );
    if (process.platform !== "win32")
      assert.equal((await fs.stat(join(root, "file.txt"))).mode & 0o777, 0o751);
    assert.deepEqual(await fs.readdir(root), ["file.txt"]);
    const current = await fs.readFile(join(root, "file.txt"));
    await hosts[1].action(
      root,
      "files.install",
      {
        path: "file.txt",
        base64: Buffer.from("installed").toString("base64"),
        expectedHash: sha(current),
      },
      "install-success",
    );
    if (process.platform !== "win32")
      assert.equal((await fs.stat(join(root, "file.txt"))).mode & 0o777, 0o751);
  } finally {
    hosts.forEach((host) => host.stop());
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("desktop queued writes respect cancellation and stop without changing the destination", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "runoza-atomic-cancel-"));
  const host = createHost({ approve: async () => true, pty: {} });
  try {
    await fs.writeFile(join(root, "file.txt"), "before");
    for (const id of ["cancelled", "stopped"]) {
      let release!: () => void;
      let ready!: () => void;
      const entered = new Promise<void>((r) => {
        ready = r;
      });
      const held = withFileLock(await fs.realpath(root), async () => {
        ready();
        await new Promise<void>((r) => {
          release = r;
        });
      });
      await entered;
      const pending = host.action(
        root,
        "files.write",
        { path: "file.txt", content: "after", expectedHash: sha("before") },
        id,
      );
      // The host captures the generation synchronously before resolving the root.
      if (id === "cancelled") host.cancel(id);
      else host.stop();
      release();
      await held;
      await assert.rejects(pending, /EXECUTION_CANCELLED/);
      assert.equal(await fs.readFile(join(root, "file.txt"), "utf8"), "before");
    }
  } finally {
    host.stop();
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("desktop rechecks external edits and symlinks before commit and keeps old bytes on rename failure", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "runoza-atomic-verify-"));
  const target = join(root, "file.txt");
  try {
    await fs.writeFile(target, "before");
    let checks = 0;
    await assert.rejects(
      atomicFile(
        root,
        target,
        Buffer.from("after"),
        sha("before"),
        async () => {
          if (++checks === 2) await fs.writeFile(target, "external");
        },
        () => {},
      ),
      /FILE_CONFLICT/,
    );
    assert.equal(await fs.readFile(target, "utf8"), "external");
    if (process.platform !== "win32") {
      checks = 0;
      await fs.writeFile(join(root, "outside.txt"), "outside");
      await assert.rejects(
        atomicFile(
          root,
          target,
          Buffer.from("after"),
          sha("external"),
          async () => {
            if (++checks === 2) {
              await fs.unlink(target);
              await fs.symlink(join(root, "outside.txt"), target);
            }
            await safePath(root, "file.txt", true);
          },
          () => {},
        ),
        /FILE_PATH/,
      );
      assert.equal(
        await fs.readFile(join(root, "outside.txt"), "utf8"),
        "outside",
      );
      await fs.unlink(target);
      await fs.unlink(join(root, "outside.txt"));
      await fs.writeFile(target, "external");
    }
    const originalOpen = nativeFs.open;
    nativeFs.open = async (...args: unknown[]) => {
      const file = await originalOpen(...args);
      if (String(args[0]).includes(".runoza-write-"))
        file.sync = async () => {
          throw Error("fixture fsync failure");
        };
      return file;
    };
    try {
      await assert.rejects(
        atomicFile(
          root,
          target,
          Buffer.from("after"),
          sha("external"),
          async () => {},
          () => {},
        ),
        /fixture fsync failure/,
      );
    } finally {
      nativeFs.open = originalOpen;
    }
    assert.equal(await fs.readFile(target, "utf8"), "external");
    const original = nativeFs.rename;
    nativeFs.rename = async () => {
      throw Error("fixture rename failure");
    };
    try {
      await assert.rejects(
        atomicFile(
          root,
          target,
          Buffer.from("after"),
          sha("external"),
          async () => {},
          () => {},
        ),
        /fixture rename failure/,
      );
    } finally {
      nativeFs.rename = original;
    }
    assert.equal(await fs.readFile(target, "utf8"), "external");
    assert.deepEqual(await fs.readdir(root), ["file.txt"]);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("server interrupted writer does not turn an unconfirmed outcome into a retryable file error", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "runoza-atomic-killed-"));
  try {
    await fs.writeFile(join(root, "file.txt"), "before");
    const e = executor(root, "import os\nos.fsync=lambda fd: os._exit(137)\n");
    await assert.rejects(write(e, "after", sha("before")), /EXECUTION_UNKNOWN/);
    assert.equal(await fs.readFile(join(root, "file.txt"), "utf8"), "before");
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("server journal batches only selected hashes with a shared size limit", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "runoza-journal-"));
  try {
    await fs.mkdir(join(root, "dir"));
    await fs.writeFile(join(root, "dir", "a.txt"), "not for transport");
    await fs.writeFile(join(root, "b.bin"), Buffer.alloc(262144));
    await fs.writeFile(join(root, "empty"), "");
    await fs.symlink(join(root, "empty"), join(root, "link"));
    await fs.symlink(join(root, "dir"), join(root, "alias"));
    const e = executor(root);
    const execute = e.execute;
    let calls = 0;
    e.execute = async (...args) => {
      calls++;
      const result = await execute(...args);
      assert.doesNotMatch(result.output, /not for transport|a\.txt/);
      return result;
    };
    const paths = [
      "link",
      "alias/a.txt",
      "missing",
      "dir/a.txt",
      "b.bin",
      "empty",
    ];
    assert.deepEqual(
      await observeFileHashes(e, paths, signal()),
      new Map([
        ["dir/a.txt", sha("not for transport")],
        ["empty", sha("")],
      ]),
    );
    assert.equal(calls, 1);
    await assert.rejects(
      observeFileHashes(e, ["../file"], signal()),
      /FILE_PATH/,
    );
    await assert.rejects(
      observeFileHashes(e, Array(21).fill("a"), signal()),
      /FILE_LIST_LIMIT/,
    );
    await assert.rejects(observeFileHashes(e, paths, AbortSignal.abort()));
    assert.equal(calls, 1);
    assert.equal(
      await observeFileHashes(executor(root, "", true), paths, signal()),
      null,
    );
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

import { readSearchFiles } from "../../packages/execution/src/files.ts";
import { workspaceSearch } from "../../packages/agent/src/workspace-tools.ts";
test("search batches shortlisted UTF-8 files with the same hashes, pagination and link exclusions as single reads", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "runoza-search-"));
  try {
    await fs.mkdir(join(root, "src"));
    for (let i = 0; i < 25; i++)
      await fs.writeFile(
        join(root, "src", "f" + i + ".ts"),
        "first\nПример " + i + "\n",
      );
    await fs.writeFile(join(root, "src", "big.ts"), Buffer.alloc(5000, 65));
    await fs.writeFile(join(root, "src", "byte.ts"), Buffer.from([0xff, 0]));
    await fs.writeFile(join(root, ".env"), "Пример");
    await fs.symlink(join(root, "src"), join(root, "link"));
    const e = executor(root);
    e.listFiles = (path, signal) => fileOperation(e, "list", path, {}, signal);
    e.readFile = (path, signal) => fileOperation(e, "read", path, {}, signal);
    const search = () =>
      workspaceSearch(e, { path: "", query: "Пример" }, signal());
    const reference = await search();
    assert.equal(reference.matches.length, 25);
    assert.equal(reference.truncated, false);
    let calls = 0;
    e.readSearchFiles = (paths, limit, sig) => {
      calls++;
      assert.ok(paths.every((p) => p.startsWith("src/")));
      return readSearchFiles(e, paths, limit, sig);
    };
    assert.deepEqual(await search(), reference);
    assert.equal(calls, 2);
    const batch = await readSearchFiles(
      e,
      ["link/f1.ts", "src/big.ts", "src/f1.ts", "src/byte.ts"],
      80,
      signal(),
    );
    assert.deepEqual([...batch!.keys()], ["src/f1.ts", "src/byte.ts"]);
    assert.equal(batch!.get("src/byte.ts")!.content, null);
    assert.equal(batch!.get("src/f1.ts")!.sha256, sha("first\nПример 1\n"));
    await assert.rejects(
      readSearchFiles(e, ["../x"], 42, signal()),
      /FILE_PATH/,
    );
    await assert.rejects(
      readSearchFiles(e, ["x"], 1048577, signal()),
      /FILE_SIZE/,
    );
    await assert.rejects(readSearchFiles(e, ["x"], 42, AbortSignal.abort()));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("server and desktop page, append and replace files beyond the old ceiling with bounded windows and whole-file revision checks", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "runoza-pages-"));
  const { readWorkspace } = require("../../apps/desktop/src/atomic-file.cjs");
  const target = join(root, "file.txt");
  const prefix = "Ж😀\r\n".repeat(180000);
  const original = prefix + "last\n";
  try {
    for (const desktop of [false, true]) {
      await fs.writeFile(target, original);
      const e = executor(root);
      const read = (window: object) =>
        desktop
          ? readWorkspace(target, window, () => {})
          : fileOperation(e, "read", "file.txt", { window }, signal());
      const page = await read({ max: 20, startLine: 180001 });
      assert.equal(page.content, "last\n");
      assert.equal(page.sha256, sha(original));
      assert.equal(page.window.offset, prefix.length);
      assert.equal(page.window.totalLines, 180001);
      assert.equal(page.window.firstLine, 180001);
      assert.equal(page.window.chars, original.length);
      assert.equal(
        (await read({ max: 20, offset: prefix.length - 5 })).content,
        "Ж😀\r\nlast\n",
      );
      await assert.rejects(read({ max: 20, offset: 2 }), /FILE_RANGE/);
      const save = async (text: string, hash: string, append: boolean) =>
        desktop
          ? atomicFile(
              root,
              target,
              Buffer.from(text),
              hash,
              async () => {},
              () => {},
              { maxSize: Infinity, append },
            )
          : ((await write(e, text, hash, append)) as { sha256: string }).sha256;
      const replace = async (
        offset: number,
        deleteCount: number,
        content: string,
        expectedHash: string,
      ) => {
        const splice = { offset, deleteCount };
        return desktop
          ? atomicFile(
              root,
              target,
              Buffer.from(content),
              expectedHash,
              async () => {},
              () => {},
              { maxSize: Infinity, splice },
            )
          : (
              await fileOperation<{ sha256: string }>(
                e,
                "write",
                "file.txt",
                { content, expectedHash, splice },
                signal(),
              )
            ).sha256;
      };
      await assert.rejects(replace(2, 0, "bad", sha(original)), /FILE_RANGE/);
      await assert.rejects(
        replace(original.length, 1, "bad", sha(original)),
        /FILE_RANGE/,
      );
      const changed = await replace(
        prefix.length - 4,
        6,
        "insert",
        sha(original),
      );
      assert.equal(changed, sha(prefix.slice(0, -4) + "insertst\n"));
      assert.equal(
        await replace(prefix.length - 4, 6, "😀\r\nla", changed),
        sha(original),
      );
      const updated = await save("more", sha(original), true);
      assert.equal(updated, sha(original + "more"));
      await assert.rejects(save("bad", sha(original), true), /FILE_CONFLICT/);
      assert.equal(await save("small", updated, false), sha("small"));
      assert.equal(await fs.readFile(target, "utf8"), "small");
    }
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

import { randomUUID } from "node:crypto";
import { OpenTerminalAdapter } from "../../packages/execution/src/index.ts";
import { decodeTempFile } from "../../packages/execution/src/desktop.ts";
import { temporaryTools } from "../../packages/agent/src/temporary.ts";
test("conversation scratch is shared across turns and children, isolated from other chats, with no shell approval", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "runoza-chat-"));
  const host = createHost({
    approve: async () => assert.fail("no command approval"),
    pty: {},
  });
  const first = randomUUID(),
    second = randomUUID();
  const dirs = new Set<string>();
  try {
    for (const desktop of [false, true]) {
      const e = executor(
        root,
        "import os;os.environ['TMPDIR']=" + JSON.stringify(root) + "\n",
      );
      e.temporary = desktop
        ? async (conversation, request) =>
            decodeTempFile(
              await host.action(
                root,
                "temp.files",
                { conversation, ...request },
                randomUUID(),
              ),
            )
        : OpenTerminalAdapter.prototype.temporary.bind(e);
      const chat = (id: string) => temporaryTools(id, async () => e, signal());
      const use = async (id: string, input: object) => {
        const data = (await chat(id).perform(input)) as {
          directory: string;
          sha256: string;
          content: string;
        };
        dirs.add(data.directory);
        return data;
      };
      const { directory } = await use(first, { action: "path" });
      assert.equal((await use(first, { action: "path" })).directory, directory);
      assert.notEqual(
        (await use(second, { action: "path" })).directory,
        directory,
      );
      assert.equal((await fs.stat(directory)).mode & 0o077, 0);
      await use(first, { action: "mkdir", path: "nested" });
      const path = "nested/probe";
      const saved = await use(first, { action: "write", path, content: "one" });
      assert.equal(saved.sha256, sha("one"));
      await use(first, {
        action: "write",
        path,
        content: "two",
        append: true,
        expectedHash: saved.sha256,
      });
      assert.equal(
        (await use(first, { action: "read", path })).content,
        "onetwo",
      );
      const scoped = chat(first);
      const full = directory + "/" + path;
      assert.throws(
        () =>
          scoped.direct("write_file", {
            path: "../tmp/probe",
            content: "x",
            expectedHash: null,
          }),
        /TEMP_PATH/,
      );
      const nested = "$RUNOZA_TMPDIR/a/b/check.txt";
      await scoped.direct("write_file", {
        path: nested,
        content: "nested",
        expectedHash: null,
      });
      assert.equal(
        (await use(first, { action: "read", path: "a/b/check.txt" })).content,
        "nested",
      );
      await scoped.direct("execute", {
        command: 'mkdir -p "$RUNOZA_TMPDIR/a/b/c/d"',
      });
      await scoped.direct("execute", {
        command: 'mkdir -p "$RUNOZA_TMPDIR/a/b/c/d"',
      });
      assert.ok((await fs.stat(join(directory, "a/b/c/d"))).isDirectory());
      await assert.rejects(
        use(second, { action: "read", path: "a/b/check.txt" }),
      );
      await assert.rejects(
        scoped.direct("write_file", {
          path: "$RUNOZA_TMPDIR/bad/../escape",
          content: "x",
          expectedHash: null,
        })!,
      );
      await assert.rejects(fs.stat(join(directory, "bad")));

      await scoped.direct("edit_file", {
        path: full,
        oldText: "two",
        newText: "three",
        expectedHash: sha("onetwo"),
      });
      const found = await scoped.direct("workspace_search", {
        path: "$RUNOZA_TMPDIR",
        query: "onethree",
      });
      assert.match(JSON.stringify(found), /nested\/probe/);
      assert.equal(
        (await use(first, { action: "read", path })).content,
        "onethree",
      );
      await assert.rejects(use(second, { action: "read", path }));
      for (const bad of [
        "../escape",
        "/absolute",
        "a/../../b",
        "a\\..\\b",
        "",
        ".",
      ])
        await assert.rejects(use(first, { action: "delete", path: bad }));
      await fs.symlink(root, join(directory, "link"));
      await assert.rejects(
        scoped.direct("write_file", {
          path: "$RUNOZA_TMPDIR/link/folder/file.txt",
          content: "x",
          expectedHash: null,
        })!,
      );
      await assert.rejects(fs.stat(join(root, "folder")));
      await assert.rejects(
        use(first, { action: "write", path: "link/escape", content: "x" }),
      );
      assert.equal(
        chat(first).direct("execute", {
          command: 'rm "$RUNOZA_TMPDIR/nested/probe" && rm other',
        }),
        undefined,
      );
      await chat(first).direct("execute", {
        command: 'rm "$RUNOZA_TMPDIR/nested/probe"',
      });
      await assert.rejects(fs.stat(join(directory, path)));
      await use(first, { action: "delete", path: "nested" });
      await assert.rejects(fs.stat(join(root, "escape")));
    }
  } finally {
    for (const dir of dirs) {
      assert.ok(dir.endsWith(first) || dir.endsWith(second));
      await fs.rm(dir, { recursive: true, force: true });
    }
    await fs.rm(root, { recursive: true, force: true });
  }
});
test("search reaches late directories and window-spanning lines, paginates exact last hit", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "runoza-deep-"));
  try {
    for (let i = 0; i < 505; i++)
      await fs.mkdir(join(root, "dir" + String(i).padStart(3, "0")));
    const folder = "dir504";
    await fs.writeFile(
      join(root, folder, "late.txt"),
      "x".repeat(99999) + "NEEDLE\n" + "x".repeat(1000000) + "NEEDLE\n",
    );
    const e = executor(root);
    e.listPage = (dir, offset, sig) =>
      fileOperation(e, "list", dir, { offset }, sig);
    e.readFile = (file, sig, window) =>
      fileOperation(e, "read", file, { window }, sig);
    const host = createHost({ approve: async () => false, pty: {} });
    for (const offset of [0, 500]) {
      const entries = await e.listPage("", offset, signal());
      const desktop = await host.action(
        root,
        "files.list",
        { path: "", offset },
        randomUUID(),
      );
      assert.deepEqual(
        entries.map((a) => a.name),
        desktop.map((a: { name: string }) => a.name),
      );
    }
    const real = e.listPage;
    e.listPage = (dir, offset, sig) =>
      dir && dir !== folder ? Promise.resolve([]) : real(dir, offset, sig);
    const find = (offset: number) =>
      workspaceSearch(
        e,
        { path: "", query: "NEEDLE", offset, limit: 1 },
        signal(),
      );
    const first = await find(0),
      last = await find(1);
    assert.equal(first.nextOffset, 1);
    assert.equal(first.matches[0]?.line, 1);
    assert.equal(last.matches[0]?.line, 2);
    assert.equal(last.nextOffset, null);
    assert.equal(last.unreadable, 0);
    assert.equal(last.truncated, false);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

import { FileSession } from "../../packages/execution/src/file-session.ts";
import { spawn } from "node:child_process";
test("persistent filesystem worker serves multiple operations and native search agrees with desktop", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "runoza-files-"));
  let starts = 0;
  const host = createHost({
    approve: async () => assert.fail("no shell"),
    pty: {},
  });
  const adapter = new OpenTerminalAdapter(
    {
      url: "",
      token: "",
      id: "fixture",
      generation: randomUUID(),
      workspaceRoot: root,
    },
    async () => {},
  );
  const transport = new FileSession({
    start: async () => String(++starts),
    close: async () => {},
    check: async () => {},
    async attach(_id, output, closed) {
      let child: ReturnType<typeof spawn> | undefined;
      return {
        input(data) {
          if (child) {
            child.stdin!.write(data);
            return;
          }
          assert.match(data, /^stty raw -echo && exec python3/);
          child = spawn("/bin/sh", [
            "-c",
            data.replace("stty raw -echo && ", ""),
          ]);
          child.stdout!.on("data", (chunk) => output(chunk.toString()));
          child.once("close", closed);
        },
        disconnect() {
          child?.kill();
        },
        resize() {},
      };
    },
  });
  Object.assign(adapter, { fileSession: transport });
  try {
    const first = "z".repeat(65534) + "needle";
    await fs.writeFile(join(root, "first.txt"), first);
    await adapter.writeFile("second.txt", "needle two", null, signal());
    assert.equal(
      (await adapter.readFile("second.txt", signal())).content,
      "needle two",
    );
    await fs.writeFile(join(root, ".env"), "needle");
    await fs.symlink(join(root, "first.txt"), join(root, "link"));
    const query = {
      path: "",
      query: "needle",
      glob: "*",
      limit: 1,
      pageChars: 30000,
      offset: 0,
      trustedOnly: false,
    };
    for (const offset of [0, 1]) {
      const args = { ...query, offset };
      const page = await adapter.searchPage(args, signal());
      assert.equal(page.matches[0]?.path, offset ? "second.txt" : "first.txt");
      assert.equal(page.truncated, offset === 0);
      const desktop = await host.action(
        root,
        "files.search",
        args,
        randomUUID(),
      );
      assert.deepEqual(desktop, page);
    }
    assert.equal(starts, 1);
  } finally {
    await transport.close();
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("managed probes preserve later writes and refuse unrelated desktop files", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "runoza-probes-"));
  const host = createHost({ approve: async () => true, pty: {} });
  try {
    const path = "probe.js",
      p = {
        path,
        content: "probe",
        expectedHash: null,
        disposable: true,
        conversation: "chat",
      };
    const cleanup = { path, expectedHash: sha("probe"), conversation: "chat" };
    await host.action(root, "files.write", p, "1");
    await assert.rejects(
      host.action(
        root,
        "files.cleanup",
        { ...cleanup, conversation: "other" },
        "2",
      ),
      /FILE_CONFLICT/,
    );
    await host.action(root, "files.cleanup", cleanup, "3");
    await assert.rejects(fs.stat(join(root, path)), /ENOENT/);
    await host.action(root, "files.write", p, "4");
    await fs.writeFile(join(root, path), "user");
    await assert.rejects(
      host.action(root, "files.cleanup", cleanup, "5"),
      /FILE_CONFLICT/,
    );
    const e = executor(root);
    await assert.rejects(
      fileOperation(
        e,
        "cleanup",
        path,
        { expectedHash: sha("probe") },
        signal(),
      ),
      /FILE_CONFLICT/,
    );
    assert.equal(await fs.readFile(join(root, path), "utf8"), "user");
    await fileOperation(
      e,
      "cleanup",
      path,
      { expectedHash: sha("user") },
      signal(),
    );
    await assert.rejects(fs.stat(join(root, path)), /ENOENT/);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
