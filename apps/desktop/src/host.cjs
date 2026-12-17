const fs = require("node:fs/promises"),
  path = require("node:path"),
  crypto = require("node:crypto"),
  { fork } = require("node:child_process");
const {
  atomicFile,
  readWorkspace,
  withFileLock,
} = require("./atomic-file.cjs");
function environment() {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([k]) =>
        !/TOKEN|SECRET|PASSWORD|API_KEY|CREDENTIAL|ELECTRON_RUN_AS_NODE/i.test(
          k,
        ),
    ),
  );
  // Finder-launched apps omit Homebrew, often leaving only Xcode tool shims.
  if (process.platform === "darwin") {
    const bins =
      process.arch === "arm64"
        ? ["/opt/homebrew/bin", "/usr/local/bin"]
        : ["/usr/local/bin", "/opt/homebrew/bin"];
    env.PATH = [
      ...new Set([
        ...bins,
        ...(env.PATH || "/usr/bin:/bin:/usr/sbin:/sbin").split(":"),
      ]),
    ].join(":");
  }
  return env;
}
async function safePath(root, relative, create = false) {
  if (
    typeof relative !== "string" ||
    relative.length > 512 ||
    relative.includes("\0") ||
    path.isAbsolute(relative) ||
    relative
      .split(/[\\/]/)
      .some((p) => p === ".." || p === "." || (!p && relative))
  )
    throw Error("FILE_PATH");
  const parts = relative ? relative.split(/[\\/]/) : [];
  let current = root;
  for (let i = 0; i < parts.length; i++) {
    current = path.join(current, parts[i]);
    try {
      const stat = await fs.lstat(current);
      if (stat.isSymbolicLink()) throw Error("FILE_PATH");
    } catch (e) {
      if (!(create && i === parts.length - 1 && e.code === "ENOENT")) throw e;
    }
  }
  return current;
}
async function temporaryDirectory(conversation) {
  if (typeof conversation !== "string" || !/^[a-f0-9-]{36}$/.test(conversation))
    throw Error("FILE_PATH");
  const base = await fs.realpath(require("node:os").tmpdir());
  const directory = path.join(base, "runoza-" + conversation);
  try {
    await fs.mkdir(directory, { mode: 0o700 });
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
  }
  const st = await fs.lstat(directory);
  if (
    !st.isDirectory() ||
    st.isSymbolicLink() ||
    (process.getuid && (st.uid !== process.getuid() || st.mode & 0o077))
  )
    throw Error("FILE_PATH");
  return directory;
}
function createHost({ approve, pty, sources }) {
  const broker = require("./mcp-broker.cjs").createMcpBroker({
    approve,
    environment,
    resolveEnvironment: sources?.resolveEnvironment,
  });
  const probes = new Map();
  const terminals = new Map(),
    running = new Map(),
    cancelled = new Set();
  let epoch = 0;
  async function execute(root, command, id, conversation) {
    const generation = epoch;
    if (typeof command !== "string" || command.length > 65536)
      throw Error("COMMAND_SIZE");
    if (!(await approve(root, command))) throw Error("LOCAL_ACTION_DENIED");
    const dir = conversation
      ? await temporaryDirectory(conversation)
      : undefined;
    const temp = dir
      ? { RUNOZA_TMPDIR: dir, TMPDIR: dir, TEMP: dir, TMP: dir }
      : {};
    if (generation !== epoch || cancelled.has(id))
      throw Error("EXECUTION_CANCELLED");
    return new Promise((resolve, reject) => {
      const runner = fork(path.join(__dirname, "command.cjs"), [], {
        execPath: process.execPath,
        env: { ...environment(), ...temp, ELECTRON_RUN_AS_NODE: "1" },
        stdio: ["ignore", "ignore", "ignore", "ipc"],
      });
      let settled = false;
      running.set(id, () => {
        if (runner.connected) runner.send({ cancel: true });
      });
      runner.on("message", (r) => {
        if (settled) return;
        settled = true;
        running.delete(id);
        r.error
          ? reject(Error(r.error))
          : resolve({
              output: r.output,
              exitCode: r.exitCode,
              durationMs: r.durationMs,
              environment: `Local host: ${process.platform} ${process.arch}; shell: ${process.platform === "win32" ? "PowerShell" : "/bin/sh"}. Do not assume Linux packages or Python dependencies are installed.`,
            });
      });
      runner.on("error", () => {
        if (!settled) {
          settled = true;
          running.delete(id);
          reject(Error("EXECUTION_UNKNOWN"));
        }
      });
      runner.on("exit", () => {
        if (!settled) {
          settled = true;
          running.delete(id);
          reject(Error("EXECUTION_UNKNOWN"));
        }
      });
      runner.send({ root, command });
    });
  }
  async function action(root, operation, p, id) {
    const generation = epoch;
    const checkActive = () => {
      if (generation !== epoch || cancelled.has(id))
        throw Error("EXECUTION_CANCELLED");
    };
    root = await fs.realpath(root);
    if (operation === "mcp.request") {
      const controller = new AbortController();
      if (cancelled.has(id)) controller.abort();
      running.set(id, () => controller.abort());
      try {
        return await broker.action(root, p, controller.signal);
      } finally {
        running.delete(id);
      }
    }
    if (operation === "execute")
      return execute(root, p.command, id, p.conversation);
    if (operation === "temp.files") {
      const directory = await temporaryDirectory(p.conversation);
      if (p.action === "path") return { directory };
      if (
        !["read", "write", "list", "mkdir", "delete"].includes(p.action) ||
        typeof p.path !== "string" ||
        (!p.path && p.action !== "list") ||
        /[\\:\x00-\x1f]/.test(p.path) ||
        (process.platform === "win32" &&
          p.path
            .split("/")
            .some(
              (part) =>
                /[ .]$/.test(part) ||
                /^(con|nul|prn|aux|com\d|lpt\d)(\.|$)/i.test(part),
            ))
      )
        throw Error("FILE_PATH");
      if (
        p.action === "mkdir" ||
        (p.action === "write" && p.expectedHash == null)
      ) {
        const parts = p.path.split("/");
        // Validate the entire path before creating a single directory.
        if (
          p.path.length > 512 ||
          parts.some((s) => !s || s === "." || s === "..")
        )
          throw Error("FILE_PATH");
        if (p.action === "write") parts.pop();
        let parent = directory;
        for (const part of parts) {
          checkActive();
          const target = await safePath(parent, part, true);
          try {
            await fs.mkdir(target, { mode: 0o700 });
          } catch (e) {
            if (e.code !== "EEXIST") throw e;
          }
          const info = await fs.lstat(target);
          if (!info.isDirectory() || info.isSymbolicLink())
            throw Error("FILE_PATH");
          parent = target;
        }
        if (p.action === "mkdir") return { directory, result: {} };
      }
      const target = await safePath(
        directory,
        p.path,
        ["write", "mkdir"].includes(p.action),
      );
      checkActive();
      if (p.action === "read" && (await fs.lstat(target)).nlink !== 1)
        throw Error("FILE_PATH");
      if (p.action === "delete") {
        const st = await fs.lstat(target);
        checkActive();
        if (st.isDirectory()) await fs.rmdir(target);
        else if (st.isFile()) await fs.unlink(target);
        else throw Error("FILE_PATH");
        return { directory };
      }
      return {
        directory,
        result: await action(
          directory,
          p.action === "write" && p.splice
            ? "files.splice"
            : "files." + p.action,
          p,
          id,
        ),
      };
    }
    if (operation === "files.search") {
      return require("./workspace-search.cjs").search(
        p,
        checkActive,
        (relative) => safePath(root, relative),
      );
    }
    if (operation === "files.searchBatch") {
      if (!Array.isArray(p.paths) || p.paths.length > 20)
        throw Error("FILE_LIST_LIMIT");
      let remaining = 1048576;
      const result = [];
      for (const [index, relative] of p.paths.entries()) {
        checkActive();
        try {
          const target = await safePath(root, relative);
          const stat = await fs.lstat(target);
          if (!stat.isFile() || stat.size > remaining) continue;
          const file = await readWorkspace(target, undefined, checkActive);
          const size = Buffer.byteLength(file.base64, "base64");
          if (size > remaining) continue;
          remaining -= size;
          result.push([index, file.base64, file.sha256]);
        } catch {
          checkActive();
        } // The caller retries omitted paths individually.
      }
      return result;
    }
    if (operation === "files.observe") {
      // Mirror the bounded breadth-first journal walk on the client. Never
      // return contents, directory listings or hashes of private paths.
      const dirs = [""],
        paths = [];
      let remaining = 262144;
      for (
        let visited = 0;
        dirs.length && visited < 10 && paths.length < 20;
        visited++
      ) {
        checkActive();
        const dir = dirs.shift();
        let entries;
        try {
          entries = await action(root, "files.list", { path: dir }, id);
        } catch {
          checkActive();
          continue;
        }
        for (const entry of entries.sort((a, b) =>
          a.name.localeCompare(b.name),
        )) {
          const { name, kind, size } = entry;
          if (
            /[\\:\x00-\x1f\x7f]/.test(name) ||
            /^(?:\.env(?:\..*)?|\.ssh|\.aws|\.git|\.agents|\.codex|\.claude|\.runoza|secrets?|credentials?)$/i.test(
              name,
            ) ||
            ["node_modules", "dist", "build"].includes(name) ||
            name.startsWith(".runoza-")
          )
            continue;
          const relative = dir ? dir + "/" + name : name;
          if (
            kind === "directory" &&
            relative.split("/").length < 3 &&
            dirs.length < 10
          )
            dirs.push(relative);
          if (kind !== "file" || size > remaining) continue;
          paths.push(relative);
          remaining -= size;
          if (paths.length === 20) break;
        }
      }
      checkActive();
      return action(root, "files.hashes", { paths }, id);
    }
    if (operation === "files.hashes") {
      if (!Array.isArray(p.paths) || p.paths.length > 20)
        throw Error("FILE_LIST_LIMIT");
      const hashes = [];
      let remaining = 262144;
      for (const relative of p.paths) {
        checkActive();
        let file;
        try {
          const target = await safePath(root, relative);
          const stat = await fs.lstat(target);
          if (!stat.isFile() || stat.size > remaining) continue;
          file = await fs.open(
            target,
            fs.constants.O_RDONLY |
              (fs.constants.O_NOFOLLOW || 0) |
              (fs.constants.O_NONBLOCK || 0),
          );
          const opened = await file.stat();
          if (
            !opened.isFile() ||
            stat.ino !== opened.ino ||
            stat.dev !== opened.dev ||
            stat.size !== opened.size
          )
            continue;
          const bytes = Buffer.alloc(stat.size);
          remaining -= bytes.length;
          const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
          if (
            bytesRead === bytes.length &&
            (await file.stat()).size === bytes.length
          )
            hashes.push([
              relative,
              crypto.createHash("sha256").update(bytes).digest("hex"),
            ]);
        } catch {
          // A disappearing or inaccessible file is not evidence of deletion.
        } finally {
          await file?.close();
        }
      }
      checkActive();
      return hashes;
    }
    if (operation.startsWith("files.")) {
      const target = await safePath(
        root,
        p.path,
        operation === "files.write" ||
          operation === "files.mkdir" ||
          operation === "files.install",
      );
      if (operation === "files.list") {
        const entries = await fs.readdir(target, { withFileTypes: true });
        let page = entries;
        if (Number.isSafeInteger(p.offset) && p.offset >= 0)
          page = entries
            .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
            .slice(p.offset, p.offset + 500);
        else if (entries.length > 500) throw Error("FILE_LIST_LIMIT");
        const rows = await Promise.all(
          page.map(async (e) => ({
            name: e.name,
            kind: e.isSymbolicLink()
              ? "link"
              : e.isDirectory()
                ? "directory"
                : e.isFile()
                  ? "file"
                  : "other",
            size: (await fs.lstat(path.join(target, e.name))).size,
          })),
        );
        return p.paged ? { entries: rows } : rows;
      }
      if (operation === "files.mkdir") {
        await fs.mkdir(target, { mode: 0o700 });
        return {};
      }
      if (operation === "files.install") {
        if (
          typeof p.base64 !== "string" ||
          p.base64.length > 13981016 ||
          p.base64.length % 4 !== 0 ||
          /[^A-Za-z0-9+/=]/.test(p.base64)
        )
          throw Error("FILE_SIZE");
        const bytes = Buffer.from(p.base64, "base64");
        if (bytes.length > 10485760 || bytes.toString("base64") !== p.base64)
          throw Error("FILE_SIZE");
        await atomicFile(
          root,
          target,
          bytes,
          p.expectedHash,
          () => safePath(root, p.path, true),
          checkActive,
        );
        return {};
      }
      const probeKey = JSON.stringify([root, p.conversation, p.path]);
      if (operation === "files.cleanup") {
        const created = probes.get(probeKey);
        if (!created || created.hash !== p.expectedHash)
          throw Error("FILE_CONFLICT");
        probes.delete(probeKey);
        return withFileLock(root, async () => {
          const st = await fs.lstat(target);
          if (
            !st.isFile() ||
            st.nlink !== 1 ||
            st.ino !== created.ino ||
            st.dev !== created.dev ||
            st.size > 60000
          )
            throw Error("FILE_CONFLICT");
          const file = await readWorkspace(target, undefined, checkActive);
          const live = await fs.lstat(await safePath(root, p.path, false));
          if (
            file.sha256 !== created.hash ||
            live.dev !== st.dev ||
            live.ino !== st.ino ||
            live.mtimeMs !== st.mtimeMs ||
            live.size !== st.size
          )
            throw Error("FILE_CONFLICT");
          checkActive();
          await fs.unlink(target);
          return {};
        });
      }
      if (operation === "files.read")
        return readWorkspace(target, p.window, checkActive);
      if (operation === "files.write" || operation === "files.splice") {
        if (operation === "files.splice" && !p.splice)
          throw Error("FILE_RANGE");
        const bytes = Buffer.from(p.content);
        if (bytes.length > 60000) throw Error("FILE_SIZE");
        const sha256 = await atomicFile(
          root,
          target,
          bytes,
          p.expectedHash,
          () => safePath(root, p.path, true),
          checkActive,
          {
            append: p.append,
            maxSize: Infinity,
            splice: operation === "files.splice" ? p.splice : undefined,
          },
        );
        if (
          p.disposable &&
          p.expectedHash === null &&
          typeof p.conversation === "string"
        ) {
          const st = await fs.lstat(target);
          checkActive();
          probes.set(probeKey, { hash: sha256, ino: st.ino, dev: st.dev });
        }
        return { sha256 };
      }
    }
    if (operation === "terminal.open") {
      const generation = epoch;
      if (
        [...terminals.values()].filter((t) => t.root === root && !t.closed)
          .length >= 2
      )
        throw Error("TERMINAL_LIMIT");
      if (
        !(await approve(
          root,
          "Interactive terminal: typed commands run without individual confirmation.",
        ))
      )
        throw Error("LOCAL_ACTION_DENIED");
      if (generation !== epoch || cancelled.has(id))
        throw Error("EXECUTION_CANCELLED");
      const terminalId = crypto.randomUUID(),
        proc = pty.spawn(
          process.platform === "win32"
            ? "powershell.exe"
            : process.env.SHELL || "/bin/zsh",
          [],
          {
            name: "xterm-256color",
            cwd: root,
            env: environment(),
            cols: 80,
            rows: 24,
          },
        );
      const t = { root, proc, output: "", seq: 0, total: 0, closed: false };
      terminals.set(terminalId, t);
      proc.onData((s) => {
        t.total += s.length;
        t.output = (t.output + s).slice(-131072);
        t.seq++;
      });
      proc.onExit(() => (t.closed = true));
      return { id: terminalId };
    }
    const t = terminals.get(p.id);
    if (!t || t.root !== root) throw Error("TERMINAL_CLOSED");
    if (operation === "terminal.read")
      return {
        output: t.output.slice(
          Math.max(0, (p.offset ?? 0) - (t.total - t.output.length)),
        ),
        offset: t.total,
        closed: t.closed,
      };
    if (operation === "terminal.input") {
      if (typeof p.text !== "string" || Buffer.byteLength(p.text) > 4096)
        throw Error("INPUT_LIMIT");
      t.proc.write(p.text);
      return {};
    }
    if (operation === "terminal.resize") {
      if (
        !Number.isInteger(p.cols) ||
        !Number.isInteger(p.rows) ||
        p.cols < 20 ||
        p.cols > 240 ||
        p.rows < 5 ||
        p.rows > 100
      )
        throw Error("TERMINAL_SIZE");
      t.proc.resize(p.cols, p.rows);
      return {};
    }
    if (operation === "terminal.close") {
      t.proc.kill();
      t.closed = true;
      return {};
    }
    throw Error("UNKNOWN_OPERATION");
  }
  return {
    action,
    cancel(id) {
      cancelled.add(id);
      running.get(id)?.();
    },
    stop() {
      epoch++;
      probes.clear();
      broker.stop();
      for (const stop of running.values()) stop();
      for (const t of terminals.values()) if (!t.closed) t.proc.kill();
    },
  };
}
module.exports = { createHost, safePath, environment };
