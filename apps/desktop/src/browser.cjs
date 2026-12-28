const { randomUUID } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const { WebContentsView, session, shell } = require("electron");
const { servePreview } = require("./html-preview.cjs");
const { browserPage } = require("./browser-page.cjs");
const {
  browserInput,
  drag,
  keyEvent,
  pressKey,
} = require("./browser-input.cjs");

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
async function waitForPage(contents, signal, startNavigation) {
  if (!startNavigation && !contents.isLoadingMainFrame()) return;
  await new Promise((resolve, reject) => {
    const cleanup = () => {
      contents.off("did-stop-loading", stopped);
      contents.off("did-navigate-in-page", sameDocument);
      signal.removeEventListener("abort", aborted);
    };
    const stopped = () => {
      cleanup();
      resolve();
    };
    const sameDocument = (_event, _url, isMainFrame) => {
      if (isMainFrame) stopped();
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
    if (startNavigation) {
      contents.on("did-navigate-in-page", sameDocument);
      if (!startNavigation()) stopped();
    }
  });
}

// Passive only: observe the original navigation. Never reload, click or
// repeat a request. Classify in the isolated world so no page text is sent.
function documentPhase() {
  const title = document.title.trim();
  const text = document.body?.innerText.slice(0, 600).trim() ?? "";
  if (
    (/^\/(?:showcaptcha|captcha)\/?$/i.test(location.pathname) &&
      /captcha|robot|робот|проверка/i.test(title + " " + text)) ||
    /^(?:please complete (?:the )?captcha|complete the security check|пройдите проверку,? чтобы продолжить|введите (?:код|символы) с картинки)/i.test(
      text,
    ) ||
    [
      ...document.querySelectorAll(
        'iframe[title*="captcha" i], iframe[title*="challenge" i], [role="dialog"][aria-label*="captcha" i]',
      ),
    ].some((element) => {
      const rect = element.getBoundingClientRect();
      return (
        rect.width >= 100 &&
        rect.height >= 40 &&
        element.checkVisibility({
          opacityProperty: true,
          visibilityProperty: true,
        }) &&
        /captcha|verify (?:that )?you are human|вы не робот/i.test(
          element.title + " " + element.getAttribute("aria-label"),
        )
      );
    }) ||
    /^(?:captcha(?:$|[\n:])|подтвердите,? что вы (?:не робот|человек)|verify (?:that )?you are human|я не (?:робот|бот)|i.m not a robot)/i.test(
      text,
    ) ||
    /^(?:captcha(?:$|[\n:])|verify (?:that )?you are human|вы не робот)/i.test(
      title,
    )
  )
    return "manual";
  const pending =
    /^(?:antibot challenge|checking (?:your )?browser|just a moment|please wait while we verify|проверяем (?:ваш )?браузер|проверка браузера|выполняется проверка браузера)/i;
  if (pending.test(title) || pending.test(text)) return "pending";
  return "ready";
}

async function settleDocument(target, signal, check, budget = 4000) {
  const start = performance.now();
  const until = start + budget;
  const contents = target.contents;
  let pending = false;
  let manualSince, manualRevision;
  while (true) {
    check();
    const status = target.httpStatus;
    if (target.error || status === 429 || status === 401) return {};
    const revision = target.revision;
    if (!contents.isLoadingMainFrame()) {
      if (!browserUrl(contents.getURL())) return {};
      let phase;
      try {
        phase = await contents.executeJavaScriptInIsolatedWorld(330, [
          { code: `(${documentPhase.toString()})()` },
        ]);
      } catch (error) {
        check();
        if (revision === target.revision && !contents.isLoadingMainFrame())
          throw error;
      }
      check();
      if (revision === target.revision && phase) {
        // A transient verification screen can disappear without user input.
        if (phase === "manual") {
          if (manualRevision !== revision || manualSince === undefined) {
            manualRevision = revision;
            manualSince = performance.now();
          }
          if (performance.now() - manualSince >= 400)
            return { verification: "manual" };
        } else manualSince = undefined;
        pending = phase === "pending" || phase === "manual";
        if (!pending) {
          if (status !== 403 && status !== 503) return {};
          // A short grace period for unlabelled interstitials.
          if (performance.now() - start >= 750) return {};
        }
      }
    }
    const left = until - performance.now();
    if (left <= 0)
      return pending || contents.isLoadingMainFrame()
        ? { verification: "pending" }
        : {};
    await delay(Math.min(150, left), undefined, { signal });
  }
}

function browserSession() {
  const isolated = session.fromPartition("runoza-browser-" + randomUUID());
  // Keep Chromium's native platform and version for sites that select markup by UA.
  isolated.setUserAgent(
    isolated
      .getUserAgent()
      .replace(
        /(\(KHTML, like Gecko\)) .*?(Chrome\/[\d.]+) .*?(Safari\/[\d.]+).*$/,
        "$1 $2 $3",
      ),
  );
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
  return isolated;
}

function createBrowserPanel(window) {
  let panel;
  const tasks = new Map();
  const previews = new Set();
  window.webContents.on("destroyed", () => {
    for (const entry of previews) entry.close();
    previews.clear();
  });
  async function previewHtml(conversationId, html, external) {
    if (
      typeof external !== "boolean" ||
      typeof conversationId !== "string" ||
      !/^[a-f0-9-]{36}$/.test(conversationId) ||
      new URL(window.webContents.getURL()).hash.split("?")[0] !==
        "#/chats/" + conversationId
    )
      throw Error("BROWSER_INPUT_INVALID");
    const entry = await servePreview(html, (closed) => previews.delete(closed));
    previews.add(entry);
    if (previews.size > 12) {
      const oldest = previews.values().next().value;
      oldest.close();
    }
    try {
      if (external) return await shell.openExternal(entry.url);
      const scope = prepare(conversationId);
      const target = addTab(scope);
      window.webContents.send("desktop:browser:reveal", conversationId);
      await navigate(target, entry.url, AbortSignal.timeout(15000));
    } catch (error) {
      entry.close();
      throw error;
    }
  }
  const live = (id) => (panel?.id === id ? panel : null);
  const pageState = (target) => ({
    url: target?.contents.getURL().replace(/^about:blank$/, "") ?? "",
    title: target?.contents.getTitle().slice(0, 180) ?? "",
    loading: target?.contents.isLoading() ?? false,
    canGoBack: target?.contents.navigationHistory.canGoBack() ?? false,
    canGoForward: target?.contents.navigationHistory.canGoForward() ?? false,
    httpStatus: target?.httpStatus ?? null,
    error: target?.error ?? null,
  });
  const state = (scope) => ({
    id: scope.id,
    conversationId: scope.conversationId,
    grantId: scope.grantId,
    ...pageState(scope.active),
    activeTabId: scope.active?.id ?? null,
    tabs: [...scope.tabs.values()].map((target) => ({
      id: target.id,
      ...pageState(target),
    })),
  });
  const inventory = (scope) => {
    const { activeTabId, tabs } = state(scope);
    return { activeTabId, tabs };
  };
  function render(scope) {
    for (const target of scope.tabs.values()) {
      const shown = scope.active === target && Boolean(scope.rect);
      if (shown) target.view.setBounds(scope.rect);
      target.view.setVisible(
        shown && Boolean(pageState(target).url || target.contents.isLoading()),
      );
    }
  }
  function notify(scope) {
    if (panel === scope && !window.isDestroyed()) {
      render(scope);
      window.webContents.send("desktop:browser:state", state(scope));
    }
  }
  function invalidate(target) {
    target.revision++;
    target.snapshot = null;
  }
  function disposeTab(target) {
    if (!window.isDestroyed()) window.contentView.removeChildView(target.view);
    if (!target.contents.isDestroyed()) target.contents.close();
  }
  function close(id) {
    if (!panel || (id && panel.id !== id)) return;
    const scope = panel;
    panel = undefined;
    for (const controller of tasks.values()) controller.abort();
    for (const target of scope.tabs.values()) disposeTab(target);
    void scope.session?.clearStorageData().catch(() => {});
    void scope.session?.clearCache().catch(() => {});
  }
  function dismiss(conversationId) {
    if (panel?.conversationId === conversationId) close();
  }
  window.webContents.on("did-start-navigation", (event) => {
    if (!event.isMainFrame || !panel) return;
    // Keep the new chat's grant across the draft-to-conversation route change.
    const chatHash = "#/chats/" + panel.conversationId;
    if (
      !event.isSameDocument ||
      new URL(event.url).hash.split("?")[0] !== chatHash
    )
      close();
  });
  function prepare(conversationId) {
    if (
      typeof conversationId !== "string" ||
      !/^[a-f0-9-]{36}$/.test(conversationId)
    )
      throw Error("BROWSER_INPUT_INVALID");
    if (panel?.conversationId === conversationId) return panel;
    close();
    panel = {
      id: randomUUID(),
      conversationId,
      grantId: randomUUID(),
      session: null,
      tabs: new Map(),
      active: null,
      rect: undefined,
    };
    return panel;
  }
  function addTab(scope) {
    if (scope.tabs.size >= 12) throw Error("BROWSER_TAB_LIMIT");
    scope.session ??= browserSession();
    const view = new WebContentsView({
      webPreferences: {
        session: scope.session,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        disableDialogs: true,
      },
    });
    const contents = view.webContents;
    const target = {
      id: randomUUID(),
      view,
      contents,
      revision: 0,
      snapshot: null,
      httpStatus: null,
      error: null,
    };
    scope.tabs.set(target.id, target);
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
        if (!event.isSameDocument) {
          target.httpStatus = null;
          target.error = null;
        }
        notify(scope);
      }
    });
    contents.on("did-navigate", (_event, _url, httpStatus) => {
      target.httpStatus = httpStatus >= 100 ? httpStatus : null;
      notify(scope);
    });
    for (const event of [
      "did-start-loading",
      "did-stop-loading",
      "did-navigate-in-page",
      "page-title-updated",
    ])
      contents.on(event, () => notify(scope));
    contents.on(
      "did-fail-load",
      (_event, code, _description, _url, isMainFrame) => {
        if (isMainFrame && code !== -3) {
          target.error = "BROWSER_NAVIGATION_FAILED";
          notify(scope);
        }
      },
    );
    contents.on("render-process-gone", () => {
      invalidate(target);
      target.error = "BROWSER_PAGE_UNAVAILABLE";
      notify(scope);
    });
    // User input can change what a previous DOM observation referred to.
    contents.on("before-input-event", (_event, input) => {
      if (input.type === "keyDown") invalidate(target);
    });
    contents.on("before-mouse-event", (_event, mouse) => {
      if (mouse.type === "mouseDown") invalidate(target);
    });
    selectTab(scope, target);
    return target;
  }
  function selectTab(scope, target) {
    if (scope.active && scope.active !== target) invalidate(scope.active);
    scope.active = target;
    notify(scope);
  }
  function tabAction(id, command, tabId) {
    const scope = live(id);
    if (!scope) throw Error("BROWSER_PANEL_CLOSED");
    if (command === "open") {
      addTab(scope);
    } else {
      const selected = scope.tabs.get(tabId);
      if (!selected) throw Error("BROWSER_TAB_NOT_FOUND");
      if (command === "select") selectTab(scope, selected);
      else if (command === "close") {
        const tabs = [...scope.tabs.values()];
        const index = tabs.indexOf(selected);
        scope.tabs.delete(selected.id);
        disposeTab(selected);
        if (scope.active === selected)
          scope.active = tabs[index + 1] ?? tabs[index - 1] ?? null;
        notify(scope);
      } else throw Error("BROWSER_INPUT_INVALID");
    }
    return state(scope);
  }
  function open(conversationId) {
    const scope = prepare(conversationId);
    if (!scope.active) addTab(scope);
    return state(scope);
  }
  function bounds(id, rect) {
    const scope = live(id);
    if (!scope) return;
    if (rect === null) {
      scope.rect = null;
    } else {
      if (
        !rect ||
        ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)
      )
        throw Error("BROWSER_INPUT_INVALID");
      const { width, height } = window.getContentBounds();
      const zoom = window.webContents.getZoomFactor();
      const scaled = (n) => Math.round(n * zoom);
      const x = Math.max(0, scaled(rect.x));
      const y = Math.max(0, scaled(rect.y));
      const w = Math.min(width - x, scaled(rect.width));
      const h = Math.min(height - y, scaled(rect.height));
      scope.rect = w > 0 && h > 0 ? { x, y, width: w, height: h } : null;
    }
    render(scope);
  }
  // Old server-rendered clients can still request or revoke the legacy grant.
  function shared(id, enabled) {
    const scope = live(id);
    if (!scope || typeof enabled !== "boolean")
      throw Error("BROWSER_PANEL_CLOSED");
    if (!enabled) for (const controller of tasks.values()) controller.abort();
    for (const target of scope.tabs.values()) invalidate(target);
    scope.grantId = enabled ? randomUUID() : null;
    notify(scope);
    return state(scope);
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
  function history(target, command) {
    const entries = target.contents.navigationHistory;
    if (command === "back" && entries.canGoBack()) entries.goBack();
    else if (command === "forward" && entries.canGoForward())
      entries.goForward();
    else if (command === "reload" && pageState(target).url)
      target.contents.reload();
    else return false;
    return true;
  }
  async function userAction(id, command, argument, expectedTabId) {
    const target = live(id)?.active;
    if (!target || (expectedTabId && expectedTabId !== target.id))
      throw Error("BROWSER_TAB_NOT_FOUND");
    if (command === "navigate")
      await navigate(target, argument, AbortSignal.timeout(15000));
    else {
      if (!["back", "forward", "reload"].includes(command))
        throw Error("BROWSER_INPUT_INVALID");
      history(target, command);
    }
  }
  async function openExternal(id, raw) {
    if (!live(id)) throw Error("BROWSER_PANEL_CLOSED");
    const url = browserUrl(raw);
    if (!url || url.length > 2048) throw Error("BROWSER_URL_INVALID");
    await shell.openExternal(url);
  }
  async function action(job) {
    const { payload } = job;
    const scope = panel;
    if (
      !scope?.grantId ||
      scope.grantId !== payload?.grantId ||
      scope.conversationId !== job.conversation_id ||
      !job.browser_run_id
    )
      throw Error("BROWSER_PANEL_CLOSED");
    if (tasks.size) throw Error("BROWSER_ACTION_BUSY");
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(16000),
    ]);
    const { args } = payload;
    const scoped = payload.tool === "browser_scoped";
    const tool = scoped ? payload.operation : payload.tool;
    if (
      scoped &&
      tool === "browser_tab_select" &&
      (typeof payload.expectedTabUrl !== "string" ||
        !browserUrl(payload.expectedTabUrl))
    )
      throw Error("BROWSER_INPUT_INVALID");
    if (
      scoped &&
      tool !== "browser_tab_select" &&
      (![
        "browser_snapshot",
        "browser_wait",
        "browser_scroll",
        "browser_click",
        "browser_fill",
        "browser_press",
      ].includes(tool) ||
        typeof payload.expectedOrigin !== "string" ||
        !payload.expectedOrigin.startsWith("https://"))
    )
      throw Error("BROWSER_INPUT_INVALID");
    tasks.set(job.id, controller);
    const checkScope = () => {
      if (
        panel !== scope ||
        scope.grantId !== payload.grantId ||
        signal.aborted
      )
        throw Error("BROWSER_ACTION_UNKNOWN");
    };
    const checkVisible = () => {
      checkScope();
      if (!scope.rect || !window.isVisible() || window.isMinimized())
        throw Error("BROWSER_PANEL_HIDDEN");
    };
    const ensureVisible = async () => {
      if (scope.rect === undefined) {
        window.webContents.send("desktop:browser:reveal", scope.conversationId);
        for (
          let attempt = 0;
          scope.rect === undefined && attempt < 80;
          attempt++
        ) {
          await delay(25, undefined, { signal });
          checkScope();
        }
      }
      checkVisible();
    };
    try {
      const result = await perform();
      return {
        ...result,
        captchaEnabled: scope.active?.captchaEnabled ?? null,
      };
    } finally {
      tasks.delete(job.id);
    }

    async function perform() {
      checkScope();
      if (tool === "browser_tab_list") {
        if (scope.tabs.size) await ensureVisible();
        return inventory(scope);
      }
      if (tool === "browser_tab_open") {
        if (args?.url !== undefined && !browserUrl(args.url))
          throw Error("BROWSER_URL_INVALID");
        if (scope.rect !== undefined) checkVisible();
        const selected = addTab(scope);
        await ensureVisible();
        if (scope.active !== selected) throw Error("BROWSER_ACTION_UNKNOWN");
        const current = () => {
          checkVisible();
          if (scope.active !== selected || !scope.tabs.has(selected.id))
            throw Error("BROWSER_ACTION_UNKNOWN");
        };
        if (args?.url) await navigate(selected, args.url, signal);
        current();
        const phase = args?.url
          ? await settleDocument(selected, signal, current)
          : {};
        return { ...inventory(scope), ...phase };
      }
      if (tool === "browser_tab_select" || tool === "browser_tab_close") {
        await ensureVisible();
        // The user can navigate the destination while the reviewer is running.
        // Compare the full address immediately before the synchronous switch.
        if (scoped) {
          const tab = scope.tabs.get(args?.tabId);
          if (
            !tab ||
            tab.contents.isLoading() ||
            tab.contents.getURL() !== payload.expectedTabUrl
          )
            throw Error("BROWSER_STALE_SNAPSHOT");
        }
        tabAction(
          scope.id,
          tool === "browser_tab_select" ? "select" : "close",
          args?.tabId,
        );
        return inventory(scope);
      }
      if (tool === "browser_navigate" && !scope.active) {
        if (!browserUrl(args?.url)) throw Error("BROWSER_URL_INVALID");
        if (scope.rect !== undefined) checkVisible();
        addTab(scope);
      }
      const target = scope.active;
      if (!target) throw Error("BROWSER_TAB_NOT_FOUND");
      await ensureVisible();
      const check = () => {
        checkVisible();
        if (
          scoped &&
          (!browserUrl(target.contents.getURL()) ||
            new URL(target.contents.getURL()).origin !== payload.expectedOrigin)
        )
          throw Error("BROWSER_STALE_SNAPSHOT");
        if (scope.active !== target || !scope.tabs.has(target.id))
          throw Error("BROWSER_ACTION_UNKNOWN");
      };
      const evaluate = (args) =>
        target.contents.executeJavaScriptInIsolatedWorld(330, [
          {
            code: `(${browserPage.toString()})(${JSON.stringify(tool)},${JSON.stringify(scoped ? { ...args, expectedOrigin: payload.expectedOrigin } : args)})`,
          },
        ]);
      check();
      if (tool === "browser_history") {
        await waitForPage(target.contents, signal, () =>
          history(target, args?.command),
        );
        check();
        const phase = await settleDocument(target, signal, check);
        return { ...pageState(target), ...phase };
      }
      if (tool === "browser_navigate") {
        await navigate(target, args?.url, signal);
        check();
        const phase = await settleDocument(target, signal, check);
        const { url, title, httpStatus } = pageState(target);
        return { url, title, httpStatus, ...phase };
      }
      if (tool === "browser_wait") {
        const condition = args?.condition;
        const timeout = args?.timeoutMs ?? 5000;
        if (
          !["text", "text-gone", "control", "url", "load"].includes(
            condition,
          ) ||
          (condition !== "load" &&
            (typeof args.value !== "string" ||
              !args.value.trim() ||
              args.value.length > 250)) ||
          !Number.isInteger(timeout) ||
          timeout < 250 ||
          timeout > 10000
        )
          throw Error("BROWSER_INPUT_INVALID");
        if (!browserUrl(target.contents.getURL()))
          throw Error("BROWSER_PAGE_UNAVAILABLE");
        const deadline = Date.now() + timeout;
        do {
          // A SPA can display a verification prompt after the wait starts.
          const phase = await settleDocument(
            target,
            signal,
            check,
            Math.max(0, deadline - Date.now()),
          );
          check();
          const revision = target.revision;
          const snapshot = randomUUID();
          const blocked =
            Boolean(phase.verification) ||
            [401, 403, 429, 503].includes(target.httpStatus);
          let observation;
          try {
            observation = await evaluate({
              condition,
              value: args.value,
              snapshot,
              observeOnly: blocked,
            });
          } catch (error) {
            check();
            if (revision === target.revision) throw error;
          }
          check();
          if (observation && revision === target.revision) {
            target.snapshot = { id: snapshot, runId: job.browser_run_id };
            return {
              ...observation,
              ...phase,
              matched: !blocked,
              httpStatus: target.httpStatus,
            };
          }
          if (Date.now() >= deadline) break;
          await delay(
            Math.min(125, Math.max(0, deadline - Date.now())),
            undefined,
            { signal },
          );
        } while (true);
        const revision = target.revision;
        const snapshot = randomUUID();
        const observation = await evaluate({ snapshot, observeOnly: true });
        check();
        if (revision !== target.revision) throw Error("BROWSER_STALE_SNAPSHOT");
        target.snapshot = { id: snapshot, runId: job.browser_run_id };
        return {
          ...observation,
          matched: false,
          reason: "timeout",
          httpStatus: target.httpStatus,
        };
      }
      await waitForPage(target.contents, signal);
      check();
      if (!browserUrl(target.contents.getURL()))
        throw Error("BROWSER_PAGE_UNAVAILABLE");
      const phase = await settleDocument(target, signal, check);
      if (tool !== "browser_snapshot" && phase.verification) return phase;
      const revision = target.revision;
      if (tool === "browser_snapshot") {
        const snapshot = randomUUID();
        const result = await evaluate({ snapshot });
        check();
        if (revision !== target.revision) throw Error("BROWSER_STALE_SNAPSHOT");
        target.snapshot = { id: snapshot, runId: job.browser_run_id };
        return { ...result, ...phase, httpStatus: target.httpStatus };
      }
      if (tool === "browser_screenshot") {
        let image = await target.contents.capturePage();
        check();
        if (revision !== target.revision || image.isEmpty())
          throw Error("BROWSER_SCREENSHOT_FAILED");
        // Keep the original viewport for detailed inspection whenever it fits.
        let jpeg = image.toJPEG(92);
        while (jpeg.length > 1048576 && image.getSize().width > 512) {
          image = image.resize({
            width: Math.floor(image.getSize().width * 0.8),
          });
          jpeg = image.toJPEG(88);
        }
        if (jpeg.length > 1048576) throw Error("BROWSER_SCREENSHOT_FAILED");
        const { width, height } = image.getSize();
        return {
          width,
          height,
          jpeg: jpeg.toString("base64"),
        };
      }
      if (
        ![
          "browser_click",
          "browser_fill",
          "browser_press",
          "browser_scroll",
          "browser_drag",
          "browser_hover",
          "browser_select_option",
        ].includes(tool)
      )
        throw Error("BROWSER_INPUT_INVALID");
      const refs =
        tool === "browser_drag"
          ? [args?.fromRef, args?.toRef]
          : tool === "browser_scroll" && args?.ref === undefined
            ? []
            : [args?.ref];
      if (
        refs.length &&
        (!target.snapshot ||
          args?.snapshot !== target.snapshot.id ||
          job.browser_run_id !== target.snapshot.runId ||
          refs.some((ref) => !Number.isInteger(ref) || ref < 1 || ref > 100))
      )
        throw Error("BROWSER_STALE_SNAPSHOT");
      if (
        tool === "browser_fill" &&
        (typeof args.text !== "string" || args.text.length > 4000)
      )
        throw Error("BROWSER_INPUT_INVALID");
      if (
        tool === "browser_select_option" &&
        (typeof args.label !== "string" ||
          !args.label.trim() ||
          args.label.length > 250)
      )
        throw Error("BROWSER_INPUT_INVALID");
      const key = tool === "browser_press" ? keyEvent(args.key) : undefined;
      const pixels = args?.pixels ?? 500;
      if (
        tool === "browser_scroll" &&
        (!["up", "down", "left", "right"].includes(args.direction) ||
          !Number.isInteger(pixels) ||
          pixels < 1 ||
          pixels > 2000)
      )
        throw Error("BROWSER_INPUT_INVALID");
      target.snapshot = null;
      const result = await evaluate(args);
      if (result.error) throw Error(result.error);
      check();
      if (tool === "browser_fill" || tool === "browser_select_option")
        return result;
      if (revision !== target.revision) throw Error("BROWSER_STALE_SNAPSHOT");
      return await browserInput(
        target.contents,
        window,
        check,
        async (protocol) => {
          if (key) return pressKey(protocol, key);
          if (tool === "browser_hover") {
            await protocol.sendCommand("Input.dispatchMouseEvent", {
              type: "mouseMoved",
              x: result.x,
              y: result.y,
              buttons: 0,
            });
            return { hovered: true };
          }
          if (tool === "browser_drag")
            return drag(protocol, result, check, signal);
          if (tool === "browser_scroll") {
            await protocol.sendCommand("Input.dispatchMouseEvent", {
              type: "mouseWheel",
              x: result.x,
              y: result.y,
              deltaX:
                args.direction === "left"
                  ? -pixels
                  : args.direction === "right"
                    ? pixels
                    : 0,
              deltaY:
                args.direction === "up"
                  ? -pixels
                  : args.direction === "down"
                    ? pixels
                    : 0,
            });
            return { scrolled: true };
          }
          const point = {
            x: result.x,
            y: result.y,
            button: "left",
            clickCount: 1,
          };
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
          return { clicked: true };
        },
      );
    }
  }
  return {
    open,
    prepare(conversationId, includeSettings) {
      const scope = prepare(conversationId);
      return includeSettings === true
        ? {
            grantId: scope.grantId,
            captchaEnabled: scope.active?.captchaEnabled,
          }
        : scope.grantId;
    },
    dismiss,
    bounds,
    close,
    tabAction,
    setCaptcha(id, tabId, enabled) {
      const target = live(id)?.tabs.get(tabId);
      if (!target || typeof enabled !== "boolean")
        throw Error("BROWSER_INPUT_INVALID");
      target.captchaEnabled = enabled;
    },
    shared,
    userAction,
    openExternal,
    previewHtml,
    action,
    cancel: (id) => tasks.get(id)?.abort(),
  };
}
module.exports = { browserUrl, createBrowserPanel };
