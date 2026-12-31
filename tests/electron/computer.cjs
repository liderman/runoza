const { computer: ruFixture } = require("./ru-locales.cjs");
// Run node scripts/build-computer.mjs --test first. Only the fixture's own window is controlled.
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { resolve, join } = require("node:path");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const electron = require("electron");
const { app, BrowserWindow, ipcMain, globalShortcut, powerMonitor } = electron;
const {
  createComputer,
  nativeDriver,
} = require("../../apps/desktop/src/computer.cjs");
const profile = mkdtempSync(join(tmpdir(), "runoza-computer-"));
app.setPath("userData", profile);
app.on("quit", () => rmSync(profile, { recursive: true, force: true }));
app.enableSandbox();
app
  .whenReady()
  .then(async () => {
    const win = new BrowserWindow({
      show: false,
      width: 760,
      height: 600,
      webPreferences: {
        preload: resolve("apps/desktop/src/preload.cjs"),
        additionalArguments: ["--runoza-computer"],
        sandbox: true,
        contextIsolation: true,
      },
    });
    // The fixture only acknowledges sharing once the picker is gone and
    // AppKit runs a delayed callback while no commands are being sent.
    const watchdog = setTimeout(() => {
      console.error("Picker did not close or AppKit stopped responding");
      broker.close();
      app.exit(1);
    }, 15000);
    const broker = createComputer(
      win,
      {
        powerMonitor,
        globalShortcut,
        systemPreferences: { isTrustedAccessibilityClient: () => true },
      },
      (_, onExit) =>
        nativeDriver("picker", onExit, resolve("work/computer/fixture")),
    );
    try {
      const id = randomUUID(),
        run = randomUUID();
      await win.loadURL("data:text/html,<title>Fixture</title>#/chats/" + id);
      ipcMain.handle("desktop:computer:start", (_, id) =>
        broker.start(id, "en"),
      );
      const state = await win.webContents.executeJavaScript(
        'window.runozaDesktop.computer.start("' + id + '","en")',
      );
      clearTimeout(watchdog);
      assert.match(state.label, /AX fixture/);
      const call = (tool, args = {}) =>
        broker.action({
          id: randomUUID(),
          browser_run_id: run,
          conversation_id: id,
          payload: { tool, args, computerGrant: state.grant, lease: run },
        });
      const raised = await call("computer_focus");
      assert.equal(raised.effect, "focused");
      assert.ok(raised.elements.some((r) => r.fill && r.value === "Before"));
      assert.ok(raised.elements.some((r) => r.click));
      const found = await call("computer_find", { text: "beFOre" });
      assert.equal(found.elements.length, 1);
      const target = { snapshot: found.snapshot, ref: found.elements[0].ref };
      assert.equal(found.elements[0].focusable, true);
      await call("computer_focus_element", target);
      const a = await call("computer_snapshot");
      const field = a.elements.find((r) => r.fill);
      assert.equal(field.value, "Before");
      assert.doesNotMatch(JSON.stringify(a), /never-share-this/);
      const edit = {
        snapshot: a.snapshot,
        ref: field.ref,
        text: ruFixture.greeting,
      };
      await call("computer_fill", edit);
      await assert.rejects(call("computer_fill", edit), /STALE/);
      const b = await call("computer_snapshot");
      assert.equal(b.elements.find((r) => r.fill).value, edit.text);
      const button = b.elements.find((r) => r.title === "Example");
      await call("computer_click", { snapshot: b.snapshot, ref: button.ref });
      const c = await call("computer_snapshot");
      assert.notEqual(
        c.elements.find((r) => r.title === "Example").value,
        button.value,
      );
      await win.loadURL(
        "data:text/html,<title>Other</title>#/chats/" + randomUUID(),
      );
      assert.equal(broker.state(id), null);
      await assert.rejects(call("computer_snapshot"), /DENIED/);
      console.log(
        "Electron → Swift → test window: snapshot, Unicode edit, click, re-observe and navigation revocation OK",
      );
    } finally {
      clearTimeout(watchdog);
      broker.close();
      win.destroy();
    }
  })
  .then(() => app.quit())
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
