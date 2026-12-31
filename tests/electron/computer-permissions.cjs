const { computerPermissions: ruFixture } = require("./ru-locales.cjs");
// Exercise a real isolated Electron panel without altering macOS privacy grants.
const assert = require("node:assert/strict");
const {
  app,
  BrowserWindow,
  screen,
  ipcMain,
  powerMonitor,
} = require("electron");
const { resolve } = require("node:path");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const {
  createComputerPermissions,
} = require("../../apps/desktop/src/computer-permissions.cjs");
const profile = mkdtempSync(resolve(tmpdir(), "runoza-panel-"));
app.setPath("userData", profile);
app.on("quit", () => rmSync(profile, { recursive: true, force: true }));
app.enableSandbox();
app
  .whenReady()
  .then(async () => {
    const win = new BrowserWindow({ show: false });
    const urls = [];
    let granted = false;
    const settings = createComputerPermissions(win, {
      app: {
        isPackaged: true,
        getPath: () => process.execPath,
        getFileIcon: (...args) => app.getFileIcon(...args),
      },
      BrowserWindow,
      ipcMain,
      powerMonitor,
      screen,
      systemPreferences: {
        isTrustedAccessibilityClient: () => granted,
        getMediaAccessStatus: () => "denied",
      },
      shell: { openExternal: async (url) => urls.push(url) },
    });
    const current = () => BrowserWindow.getAllWindows().find((w) => w !== win);
    try {
      await assert.rejects(
        settings.open("__proto__", "en"),
        /INVALID_PERMISSION/,
      );
      assert.equal(urls.length, 0);
      for (const [kind, locale, name] of [
        ["screen", "en", "Screen Recording"],
        ["accessibility", "ru", ruFixture.accessibility],
      ]) {
        await settings.open(kind, locale);
        const panel = current();
        assert.ok(panel?.isVisible());
        assert.ok(panel.isAlwaysOnTop());
        assert.equal(panel.isFocusable(), false);
        const sender = panel.webContents;
        const layout = await sender.executeJavaScript(
          `({title:document.querySelector("strong").textContent,icon:document.querySelector("img").naturalWidth,overflow:document.documentElement.scrollHeight>innerHeight,tile:document.querySelector("#tile").draggable})`,
        );
        assert.equal(layout.title, name);
        assert.ok(layout.icon > 0);
        assert.ok(!layout.overflow && layout.tile, JSON.stringify(layout));
        let dragged;
        sender.startDrag = ({ file }) => {
          dragged = file;
        };
        ipcMain.emit("computer-panel:drag", {
          sender: win.webContents,
          senderFrame: win.webContents.mainFrame,
        });
        assert.equal(dragged, undefined);
        ipcMain.emit(
          "computer-panel:drag",
          { sender, senderFrame: sender.mainFrame },
          "/tmp/other.app",
        );
        assert.equal(dragged, resolve(process.execPath, "../../.."));
        if (kind === "screen")
          await sender.executeJavaScript(
            "document.querySelector('button').click()",
          );
        else granted = true;
        for (let i = 0; i < 30 && current(); i++)
          await new Promise((r) => setTimeout(r, 100));
        assert.equal(current(), undefined);
      }
      assert.match(urls[0], /Privacy_ScreenCapture$/);
      assert.match(urls[1], /Privacy_Accessibility$/);
      assert.equal(settings.status().accessibility, true);
      await settings.open("screen", "ru");
      assert.ok(current());
      powerMonitor.emit("lock-screen");
      assert.equal(current(), undefined);
      console.log(
        "Permission panels, links, app identity, drag sender, dismissal and refresh OK",
      );
    } finally {
      settings.close();
      win.destroy();
    }
    app.quit();
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
