const { randomUUID } = require("node:crypto");
const { WebContentsView, session } = require("electron");
const { browserPage } = require("./browser-page.cjs");

function browserUrl(raw) {
  if (typeof raw !== "string" || raw.length > 2048) return null;
  try {
    const target = new URL(raw);
    if (
      /^https?:$/.test(target.protocol) &&
      !target.username &&
      !target.password
    )
      return target.href;
  } catch {}
  return null;
}

// Electron can resolve loadURL before isLoadingMainFrame clears.
async function waitForPage(contents, signal) {
  if (!contents.isLoadingMainFrame()) return;
  await new Promise((resolve, reject) => {
    const cleanup = () => {
      contents.off("did-stop-loading", stopped);
      signal.removeEventListener("abort", aborted);
    };
    const stopped = () => {
      cleanup();
      resolve();
    };
    const aborted = () => {
      cleanup();
      reject(Error("BROWSER_PAGE_UNAVAILABLE"));
    };
    if (signal.aborted) {
      aborted();
      return;
    }
    contents.once("did-stop-loading", stopped);
    signal.addEventListener("abort", aborted, { once: true });
  });
}

function createBrowserPanel(window) {
  let tab;
  const tasks = new Map();
  const live = (id) =>
    tab && tab.id === id && !tab.contents.isDestroyed() ? tab : null;
  const state = (target) => ({
    id: target.id,
    conversationId: target.conversationId,
    grantId: target.grantId,
    url:
      target.contents.getURL() === "about:blank"
        ? ""
        : target.contents.getURL(),
    title: target.contents.getTitle().slice(0, 180),
    loading: target.contents.isLoading(),
    canGoBack: target.contents.navigationHistory.canGoBack(),
    canGoForward: target.contents.navigationHistory.canGoForward(),
    error: target.error,
  });
  function notify(target) {
    if (live(target.id) && !window.isDestroyed()) {
      target.view.setVisible(
        target.visible &&
          Boolean(state(target).url || target.contents.isLoading()),
      );
      window.webContents.send("desktop:browser:state", state(target));
    }
  }
  function invalidate(target) {
    target.revision++;
    target.snapshot = null;
  }
  function close(id) {
    if (!tab || (id && tab.id !== id)) return;
    const target = tab;
    tab = undefined;
    for (const controller of tasks.values()) controller.abort();
    if (!window.isDestroyed()) window.contentView.removeChildView(target.view);
    if (!target.contents.isDestroyed()) target.contents.close();
    void target.session.clearStorageData().catch(() => {});
    void target.session.clearCache().catch(() => {});
  }
  window.webContents.on("did-start-navigation", (event) => {
    // Chat navigation uses fragments in the same document. The renderer owns
    // its panel lifecycle there, including the handoff from a new chat draft.
    if (event.isMainFrame && !event.isSameDocument) close();
  });
  function open(conversationId) {
    if (
      typeof conversationId !== "string" ||
      !/^[a-f0-9-]{36}$/.test(conversationId)
    )
      throw Error("BROWSER_INPUT_INVALID");
    close();
    const isolated = session.fromPartition("runoza-browser-" + randomUUID());
    isolated.setPermissionCheckHandler(() => false);
    isolated.setPermissionRequestHandler((_contents, _permission, callback) =>
      callback(false),
    );
    isolated.on("will-download", (event) => event.preventDefault());
    isolated.webRequest.onBeforeRequest((details, callback) => {
      callback({
        cancel: /^(file|filesystem|chrome|devtools|chrome-extension):/i.test(
          details.url,
        ),
      });
    });
    const view = new WebContentsView({
      webPreferences: {
        session: isolated,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        disableDialogs: true,
      },
    });
    const contents = view.webContents;
    const target = (tab = {
      id: randomUUID(),
      conversationId,
      view,
      contents,
      session: isolated,
      revision: 0,
      snapshot: null,
      grantId: null,
      error: null,
      visible: false,
    });
    view.setVisible(false);
    window.contentView.addChildView(view);
    contents.setWindowOpenHandler(() => ({ action: "deny" }));
    const gateNavigation = (event) => {
      if (!browserUrl(event.url) && event.url !== "about:blank")
        event.preventDefault();
    };
    contents.on("will-navigate", gateNavigation);
    contents.on("will-redirect", gateNavigation);
    contents.on("did-start-navigation", (event) => {
      if (event.isMainFrame) {
        invalidate(target);
        target.error = null;
        notify(target);
      }
    });
    for (const event of [
      "did-start-loading",
      "did-stop-loading",
      "did-navigate",
      "did-navigate-in-page",
      "page-title-updated",
    ])
      contents.on(event, () => notify(target));
    contents.on(
      "did-fail-load",
      (_event, code, _description, _url, isMainFrame) => {
        if (isMainFrame && code !== -3) {
          target.error = "BROWSER_NAVIGATION_FAILED";
          notify(target);
        }
      },
    );
    contents.on("render-process-gone", () => {
      invalidate(target);
      target.error = "BROWSER_PAGE_UNAVAILABLE";
      notify(target);
    });
    // User input can change what a previous DOM observation referred to.
    contents.on("before-input-event", (_event, input) => {
      if (input.type === "keyDown") invalidate(target);
    });
    contents.on("before-mouse-event", (_event, mouse) => {
      if (mouse.type === "mouseDown") invalidate(target);
    });
    return state(target);
  }
  function bounds(id, rect) {
    const target = live(id);
    if (!target) return;
    if (rect === null) {
      target.visible = false;
      target.view.setVisible(false);
      return;
    }
    const { width, height } = window.getContentBounds();
    const zoom = window.webContents.getZoomFactor();
    const scaled = (n) => Math.round(n * zoom);
    if (
      !rect ||
      ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)
    )
      throw Error("BROWSER_INPUT_INVALID");
    const x = Math.max(0, scaled(rect.x));
    const y = Math.max(0, scaled(rect.y));
    const w = Math.min(width - x, scaled(rect.width));
    const h = Math.min(height - y, scaled(rect.height));
    target.visible = w > 0 && h > 0;
    if (target.visible) target.view.setBounds({ x, y, width: w, height: h });
    target.view.setVisible(
      target.visible &&
        Boolean(state(target).url || target.contents.isLoading()),
    );
  }
  function shared(id, enabled) {
    const target = live(id);
    if (!target || typeof enabled !== "boolean")
      throw Error("BROWSER_PANEL_CLOSED");
    if (!enabled) for (const controller of tasks.values()) controller.abort();
    invalidate(target);
    target.grantId = enabled ? randomUUID() : null;
    notify(target);
    return state(target);
  }
  async function navigate(target, raw, signal) {
    const url = browserUrl(raw);
    if (!url) throw Error("BROWSER_URL_INVALID");
    invalidate(target);
    target.error = null;
    const stop = () => {
      if (!target.contents.isDestroyed()) target.contents.stop();
    };
    signal.addEventListener("abort", stop, { once: true });
    try {
      signal.throwIfAborted();
      await target.contents.loadURL(url);
      signal.throwIfAborted();
    } catch {
      throw Error(
        signal.aborted ? "BROWSER_ACTION_UNKNOWN" : "BROWSER_NAVIGATION_FAILED",
      );
    } finally {
      signal.removeEventListener("abort", stop);
    }
  }
  async function userAction(id, command, argument) {
    const target = live(id);
    if (!target) throw Error("BROWSER_PANEL_CLOSED");
    if (command === "navigate")
      await navigate(target, argument, AbortSignal.timeout(15000));
    else if (
      command === "back" &&
      target.contents.navigationHistory.canGoBack()
    )
      target.contents.navigationHistory.goBack();
    else if (
      command === "forward" &&
      target.contents.navigationHistory.canGoForward()
    )
      target.contents.navigationHistory.goForward();
    else if (command === "reload") target.contents.reload();
    else if (!["back", "forward"].includes(command))
      throw Error("BROWSER_INPUT_INVALID");
  }
  async function action(job) {
    const { payload } = job;
    const target = tab;
    if (
      !target ||
      !target.grantId ||
      target.grantId !== payload?.grantId ||
      target.conversationId !== job.conversation_id ||
      !job.browser_run_id
    )
      throw Error("BROWSER_PANEL_CLOSED");
    const check = () => {
      if (
        !live(target.id) ||
        target.grantId !== payload.grantId ||
        signal.aborted
      )
        throw Error("BROWSER_ACTION_UNKNOWN");
      if (!target.visible || !window.isVisible() || window.isMinimized())
        throw Error("BROWSER_PANEL_HIDDEN");
    };
    if (tasks.size) throw Error("BROWSER_ACTION_BUSY");
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(16000),
    ]);
    tasks.set(job.id, controller);
    const { tool, args } = payload;
    const evaluate = (args) =>
      target.contents.executeJavaScriptInIsolatedWorld(330, [
        {
          code: `(${browserPage.toString()})(${JSON.stringify(tool)},${JSON.stringify(args)})`,
        },
      ]);
    try {
      check();
      if (tool === "browser_navigate") {
        await navigate(target, args?.url, signal);
        check();
        return { url: state(target).url, title: state(target).title };
      }
      await waitForPage(target.contents, signal);
      check();
      if (!browserUrl(target.contents.getURL()))
        throw Error("BROWSER_PAGE_UNAVAILABLE");
      const revision = target.revision;
      if (tool === "browser_snapshot") {
        const snapshot = randomUUID();
        const result = await evaluate({ snapshot });
        check();
        if (revision !== target.revision) throw Error("BROWSER_STALE_SNAPSHOT");
        target.snapshot = snapshot;
        return result;
      }
      if (tool === "browser_screenshot") {
        let image = await target.contents.capturePage();
        check();
        if (revision !== target.revision || image.isEmpty())
          throw Error("BROWSER_SCREENSHOT_FAILED");
        if (image.getSize().width > 1280) image = image.resize({ width: 1280 });
        const jpeg = image.toJPEG(78);
        if (jpeg.length > 1048576) throw Error("BROWSER_SCREENSHOT_FAILED");
        const { width, height } = image.getSize();
        const previewWidth = Math.max(
          1,
          Math.floor(width * Math.min(1, 420 / Math.max(width, height))),
        );
        const preview = image
          .resize({ width: previewWidth })
          .toJPEG(45)
          .toString("base64");
        return {
          width,
          height,
          jpeg: jpeg.toString("base64"),
          ...(preview.length <= 16000 ? { preview } : {}),
        };
      }
      if (tool !== "browser_click" && tool !== "browser_fill")
        throw Error("BROWSER_INPUT_INVALID");
      if (
        !target.snapshot ||
        args?.snapshot !== target.snapshot ||
        !Number.isInteger(args.ref) ||
        args.ref < 1 ||
        args.ref > 100
      )
        throw Error("BROWSER_STALE_SNAPSHOT");
      if (
        tool === "browser_fill" &&
        (typeof args.text !== "string" || args.text.length > 4000)
      )
        throw Error("BROWSER_INPUT_INVALID");
      target.snapshot = null;
      const result = await evaluate({
        snapshot: args.snapshot,
        ref: args.ref,
        text: args.text,
      });
      if (result.error) throw Error(result.error);
      check();
      if (tool === "browser_fill") return result;
      if (revision !== target.revision) throw Error("BROWSER_STALE_SNAPSHOT");
      const point = { x: result.x, y: result.y, button: "left", clickCount: 1 };
      const { debugger: protocol } = target.contents;
      const emulateFocus = !window.isFocused();
      if (!protocol.isAttached()) protocol.attach("1.3");
      try {
        if (emulateFocus)
          await protocol.sendCommand("Emulation.setFocusEmulationEnabled", {
            enabled: true,
          });
        check();
        await protocol.sendCommand("Input.dispatchMouseEvent", {
          ...point,
          type: "mousePressed",
          buttons: 1,
        });
        await protocol.sendCommand("Input.dispatchMouseEvent", {
          ...point,
          type: "mouseReleased",
          buttons: 0,
        });
        check();
      } catch {
        throw Error("BROWSER_ACTION_UNKNOWN");
      } finally {
        if (emulateFocus && protocol.isAttached())
          await protocol
            .sendCommand("Emulation.setFocusEmulationEnabled", {
              enabled: false,
            })
            .catch(() => {});
      }
      return { clicked: true };
    } finally {
      tasks.delete(job.id);
    }
  }
  return {
    open,
    bounds,
    close,
    shared,
    userAction,
    action,
    cancel: (id) => tasks.get(id)?.abort(),
  };
}
module.exports = { browserUrl, createBrowserPanel };
