const { desktopLanguage, nativeText } = require("./language.cjs");
const fs = require("node:fs");
const path = require("node:path");
const sections = { accessibility: "Accessibility", screen: "ScreenCapture" };
// Bind dragging to the bundle that started this process. Never accept a file
// name from either renderer, including after an in-place app replacement.
function identity(exe) {
  const bundle = path.resolve(exe, "../../..");
  if (
    !bundle.endsWith(".app") ||
    path.dirname(exe) !== path.join(bundle, "Contents/MacOS")
  )
    throw Error("INVALID_APP");
  const stamp = [bundle, exe, path.join(bundle, "Contents/Info.plist")].map(
    (file) => {
      if (fs.realpathSync.native(file).normalize() !== file.normalize())
        throw Error("INVALID_APP");
      const stat = fs.lstatSync(file);
      return [stat.dev, stat.ino, stat.size, stat.mtimeMs];
    },
  );
  return { bundle, stamp: JSON.stringify(stamp) };
}
function createComputerPermissions(
  win,
  {
    app,
    BrowserWindow,
    screen,
    shell,
    systemPreferences,
    ipcMain,
    powerMonitor,
  },
) {
  let panel,
    icon,
    sequence = 0,
    original;
  const exe = app.getPath("exe");
  if (app.isPackaged) {
    try {
      original = identity(exe);
    } catch {
      /* Settings remain available without dragging. */
    }
  }
  function status() {
    return {
      accessibility: systemPreferences.isTrustedAccessibilityClient(false),
      screen: systemPreferences.getMediaAccessStatus("screen") === "granted",
    };
  }
  function close() {
    sequence++;
    panel?.destroy();
    panel = icon = undefined;
  }
  function owns(e) {
    return (
      panel &&
      !panel.isDestroyed() &&
      e.sender === panel.webContents &&
      e.senderFrame === panel.webContents.mainFrame
    );
  }
  function drag(e) {
    if (!owns(e) || !original || !icon) return;
    try {
      if (identity(exe).stamp !== original.stamp) return close();
      e.sender.startDrag({ file: original.bundle, icon });
    } catch {
      close();
    }
  }
  function dismiss(e) {
    if (owns(e)) close();
  }
  ipcMain.on("computer-panel:drag", drag);
  ipcMain.on("computer-panel:close", dismiss);
  powerMonitor.on("lock-screen", close);
  win.webContents.on("render-process-gone", close);
  win.once("closed", () => {
    close();
    powerMonitor.off("lock-screen", close);
    ipcMain.off("computer-panel:drag", drag);
    ipcMain.off("computer-panel:close", dismiss);
  });
  async function open(kind, locale) {
    if (typeof kind !== "string" || !Object.hasOwn(sections, kind))
      throw Error("INVALID_PERMISSION");
    close();
    const id = sequence,
      granted = status()[kind];
    await shell.openExternal(
      "x-apple.systempreferences:com.apple.preference.security?Privacy_" +
        sections[kind],
    );
    if (!original || id !== sequence) return;
    const image = await app.getFileIcon(original.bundle, { size: "normal" });
    if (id !== sequence || image.isEmpty()) return;
    icon = image;
    const area = screen.getDisplayMatching(win.getBounds()).workArea;
    const width = 326,
      height = 212;
    const current = new BrowserWindow({
      width,
      height,
      x: area.x + area.width - width - 20,
      y: area.y + Math.round((area.height - height) / 2),
      show: false,
      type: "panel",
      frame: false,
      focusable: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        preload: path.join(__dirname, "permission-preload.cjs"),
      },
    });
    panel = current;
    current.setAlwaysOnTop(true, "screen-saver");
    current.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
      skipTransformProcessType: true,
    });
    current.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    current.webContents.on("will-navigate", (e) => e.preventDefault());
    const expiry = setTimeout(close, 180000);
    const refresh = setInterval(() => {
      if (!granted && status()[kind]) close();
    }, 1500);
    current.once("closed", () => {
      clearTimeout(expiry);
      clearInterval(refresh);
      if (panel === current) panel = icon = undefined;
    });
    try {
      await current.loadFile(path.join(__dirname, "permission-panel.html"), {
        query: {
          kind,
          locale: desktopLanguage(locale),
          screen: nativeText(locale, "Screen Recording"),
          access: nativeText(locale, "Accessibility"),
          help: nativeText(
            locale,
            "Drag Run\u00f3za into the list in System Settings and turn it on. If already listed, just turn it on.",
          ),
          close: nativeText(locale, "Close"),
        },
      });
      if (panel === current) current.showInactive();
    } catch (err) {
      if (panel === current) {
        close();
        throw err;
      }
    }
  }
  return { status, open, close };
}
module.exports = { createComputerPermissions };
