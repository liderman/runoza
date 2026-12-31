import { desktop as ruFixture } from "./ru-locales.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, rm, readFile, symlink, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { observeWorkspace } from "../../packages/agent/src/change-journal.ts";
import { FakeExecutor } from "@runoza/execution";
const require = createRequire(import.meta.url);
const { createHost } = require("../../apps/desktop/src/host.cjs");
test("clipboard writes are limited to the configured main document, never reads or browser panels", () => {
  const {
    configureClipboard,
  } = require("../../apps/desktop/src/clipboard-permission.cjs");
  const server = "https://app.example";
  const contents = {
    mainFrame: { url: server + "/chat" },
    isDestroyed: () => false,
  };
  let check: Function, request: Function;
  configureClipboard(
    {
      setPermissionCheckHandler: (fn: Function) => {
        check = fn;
      },
      setPermissionRequestHandler: (fn: Function) => {
        request = fn;
      },
    },
    contents,
    () => server,
  );
  const write = "clipboard-sanitized-write";
  for (const [sender, perm, main, url, want] of [
    [contents, write, true, server + "/chat", true],
    [contents, "clipboard-read", true, server, false],
    [contents, "media", true, server, false],
    [{}, write, true, server, false],
    [contents, write, false, server, false],
    [contents, write, true, server + ".invalid", false],
    [contents, write, true, "file:///index.html", false],
    [contents, write, true, undefined, false],
  ] as const) {
    const details = { isMainFrame: main, requestingUrl: url };
    assert.equal(check!(sender, perm, server, details), want);
    let result;
    request!(sender, perm, (allowed: boolean) => (result = allowed), details);
    assert.equal(result, want);
  }
  contents.mainFrame.url = "https://other.invalid";
  assert.equal(
    check!(contents, write, server, {
      isMainFrame: true,
      requestingUrl: server,
    }),
    false,
  );
});
const proxyPath = "../../deploy/compose/egress-proxy.mjs";
test("desktop batches shell observation without transferring file contents", async () => {
  const root = await mkdtemp(join(tmpdir(), "runoza-observe-"));
  const host = createHost({ approve: async () => true, pty: {} });
  let requests = 0;
  try {
    for (const path of [
      ".env",
      ...Array.from({ length: 22 }, (_, i) => "file" + i),
    ])
      await host.action(
        root,
        "files.write",
        { path, content: "private test text", expectedHash: null },
        path,
      );
    await symlink(join(root, "file1"), join(root, "link"));
    class Local extends FakeExecutor {
      override async listFiles(path: string) {
        requests++;
        return host.action(root, "files.list", { path }, "list");
      }
      override async readFile(): Promise<never> {
        throw Error("unexpected file download");
      }
      async observeHashes(paths: string[]): Promise<Map<string, string>> {
        requests++;
        const data = await host.action(root, "files.hashes", { paths }, "hash");
        assert.doesNotMatch(
          JSON.stringify(data),
          /private test text|\.env|link/,
        );
        return new Map(data);
      }
    }
    const hashes = await observeWorkspace(
      new Local(),
      new AbortController().signal,
    );
    assert.equal(hashes.size, 20);
    assert.equal(requests, 2);
    class Snapshot extends Local {
      async observeWorkspace(): Promise<Map<string, string>> {
        requests++;
        return new Map(await host.action(root, "files.observe", {}, "observe"));
      }
    }
    const observed = await observeWorkspace(
      new Snapshot(),
      new AbortController().signal,
    );
    assert.deepEqual(observed, hashes);
    assert.equal(requests, 3);

    assert.equal(
      hashes.get("file1"),
      (await host.action(root, "files.read", { path: "file1" }, "read")).sha256,
    );
    assert.deepEqual(
      await host.action(
        root,
        "files.hashes",
        { paths: ["link", "../file1"] },
        "bad",
      ),
      [],
    );
    await assert.rejects(
      host.action(
        root,
        "files.hashes",
        { paths: Array(21).fill("file1") },
        "bad",
      ),
      /FILE_LIST_LIMIT/,
    );
  } finally {
    host.stop();
    await rm(root, { recursive: true, force: true });
  }
});
test("desktop files: large append, conflict and symlink rejection", async () => {
  const root = await mkdtemp(join(tmpdir(), "runoza-host-"));
  const host = createHost({ approve: async () => true, pty: {} });
  try {
    await host.action(
      root,
      "files.write",
      { path: "large.txt", content: "a".repeat(50000), expectedHash: null },
      "1",
    );
    const first = await host.action(
      root,
      "files.read",
      { path: "large.txt" },
      "2",
    );
    await host.action(
      root,
      "files.write",
      {
        path: "large.txt",
        content: ruFixture.letter.repeat(25000),
        expectedHash: first.sha256,
        append: true,
      },
      "3",
    );
    assert.equal((await readFile(join(root, "large.txt"))).length, 100000);
    await assert.rejects(
      host.action(
        root,
        "files.write",
        { path: "large.txt", content: "bad", expectedHash: first.sha256 },
        "4",
      ),
      /FILE_CONFLICT/,
    );
    await symlink("/etc", join(root, "outside"));
    await assert.rejects(
      host.action(root, "files.read", { path: "outside/hosts" }, "5"),
      /FILE_PATH/,
    );
    await assert.rejects(
      host.action(root, "files.read", { path: "../escape" }, "6"),
      /FILE_PATH/,
    );
  } finally {
    host.stop();
    await rm(root, { recursive: true, force: true });
  }
});
test("desktop watchdog executes once and cancellation invalidates pending approval", async () => {
  const root = await mkdtemp(join(tmpdir(), "runoza-exec-"));
  let approve: (v: boolean) => void = () => {};
  const host = createHost({
    approve: () => new Promise((r) => (approve = r)),
    pty: {},
  });
  try {
    const pending = host.action(
      root,
      "execute",
      { command: "touch should-not-exist" },
      "pending",
    );
    await new Promise((r) => setTimeout(r, 20));
    host.stop();
    approve(true);
    await assert.rejects(pending, /EXECUTION_CANCELLED/);
    const normal = createHost({ approve: async () => true, pty: {} });
    const r = await normal.action(
      root,
      "execute",
      { command: "printf runoza-local" },
      "once",
    );
    assert.equal(r.output, "runoza-local");
    assert.equal(r.exitCode, 0);
    assert.ok(Number.isSafeInteger(r.durationMs) && r.durationMs >= 0);
    await assert.rejects(
      normal.action(
        root,
        "execute",
        { command: "yes output | head -c 300000" },
        "large",
      ),
      /EXECUTION_OUTPUT_LIMIT/,
    );
    if (process.platform !== "win32") {
      const invalid = await normal.action(
        root,
        "execute",
        {
          command:
            "touch unexpected\n</parameter>\n<parameter=timeout>\n120000",
        },
        "parse",
      );
      assert.equal(invalid.exitCode, 2);
      assert.match(invalid.output, /SHELL_SYNTAX/);
      await assert.rejects(readFile(join(root, "unexpected")), {
        code: "ENOENT",
      });
      await assert.rejects(
        normal.action(
          root,
          "execute",
          { command: "sleep 5", timeoutMs: 100 },
          "short",
        ),
        /EXECUTION_TIMEOUT/,
      );
      await assert.rejects(
        normal.action(
          root,
          "execute",
          { command: "echo no", timeoutMs: -1 },
          "bad",
        ),
        /INVALID_COMMAND_TIMEOUT/,
      );
    }
    normal.stop();
  } finally {
    host.stop();
    await rm(root, { recursive: true, force: true });
  }
});
test("egress proxy rejects private, metadata and mixed DNS answers", async () => {
  const { publicIPv4, destination } = await import(proxyPath);
  for (const address of [
    "127.0.0.1",
    "10.1.1.1",
    "169.254.169.254",
    "172.16.0.1",
    "192.168.1.1",
    "::1",
    "100.64.0.1",
  ])
    assert.equal(publicIPv4(address), false, address);
  assert.equal(publicIPv4("1.1.1.1"), true);
  await assert.rejects(
    destination("example.test", 443, async () => [
      { address: "1.1.1.1" },
      { address: "127.0.0.1" },
    ]),
    /DENIED/,
  );
  await assert.rejects(
    destination("example.test", 22, async () => [{ address: "1.1.1.1" }]),
    /DENIED/,
  );
  assert.equal(
    await destination("example.test", 443, async () => [
      { address: "1.1.1.1" },
    ]),
    "1.1.1.1",
  );
});

test("folder trust: once per folder, persistent grants and invalidation", async () => {
  const {
    createFolderTrust,
  } = require("../../apps/desktop/src/folder-trust.cjs");
  let state = { identity: "server-device", folders: [] as string[] },
    prompts = 0;
  const store = {
    read: () => state,
    remember: async (root: string) => {
      state.folders.push(root);
    },
    confirm: async () => {
      prompts++;
      return true;
    },
  };
  const trust = createFolderTrust(store);
  assert.equal(await trust.approve("/test/a", true), false);
  assert.equal(prompts, 0);
  assert.deepEqual(
    await Promise.all([trust.approve("/test/a"), trust.approve("/test/a")]),
    [true, true],
  );
  assert.equal(prompts, 1);
  assert.equal(await createFolderTrust(store).approve("/test/a"), true);
  assert.equal(prompts, 1);
  await trust.approve("/test/b");
  assert.equal(prompts, 2);
  let resolve: (value: boolean) => void = () => {};
  const waiting = createFolderTrust({
    ...store,
    confirm: () =>
      new Promise<boolean>((r) => {
        resolve = r;
      }),
  });
  const decision = waiting.approve("/test/c");
  assert.equal(await waiting.approve("/test/a", true), true);
  assert.equal(await waiting.approve("/test/c", true), false);
  await new Promise((r) => setImmediate(r));
  waiting.invalidate();
  resolve(true);
  assert.equal(await decision, false);
  assert.ok(!state.folders.includes("/test/c"));
  state = { identity: "", folders: [] };
  assert.equal(await trust.approve("/test/a"), false);
});

test("egress failover keeps one validated DNS answer and rejects mixed private addresses", async () => {
  const proxyPath = new URL(
    "../../deploy/compose/egress-proxy.mjs",
    import.meta.url,
  ).href;
  const { connectionOptions } = await import(proxyPath);
  let lookups = 0;
  const options = await connectionOptions("example.test", 443, async () => {
    lookups++;
    return lookups === 1
      ? [{ address: "1.1.1.1" }, { address: "8.8.8.8" }]
      : [{ address: "127.0.0.1" }];
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    const addresses = await new Promise((resolve, reject) =>
      options.lookup(
        "example.test",
        { all: true },
        (error: Error | null, value: unknown) =>
          error ? reject(error) : resolve(value),
      ),
    );
    assert.deepEqual(addresses, [
      { address: "1.1.1.1", family: 4 },
      { address: "8.8.8.8", family: 4 },
    ]);
  }
  assert.equal(lookups, 1);
  await assert.rejects(
    connectionOptions("example.test", 443, async () => [
      { address: "1.1.1.1" },
      { address: "10.0.0.1" },
    ]),
  );
});

test("workspace review on desktop handles new files without following links", async () => {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "runoza-membership-")),
  );
  const host = createHost({ approve: async () => true, pty: {} });
  try {
    await symlink(tmpdir(), join(root, "link"));
    const paths = [
      root,
      root + "/",
      root + "/new",
      root + "-other",
      root + "/../other",
      root + "/link",
      root + "/link/new",
      "relative",
    ];
    assert.deepEqual(
      await host.action(root, "workspace.contains", { paths }, "id"),
      [true, true, true, false, false, false, false, false],
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("desktop grants only the configured main frame audio capture and rechecks navigation after the OS prompt", async () => {
  const {
    configureClipboard,
  } = require("../../apps/desktop/src/clipboard-permission.cjs");
  const url = "https://app.example";
  const contents = { mainFrame: { url }, isDestroyed: () => false };
  let check: Function, request: Function;
  let prompts = 0;
  configureClipboard(
    {
      setPermissionCheckHandler: (fn: Function) => (check = fn),
      setPermissionRequestHandler: (fn: Function) => (request = fn),
    },
    contents,
    () => url,
    async () => {
      prompts++;
      return true;
    },
  );
  const details = {
    isMainFrame: true,
    requestingUrl: url + "/chat",
    mediaType: "audio",
  };
  assert.equal(check!(contents, "media", url, details), true);
  assert.equal(
    check!(contents, "media", url, { ...details, mediaType: "video" }),
    false,
  );
  const ask = (mediaTypes: string[], extra = {}) =>
    new Promise((resolve) =>
      request(contents, "media", resolve, { ...details, mediaTypes, ...extra }),
    );
  assert.equal(await ask(["audio", "video"]), false);
  assert.equal(await ask(["audio"], { isMainFrame: false }), false);
  assert.equal(
    await ask(["audio"], { requestingUrl: "https://other.invalid" }),
    false,
  );
  assert.equal(prompts, 0);
  assert.equal(await ask(["audio"]), true);
  const pending = ask(["audio"]);
  contents.mainFrame.url = "https://other.invalid";
  assert.equal(await pending, false);
});
