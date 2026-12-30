// Run with node on macOS. Independent Electron processes, a disposable
// device and loopback server. Do not touch the user's Keychain or TCC grants.
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { mkdtempSync, readFileSync, writeFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { createServer } = require("node:http");
const { once } = require("node:events");
const { spawn } = require("node:child_process");
const { screenTicket } = require("../../apps/desktop/src/screen-recovery.cjs");
if (!process.versions.electron) {
  const profile = mkdtempSync(join(tmpdir(), "runoza-restart-"));
  const file = join(profile, "device.enc");
  const server = createServer((req, res) => {
    if (req.url === "/api/v1/desktop/session")
      res.end(JSON.stringify({ cookieName: "qa", cookie: "local" }));
    else if (req.url === "/api/v1/desktop/poll")
      res.end(JSON.stringify({ cancelled: [], jobs: [] }));
    else {
      res.setHeader("Content-Type", "text/html");
      res.end("<html><title>QA</title></html>");
    }
  });
  (async () => {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const config = {
      server: "http://127.0.0.1:" + server.address().port,
      deviceId: randomUUID(),
      token: "fixture",
    };
    const id = randomUUID(),
      run = randomUUID();
    config.screenResume = screenTicket(config, { id, run });
    for (const pass of ["empty", "restore", "ordinary"]) {
      if (pass === "restore")
        writeFileSync(file, JSON.stringify(config), { mode: 0o600 });
      const child = spawn(require("electron"), [__filename], {
        env: { ...process.env, RUNOZA_USER_DATA: profile, QA_PASS: pass },
        stdio: "inherit",
        timeout: 25000,
      });
      const [code] = await once(child, "exit");
      assert.equal(code, 0);
      if (pass !== "empty")
        assert.equal(JSON.parse(readFileSync(file)).screenResume.opened, true);
    }
    console.log(
      "Fresh profile skips safeStorage. Restart restores the original chat only once.",
    );
  })().finally(() => {
    server.close();
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  });
} else {
  assert.ok(
    process.env.RUNOZA_USER_DATA?.startsWith(join(tmpdir(), "runoza-restart-")),
  );
  const { app, safeStorage } = require("electron");
  const empty = process.env.QA_PASS === "empty";
  let probes = 0;
  // Identity codec for synthetic data in this process only.
  for (const [key, value] of Object.entries({
    isEncryptionAvailable: () => {
      probes++;
      return true;
    },
    encryptString: (text) => Buffer.from(text),
    decryptString: (data) => data.toString(),
  }))
    Object.defineProperty(safeStorage, key, { value });
  app.on("browser-window-created", (_, win) => {
    win.hide();
    win.webContents.once("did-finish-load", async () => {
      try {
        if (empty) {
          assert.equal(probes, 0);
          assert.equal(new URL(win.webContents.getURL()).protocol, "file:");
          app.exit(0);
          return;
        }
        assert.ok(probes > 0);
        const cfg = JSON.parse(
          readFileSync(join(process.env.RUNOZA_USER_DATA, "device.enc")),
        );
        assert.equal(cfg.token, "fixture");
        const { id, run } = cfg.screenResume;
        const restore = process.env.QA_PASS === "restore";
        assert.equal(
          win.webContents.getURL(),
          cfg.server + "/" + (restore ? "#/chats/" + id : ""),
        );
        const read = (method, chat) =>
          win.webContents.executeJavaScript(
            "window.runozaDesktop.computer." +
              method +
              "(" +
              JSON.stringify(chat) +
              ")",
          );
        const ticket = await read("screenResume", id);
        assert.equal(ticket?.run, restore ? run : undefined);
        assert.equal(await read("screenResume", randomUUID()), null);
        assert.equal(await read("state", id), null);
        app.exit(0);
      } catch (error) {
        console.error(error);
        app.exit(1);
      }
    });
  });
  require("../../apps/desktop/src/main.cjs");
}
