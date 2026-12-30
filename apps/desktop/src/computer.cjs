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
  onDemand = false,
) {
  const child = spawn(
    executable,
    onDemand ? ["--on-demand", language] : [language],
    {
      stdio: ["pipe", "pipe", "ignore"],
    },
  );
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
              : payload.tool === "computer_request_visual"
                ? 140000
                : payload.tool === "computer_request_access"
                  ? 170000
                  : ["computer_view", "computer_screenshot"].includes(
                        payload.tool,
                      )
                    ? // Capture + OCR + AX scan can use 4 + 13 + 6 seconds.
                      30000
                    : // A verified action takes at least two AX samples, each
                      // with a six-second budget. Stay within the device job.
                      24000,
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
  let expiredGrant;
  function startTimer(session) {
    session.expires = Date.now() + 900000;
    session.timer = setTimeout(() => {
      if (session !== active) return;
      expiredGrant = { grant: session.grant, id: session.id };
      close();
    }, 900000);
  }
  // A prepared route can only present a local consent dialog. There is no
  // native session, access to window data or control until the user accepts.
  let prepared;
  function prepare(id, locale) {
    if (!uuid.test(id) || active) return null;
    if (prepared?.id !== id)
      prepared = { id, grant: randomUUID(), ru: locale === "ru" };
    return { grant: prepared.grant, control: false, canRequest: true };
  }
  function close() {
    prepared = undefined;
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
      (active || prepared) &&
      event.isMainFrame &&
      (!event.isSameDocument ||
        new URL(event.url).hash.split("?")[0] !==
          "#/chats/" + (active ?? prepared).id)
    )
      close();
  });
  win.webContents.on("render-process-gone", close);
  win.on("closed", close);
  powerMonitor.on("lock-screen", close);
  powerMonitor.on("suspend", close);
  function state(id) {
    return active?.grant && active.label && active.id === id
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
    // Creating a conversation and navigating to its hash can race the picker.
    for (let n = 0; uuid.test(id) && !current(id) && !active && n < 15; n++)
      await new Promise((resolve) => setTimeout(resolve, 30));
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
    prepared = undefined;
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
      startTimer(session);
      return state(id);
    } finally {
      if (active === session && !session.grant) close();
    }
  }
  async function requestAccess(job, route) {
    const { args } = job.payload;
    if (
      typeof args?.app !== "string" ||
      !args.app.trim() ||
      args.app.length > 80 ||
      typeof args.purpose !== "string" ||
      !args.purpose.trim() ||
      args.purpose.length > 200 ||
      /[\/\\:]/u.test(args.app) ||
      /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(args.app + args.purpose) ||
      (active && !active.control)
    )
      throw Error("COMPUTER_ACCESS_DENIED");
    if (route.declined === job.browser_run_id)
      throw Error("COMPUTER_ACCESS_DECLINED");
    if (!systemPreferences.isTrustedAccessibilityClient(false)) {
      if (settings && route.accessPrompt !== job.browser_run_id) {
        route.accessPrompt = job.browser_run_id;
        route.job = job.id;
        try {
          const { response } = await dialog.showMessageBox(win, {
            message: route.ru
              ? "Для управления окном разрешите универсальный доступ в macOS"
              : "Allow Accessibility in macOS to control the window",
            detail: route.ru
              ? "После выдачи доступа вернитесь в чат и напишите «Продолжи»."
              : "Once enabled, return to this chat and say “Continue”.",
            buttons: route.ru
              ? ["Открыть настройки", "Отмена"]
              : ["Open Settings", "Cancel"],
            defaultId: 1,
            cancelId: 1,
          });
          if (!response && (active ?? prepared) === route && current(route.id))
            await settings.open("accessibility", route.ru ? "ru" : "en");
        } finally {
          route.job = null;
        }
      }
      throw Error("COMPUTER_ACCESSIBILITY_REQUIRED");
    }
    const initial = !active;
    const session = active ?? { ...route, count: 0 };
    active = session;
    session.job = job.id;
    session.snapshot = null;
    try {
      if (initial) {
        session.shortcut = globalShortcut.register(shortcut, close);
        if (!session.shortcut) throw Error("COMPUTER_SHORTCUT_UNAVAILABLE");
        session.driver = launch(
          route.ru ? "ru" : "en",
          () => {
            if (active === session) close();
          },
          undefined,
          true,
        );
        const ready = await session.driver.request();
        if (ready.count !== 0 || active !== session || !current(session.id))
          throw Error("COMPUTER_ACCESS_DENIED");
      }
      const result = await session.driver.request({
        tool: "computer_request_access",
        args,
      });
      if (active !== session || !current(session.id))
        throw Error("COMPUTER_ACTION_UNKNOWN");
      if (result.declined) {
        route.declined = job.browser_run_id;
        throw Error("COMPUTER_ACCESS_DECLINED");
      }
      if (!result.control || !result.label || !(result.count > 0))
        throw Error("COMPUTER_ACCESS_DENIED");
      if (initial) {
        prepared = undefined;
        startTimer(session);
      }
      session.control = true;
      session.visual = result.visual === true;
      session.label = result.label;
      session.count = result.count;
      win.webContents.send("desktop:computer:window", state(session.id));
      return result;
    } finally {
      session.job = null;
      if (initial && active === session && !session.label) {
        active = undefined;
        if (session.shortcut) globalShortcut.unregister(shortcut);
        session.driver?.stop();
      }
    }
  }
  async function action(job) {
    const { computerGrant, tool, args, nonInteractive } = job.payload;
    const request = tool === "computer_request_access";
    if (
      computerGrant &&
      ((expiredGrant?.grant === computerGrant &&
        expiredGrant.id === job.conversation_id) ||
        (active?.grant === computerGrant &&
          active.id === job.conversation_id &&
          Date.now() >= active.expires))
    )
      throw Error("COMPUTER_SESSION_EXPIRED");
    const session = active ?? (request ? prepared : null);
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
    if (
      nonInteractive &&
      (request || (tool === "computer_view" && !session.visual))
    )
      throw Error("COMPUTER_ACCESS_DENIED");
    if (request) return requestAccess(job, session);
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
    if (
      tool === "computer_view" &&
      !session.visual &&
      (!session.control || !settings)
    )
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
      if (visual && session.blockedRun === job.browser_run_id)
        throw Error("COMPUTER_SCREEN_DECLINED");
      if (
        visual &&
        systemPreferences.getMediaAccessStatus("screen") !== "granted"
      )
        throw Error("COMPUTER_SCREEN_PERMISSION");
      if (tool === "computer_view" && !session.visual) {
        const consent = await session.driver.request({
          tool: "computer_request_visual",
          args: {},
        });
        if (
          active !== session ||
          !current(session.id) ||
          Date.now() >= session.expires
        )
          throw Error("COMPUTER_ACCESS_DENIED");
        if (consent.visual !== true || consent.declined) {
          session.blockedRun = job.browser_run_id;
          throw Error("COMPUTER_SCREEN_DECLINED");
        }
        session.visual = true;
        win.webContents.send("desktop:computer:window", state(session.id));
      }
      const result = await session.driver.request({
        tool,
        args: { ...args, _run: job.browser_run_id },
      });
      if (active !== session || !current(session.id))
        throw Error("COMPUTER_ACTION_UNKNOWN");
      if (observe || (result.effect && Array.isArray(result.elements))) {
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
        !nonInteractive &&
        error.message === "COMPUTER_SCREEN_PERMISSION" &&
        active === session &&
        current(session.id)
      ) {
        session.blockedRun = job.browser_run_id;
        const { response } = await dialog.showMessageBox(win, {
          message: session.ru
            ? "Разрешить Runóza запись экрана в macOS?"
            : "Allow Screen Recording for Runóza in macOS?",
          detail: session.ru
            ? "Для снимка окна нужно системное разрешение. Задача остановится. Если macOS перезапустит Runóza, этот чат откроется снова. Для продолжения потребуется заново подключить окно."
            : "Window images require system permission. The task will stop. If macOS restarts Runóza, this chat will reopen. Share the window again to continue.",
          buttons: session.ru
            ? ["Открыть настройки", "Отмена"]
            : ["Open Settings", "Cancel"],
          defaultId: 1,
          cancelId: 1,
        });
        if (response !== 0 || active !== session || !current(session.id))
          throw Error("COMPUTER_SCREEN_DECLINED");
        session.restart = {
          jobId: job.id,
          id: session.id,
          run: job.browser_run_id,
        };
        throw Error("COMPUTER_SCREEN_RESTART");
      }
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
    prepare,
    state,
    close,
    action,
    async afterResult(jobId) {
      const session = active;
      if (
        !session?.restart ||
        session.restart.jobId !== jobId ||
        !current(session.id)
      )
        return;
      const { id, run } = session.restart;
      session.restart = undefined;
      await settings?.beforeScreenRestart?.({ id, run });
      if (active !== session || !current(id)) return;
      close();
      if (settings) await settings.open("screen", session.ru ? "ru" : "en");
      else
        await shell.openExternal(
          "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture",
        );
    },
    cancel(id) {
      if (
        id &&
        (prepared?.job === id ||
          active?.job === id ||
          active?.restart?.jobId === id)
      )
        close();
    },
  };
}
module.exports = { createComputer, nativeDriver };
