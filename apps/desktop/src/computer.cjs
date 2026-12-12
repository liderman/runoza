const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const { randomUUID } = require("node:crypto");
const { join } = require("node:path");
const shortcut = "Command+Shift+.";
const uuid = /^[0-9a-f-]{36}$/;

function nativeDriver(
  language,
  onExit,
  executable = join(__dirname, "../dist/runoza-computer"),
) {
  const child = spawn(executable, [language], {
    stdio: ["pipe", "pipe", "ignore"],
  });
  const lines = createInterface({ input: child.stdout });
  let pending;
  function finish(value, error) {
    const request = pending;
    if (!request) return;
    pending = undefined;
    clearTimeout(request.timer);
    if (error) request.reject(Error(error));
    else request.resolve(value);
  }
  lines.on("line", (line) => {
    try {
      const result = JSON.parse(line);
      finish(result, result.error);
    } catch {
      finish(null, "COMPUTER_ACTION_UNKNOWN");
    }
  });
  const exit = () => {
    finish(null, "COMPUTER_ACTION_UNKNOWN");
    onExit();
  };
  child.once("error", exit);
  child.stdin.on("error", exit);
  child.once("exit", exit);
  return {
    request(payload) {
      return new Promise((resolve, reject) => {
        pending = {
          resolve,
          reject,
          timer: setTimeout(
            () => {
              finish(null, "COMPUTER_ACTION_UNKNOWN");
              child.kill();
            },
            !payload
              ? 600000
              : ["computer_view", "computer_screenshot"].includes(payload.tool)
                ? 22000
                : 12000,
          ),
        };
        if (payload) child.stdin.write(JSON.stringify(payload) + "\n");
      });
    },
    stop() {
      finish(null, "COMPUTER_ACTION_UNKNOWN");
      child.kill();
    },
  };
}

function createComputer(
  win,
  { globalShortcut, systemPreferences, dialog, shell, powerMonitor },
  launch = nativeDriver,
  settings,
) {
  let active;
  function close() {
    const session = active;
    if (!session) return;
    active = undefined;
    clearTimeout(session.timer);
    if (session.shortcut) globalShortcut.unregister(shortcut);
    session.driver?.stop();
    if (!win.isDestroyed())
      win.webContents.send("desktop:computer:state", null);
  }
  const current = (id) =>
    new URL(win.webContents.getURL()).hash.split("?")[0] === "#/chats/" + id;
  win.webContents.on("did-start-navigation", (event) => {
    if (
      active &&
      event.isMainFrame &&
      (!event.isSameDocument ||
        new URL(event.url).hash.split("?")[0] !== "#/chats/" + active.id)
    )
      close();
  });
  win.webContents.on("render-process-gone", close);
  win.on("closed", close);
  powerMonitor.on("lock-screen", close);
  powerMonitor.on("suspend", close);
  function state(id) {
    return active?.grant && active.id === id
      ? {
          label: active.label,
          control: active.control,
          visual: active.visual,
          count: active.count,
          grant: active.grant,
          expires: active.expires,
        }
      : null;
  }
  async function start(id, locale) {
    if (!uuid.test(id) || !current(id) || active)
      throw Error("COMPUTER_UNAVAILABLE");
    const ru = locale === "ru";
    if (!systemPreferences.isTrustedAccessibilityClient(false)) {
      const { response } = await dialog.showMessageBox(win, {
        type: "info",
        message: ru
          ? "Разрешите универсальный доступ для Runóza"
          : "Enable Accessibility for Runóza",
        detail: ru
          ? "В настройках macOS разрешите Runóza читать элементы окон. Затем нажмите кнопку компьютера ещё раз."
          : "Allow Runóza to read window controls in macOS settings, then click the computer button again.",
        buttons: ru
          ? ["Открыть настройки", "Отмена"]
          : ["Open Settings", "Cancel"],
        cancelId: 1,
      });
      if (!response) {
        if (settings) await settings.open("accessibility", locale);
        else systemPreferences.isTrustedAccessibilityClient(true);
      }
      return null;
    }
    const session = { id };
    active = session;
    try {
      session.driver = launch(ru ? "ru" : "en", () => {
        if (active === session) close();
      });
      const result = await session.driver.request();
      if (
        active !== session ||
        !current(id) ||
        result.cancelled ||
        !result.label
      )
        return null;
      session.shortcut = globalShortcut.register(shortcut, close);
      if (!session.shortcut) throw Error("COMPUTER_SHORTCUT_UNAVAILABLE");
      session.grant = randomUUID();
      session.ru = ru;
      session.control = result.control === true;
      session.visual = result.visual === true;
      session.count = result.count ?? 1;
      session.label = result.label;
      session.expires = Date.now() + 900000;
      session.timer = setTimeout(close, 900000);
      return state(id);
    } finally {
      if (active === session && !session.grant) close();
    }
  }
  async function action(job) {
    const session = active;
    const { computerGrant, tool, args } = job.payload;
    if (
      !session?.grant ||
      session.grant !== computerGrant ||
      session.id !== job.conversation_id ||
      !current(session.id) ||
      Date.now() >= session.expires ||
      !job.browser_run_id
    )
      throw Error("COMPUTER_ACCESS_DENIED");
    if (session.job) throw Error("COMPUTER_BUSY");
    const visual = ["computer_screenshot", "computer_view"].includes(tool);
    const observe =
      visual ||
      ["computer_snapshot", "computer_find", "computer_wait"].includes(tool);
    const manage = [
      "computer_windows",
      "computer_select",
      "computer_launch",
      "computer_focus",
    ].includes(tool);
    const pointer = [
      "computer_pointer",
      "computer_drag",
      "computer_wheel",
    ].includes(tool);
    const focusInput = ["computer_type", "computer_key"].includes(tool);
    const element = [
      "computer_read",
      "computer_action",
      "computer_focus_element",
      "computer_click",
      "computer_fill",
      "computer_scroll",
      "computer_press",
    ].includes(tool);
    if (tool === "computer_view" && !session.visual)
      throw Error("COMPUTER_ACCESS_DENIED");
    if (
      !observe &&
      !["computer_windows", "computer_select", "computer_read"].includes(
        tool,
      ) &&
      !session.control
    )
      throw Error("COMPUTER_ACCESS_DENIED");
    if (!manage && !observe) {
      if (!pointer && !focusInput && !element)
        throw Error("COMPUTER_ACCESS_DENIED");
      const snap = session.snapshot;
      if (
        !snap ||
        snap.id !== args?.snapshot ||
        snap.run !== job.browser_run_id ||
        snap.lease !== job.payload.lease ||
        (pointer && !snap.visual) ||
        (element && (snap.visual || !Number.isInteger(args?.ref))) ||
        Date.now() - snap.created > 120000
      )
        throw Error("COMPUTER_STALE_SNAPSHOT");
    }
    session.snapshot = null;
    session.job = job.id;
    try {
      if (
        visual &&
        systemPreferences.getMediaAccessStatus("screen") !== "granted"
      ) {
        const { response } = await dialog.showMessageBox(win, {
          message: session.ru
            ? "Для снимка окна разрешите запись экрана в настройках macOS"
            : "Enable Screen Recording in macOS for window screenshots",
          buttons: session.ru
            ? ["Открыть настройки", "Отмена"]
            : ["Open Settings", "Cancel"],
          cancelId: 1,
        });
        if (!response && active === session)
          if (settings) await settings.open("screen", session.ru ? "ru" : "en");
          else
            await shell.openExternal(
              "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture",
            );
        throw Error("COMPUTER_SCREEN_PERMISSION");
      }
      const result = await session.driver.request({ tool, args });
      if (active !== session || !current(session.id))
        throw Error("COMPUTER_ACTION_UNKNOWN");
      if (observe) {
        session.snapshot = {
          id: randomUUID(),
          visual,
          created: Date.now(),
          run: job.browser_run_id,
          lease: job.payload.lease,
        };
        return {
          ...result,
          window: result.window ?? session.label,
          snapshot: session.snapshot.id,
        };
      }
      if (
        ["computer_select", "computer_launch"].includes(tool) &&
        result.label
      ) {
        session.label = result.label;
        win.webContents.send("desktop:computer:window", state(session.id));
      }
      return result;
    } catch (error) {
      if (
        [
          "COMPUTER_ACTION_UNKNOWN",
          ...(session.count === 1 ? ["COMPUTER_WINDOW_UNAVAILABLE"] : []),
          "COMPUTER_ACCESS_DENIED",
        ].includes(error.message) &&
        active === session
      )
        close();
      throw error;
    } finally {
      session.job = null;
    }
  }
  return {
    start,
    state,
    close,
    action,
    cancel(id) {
      if (id && active?.job === id) close();
    },
  };
}
module.exports = { createComputer, nativeDriver };
