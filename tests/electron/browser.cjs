// Run with the pinned Electron binary from the repository root.
const assert = require("node:assert/strict");
const {
  app,
  BrowserWindow,
  WebContentsView,
  nativeImage,
} = require("electron");
const { createServer } = require("node:http");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { once } = require("node:events");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { randomUUID } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const { createBrowserPanel } = require("../../apps/desktop/src/browser.cjs");
const { browserScenario } = require("./browser-scenarios.cjs");

const profile = mkdtempSync(join(tmpdir(), "runoza-browser-test-"));
app.setPath("userData", profile);
app.setName("RunozaBrowserFixture");
app.enableSandbox();
app.on("window-all-closed", () => {});
app.on("quit", () => {
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  } catch {}
});

async function main() {
  let navigationRequest;
  let transientVisits = 0;
  const chatNavigationHeaders = [];
  const server = createServer((req, res) => {
    if (browserScenario(req, res)) return;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    if (req.url === "/chat") {
      chatNavigationHeaders.push(req.headers);
      return res.end("<h1>Runóza test chat</h1>");
    }
    if (req.url === "/session/start") {
      res.writeHead(302, {
        Location: "/session/landing",
        "Set-Cookie": "redirect_fixture=ok; Path=/; HttpOnly; SameSite=Lax",
      });
      return res.end();
    }
    if (req.url === "/session/landing") {
      navigationRequest = {
        method: req.method,
        userAgent: req.headers["user-agent"],
        hasCookie: req.headers.cookie
          ?.split(/;\s*/)
          .includes("redirect_fixture=ok"),
      };
      return res.end("<h1>Redirect destination</h1>");
    }
    if (req.url === "/transient") {
      transientVisits++;
      res.statusCode = 403;
      return res.end(
        '<title>Antibot Challenge Page</title><script>setTimeout(()=>location.replace("/session/landing"),350)</script>',
      );
    }
    if (req.url === "/loading-document")
      return res.end(
        '<title>Checking your browser</title><body>Checking your browser<script>setTimeout(()=>{ document.title="Ready";document.body.textContent="Loaded data" },300)</script>',
      );
    if (req.url === "/spa-check")
      return res.end(
        '<title>Waiting</title><body>Waiting for results<script>setTimeout(()=>{ document.body.textContent="Подтвердите, что вы не робот" },300)</script>',
      );
    if (req.url === "/brief")
      return res.end(
        '<title>Verify you are human</title><body>Verify you are human<script>setTimeout(()=>{ document.title="Ready";document.body.textContent="OK" },160)</script>',
      );
    if (req.url === "/widget")
      return res.end(
        '<title>Form</title><iframe title="reCAPTCHA"></iframe><button onclick="this.textContent=123">Submit</button>',
      );
    if (req.url === "/docs/captcha")
      return res.end(
        '<title>CAPTCHA guide</title><body>CAPTCHA settings<iframe style="display:none" title="reCAPTCHA"></iframe>',
      );
    if (req.url === "/human")
      return res.end(
        '<title>Verify you are human</title><button onclick="this.textContent=123">I am human</button>',
      );
    if (req.url === "/limited") {
      res.statusCode = 429;
      return res.end("<title>Just a moment</title>");
    }
    if (req.url === "/pending")
      return res.end("<title>Проверяем ваш браузер</title>");
    if (req.url === "/delayed") {
      res.statusCode = 503;
      return res.end(
        '<script>setTimeout(()=>location.replace("/next"),250)</script>',
      );
    }
    if (req.url === "/restricted") {
      res.statusCode = 403;
      return res.end("<h1>Access denied</h1>");
    }
    res.setHeader("Set-Cookie", "fixture=yes; SameSite=Lax");
    res.end(`<!doctype html><meta charset="utf-8"><title>Shared tab fixture</title>
      <h1>${req.url === "/next" ? "Next page" : "Browser test panel"}</h1>
      <label for="message">Message</label>
      <input id="message"><button id="submit">Show message</button>
      <input type="password" aria-label="Private password">
      <button onmouseenter="document.querySelector('#result').textContent='Menu opened'">Preview</button>
      <select aria-label="Colour" onchange="document.querySelector('#result').textContent='Colour picked'"><option>Red</option><option>Blue</option><option disabled>Unavailable</option></select>
      <output id="result">Waiting</output>
      <a href="/next">Next page</a>
      <script>
        document.querySelector("#submit").onclick = () => {
          document.querySelector("#result").textContent =
            document.querySelector("#message").value + " shown";
        };
      </script>`);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const win = new BrowserWindow({ width: 900, height: 640, show: true });
  const panel = createBrowserPanel(win);
  const conversationId = randomUUID();
  const browserRunId = randomUUID();
  const run = (
    tool,
    args = {},
    grantId = shared.grantId,
    chat = conversationId,
    runId = browserRunId,
  ) =>
    panel.action({
      id: randomUUID(),
      conversation_id: chat,
      browser_run_id: runId,
      payload: { tool, args, grantId },
    });
  let shared;
  try {
    await win.loadURL(origin + "/chat");
    win.focus();
    shared = { grantId: panel.prepare(conversationId) };
    assert.deepEqual(await run("browser_tab_list"), {
      activeTabId: null,
      tabs: [],
      captchaEnabled: null,
    });
    await assert.rejects(
      run("browser_navigate", { url: origin }, "unshared"),
      /BROWSER_PANEL_CLOSED/,
    );
    await assert.rejects(
      run("browser_navigate", { url: origin }, shared.grantId, randomUUID()),
      /BROWSER_PANEL_CLOSED/,
    );
    await assert.rejects(
      run("browser_navigate", { url: "file:///etc/hosts" }),
      /BROWSER_URL_INVALID/,
    );
    let reveals = 0;
    const send = win.webContents.send.bind(win.webContents);
    win.webContents.send = (channel, ...args) => {
      if (channel === "desktop:browser:reveal") {
        assert.equal(args[0], conversationId);
        reveals++;
        const opened = panel.open(conversationId);
        panel.bounds(opened.id, { x: 440, y: 82, width: 440, height: 510 });
      }
      send(channel, ...args);
    };
    await run("browser_navigate", { url: origin + "/chat" });
    assert.equal(reveals, 1);
    const tab = panel.open(conversationId);
    assert.equal(tab.grantId, shared.grantId);
    assert.equal(chatNavigationHeaders.length, 2);
    const [chatHeaders, browserHeaders] = chatNavigationHeaders;
    const chatUserAgent = chatHeaders["user-agent"];
    const browserUserAgent = browserHeaders["user-agent"];
    assert.match(chatUserAgent, /RunozaBrowserFixture\/.*Electron\//);
    assert.match(
      browserUserAgent,
      /^Mozilla\/5\.0 \([^)]+\) AppleWebKit\/[\d.]+ \(KHTML, like Gecko\) Chrome\/[\d.]+ Safari\/[\d.]+$/,
    );
    assert.equal(
      browserUserAgent.match(/Chrome\/[\d.]+/)[0],
      chatUserAgent.match(/Chrome\/[\d.]+/)[0],
    );
    assert.equal(
      browserUserAgent.split(" AppleWebKit/")[0],
      chatUserAgent.split(" AppleWebKit/")[0],
    );
    assert.deepEqual(browserHeaders, {
      ...chatHeaders,
      "user-agent": browserUserAgent,
    });
    const page = await run("browser_navigate", { url: origin });
    assert.equal(page.title, "Shared tab fixture");
    const views = () =>
      win.contentView.children.filter(
        (child) =>
          child instanceof WebContentsView &&
          child.webContents !== win.webContents,
      );
    assert.equal(views().length, 1);
    const visible = views()[0];
    assert.ok(visible.getVisible());
    assert.equal(
      await visible.webContents.executeJavaScript("navigator.userAgent"),
      browserUserAgent,
    );
    assert.deepEqual(visible.getBounds(), {
      x: 440,
      y: 82,
      width: 440,
      height: 510,
    });
    assert.equal(visible.webContents.getURL(), origin + "/");
    const changedRoute = once(win.webContents, "did-navigate-in-page");
    await win.webContents.executeJavaScript(
      "history.replaceState(null, '', " +
        JSON.stringify("#/chats/" + conversationId) +
        ")",
    );
    await changedRoute;
    assert.equal(views()[0], visible);
    assert.equal(
      (await win.webContents.session.cookies.get({ name: "fixture" })).length,
      0,
    );
    await assert.rejects(
      panel.action({
        id: randomUUID(),
        conversation_id: conversationId,
        browser_run_id: browserRunId,
        payload: {
          tool: "browser_scoped",
          operation: "browser_snapshot",
          expectedOrigin: "https://other.example",
          args: {},
          grantId: shared.grantId,
        },
      }),
      /BROWSER_STALE_SNAPSHOT/,
    );
    let snapshot = await run("browser_snapshot");
    assert.match(snapshot.text, /Browser test panel/);
    assert.ok(
      !snapshot.elements.some((entry) => entry.name === "Private password"),
    );
    const preview = snapshot.elements.find((e) => e.name === "Preview");
    await run("browser_hover", {
      snapshot: snapshot.snapshot,
      ref: preview.ref,
    });
    snapshot = await run("browser_snapshot");
    assert.match(snapshot.text, /Menu opened/);
    const select = snapshot.elements.find((e) => e.name === "Colour");
    assert.deepEqual(select.options, ["Red", "Blue", "Unavailable"]);
    await assert.rejects(
      run("browser_select_option", {
        snapshot: snapshot.snapshot,
        ref: select.ref,
        label: "Unavailable",
      }),
      /BROWSER_ELEMENT_DISABLED/,
    );
    snapshot = await run("browser_snapshot");
    await run("browser_select_option", {
      snapshot: snapshot.snapshot,
      ref: select.ref,
      label: "Blue",
    });
    snapshot = await run("browser_snapshot");
    assert.equal(
      snapshot.elements.find((e) => e.name === "Colour").selected,
      "Blue",
    );
    assert.match(snapshot.text, /Colour picked/);
    const field = snapshot.elements.find((entry) => entry.name === "Message");
    await assert.rejects(
      run(
        "browser_fill",
        { snapshot: snapshot.snapshot, ref: field.ref, text: "Wrong run" },
        shared.grantId,
        conversationId,
        randomUUID(),
      ),
      /BROWSER_STALE_SNAPSHOT/,
    );
    await run("browser_fill", {
      snapshot: snapshot.snapshot,
      ref: field.ref,
      text: "One visible tab",
    });
    assert.equal(
      await visible.webContents.executeJavaScript(
        "document.querySelector('#message').value",
      ),
      "One visible tab",
    );
    await assert.rejects(
      run("browser_click", { snapshot: snapshot.snapshot, ref: field.ref }),
      /BROWSER_STALE_SNAPSHOT/,
    );
    snapshot = await run("browser_snapshot");
    win.blur();
    await run("browser_click", {
      snapshot: snapshot.snapshot,
      ref: snapshot.elements.find((entry) => entry.name === "Show message").ref,
    });
    await visible.webContents.executeJavaScript(
      "new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
    );
    assert.match((await run("browser_snapshot")).text, /One visible tab shown/);
    win.focus();
    const shot = await run("browser_screenshot");
    const image = nativeImage.createFromBuffer(
      Buffer.from(shot.jpeg, "base64"),
    );
    assert.equal(image.isEmpty(), false);
    assert.equal(shot.preview, undefined);
    assert.deepEqual(image.getSize(), {
      width: shot.width,
      height: shot.height,
    });
    if (process.env.RUNOZA_BROWSER_TEST_SCREENSHOT)
      writeFileSync(process.env.RUNOZA_BROWSER_TEST_SCREENSHOT, image.toPNG());
    // The address bar and history use the same WebContents as all agent jobs.
    await panel.userAction(tab.id, "navigate", origin + "/next");
    assert.equal(views()[0], visible);
    assert.match((await run("browser_snapshot")).text, /Next page/);
    const navigated = once(visible.webContents, "did-finish-load");
    await panel.userAction(tab.id, "back");
    await navigated;
    assert.match((await run("browser_snapshot")).text, /Browser test panel/);
    await assert.rejects(
      panel.openExternal(tab.id, "file:///etc/hosts"),
      /BROWSER_URL_INVALID/,
    );
    const final = await run("browser_navigate", { url: origin + "/transient" });
    assert.equal(final.httpStatus, 200);
    assert.equal(final.url, origin + "/session/landing");
    assert.equal(transientVisits, 1);
    assert.equal(views()[0], visible);
    assert.equal(
      (await run("browser_navigate", { url: origin + "/loading-document" }))
        .title,
      "Ready",
    );
    assert.equal(
      (await run("browser_navigate", { url: origin + "/limited" })).httpStatus,
      429,
    );
    for (const path of ["/brief", "/docs/captcha"])
      assert.equal(
        (await run("browser_navigate", { url: origin + path })).verification,
        undefined,
      );
    assert.throws(
      () => panel.setCaptcha(tab.id, randomUUID(), true),
      /BROWSER_INPUT_INVALID/,
    );
    await panel.userAction(tab.id, "navigate", origin + "/spa-check");
    const spa = await run("browser_wait", {
      condition: "text",
      value: "Results ready",
      timeoutMs: 3000,
    });
    assert.equal(spa.matched, false);
    assert.equal(spa.verification, "manual");
    const original = panel.open(conversationId).activeTabId;
    panel.setCaptcha(tab.id, original, true);
    assert.deepEqual(panel.prepare(conversationId, true), {
      grantId: tab.grantId,
      captchaEnabled: true,
    });
    const other = await run("browser_tab_open", { url: origin + "/widget" });
    assert.equal(other.verification, "manual");
    assert.equal(other.captchaEnabled, null);
    panel.setCaptcha(tab.id, other.activeTabId, false);
    const widget = await run("browser_snapshot");
    assert.equal(widget.captchaEnabled, false);
    assert.match(widget.text, /Submit/);
    await run("browser_tab_close", { tabId: other.activeTabId });
    const manual = await run("browser_navigate", { url: origin + "/human" });
    assert.equal(manual.captchaEnabled, true);
    assert.equal(manual.verification, "manual");
    assert.match((await run("browser_snapshot")).text, /I am human/);
    const handoff = await run("browser_wait", { condition: "load" });
    assert.equal(handoff.matched, false);
    assert.equal(handoff.verification, "manual");
    await panel.userAction(tab.id, "navigate", origin + "/pending");
    const pending = await run("browser_wait", {
      condition: "load",
      timeoutMs: 300,
    });
    assert.equal(pending.verification, "pending");
    assert.equal(pending.matched, false);
    const denied = await run("browser_navigate", {
      url: origin + "/restricted",
    });
    assert.equal(denied.httpStatus, 403);
    const restricted = await run("browser_snapshot");
    assert.equal(restricted.httpStatus, 403);
    assert.equal(restricted.verification, undefined);
    assert.match(restricted.text, /Access denied/);
    await panel.userAction(tab.id, "navigate", origin + "/next");
    assert.equal((await run("browser_snapshot")).httpStatus, 200);
    const redirected = await run("browser_navigate", {
      url: origin + "/session/start",
    });
    assert.equal(redirected.url, origin + "/session/landing");
    assert.equal(redirected.httpStatus, 200);
    assert.deepEqual(navigationRequest, {
      method: "GET",
      userAgent: browserUserAgent,
      hasCookie: true,
    });
    const previous = await run("browser_snapshot");
    const opened = await run("browser_tab_open", { url: origin + "/delayed" });
    assert.equal(
      opened.tabs.find((t) => t.id === opened.activeTabId).url,
      origin + "/next",
    );
    const firstId = tab.activeTabId;
    const secondId = opened.activeTabId;
    assert.notEqual(firstId, secondId);
    assert.equal(opened.tabs.length, 2);
    assert.equal(views().length, 2);
    assert.deepEqual(
      views().map((view) => view.getVisible()),
      [false, true],
    );
    assert.match((await run("browser_snapshot")).text, /Next page/);
    await run("browser_navigate", { url: origin });
    assert.equal(
      (await run("browser_history", { command: "back" })).url,
      origin + "/next",
    );
    const selectReviewed = (expectedTabUrl) =>
      panel.action({
        id: randomUUID(),
        conversation_id: conversationId,
        browser_run_id: browserRunId,
        payload: {
          tool: "browser_scoped",
          operation: "browser_tab_select",
          expectedTabUrl,
          args: { tabId: firstId },
          grantId: shared.grantId,
        },
      });
    const firstUrl = opened.tabs.find((t) => t.id === firstId).url;
    await assert.rejects(
      selectReviewed("file:///wrong"),
      /BROWSER_INPUT_INVALID/,
    );
    await assert.rejects(
      selectReviewed(firstUrl + "?changed=1"),
      /BROWSER_STALE_SNAPSHOT/,
    );
    assert.equal((await run("browser_tab_list")).activeTabId, secondId);
    await selectReviewed(firstUrl);
    assert.deepEqual(
      views().map((view) => view.getVisible()),
      [true, false],
    );
    await assert.rejects(
      run("browser_click", { snapshot: previous.snapshot, ref: 1 }),
      /BROWSER_STALE_SNAPSHOT/,
    );
    assert.match((await run("browser_snapshot")).text, /Redirect destination/);
    panel.tabAction(tab.id, "select", secondId);
    assert.equal((await run("browser_tab_list")).activeTabId, secondId);
    const secondClosed = once(views()[1].webContents, "destroyed");
    const afterClose = await run("browser_tab_close", { tabId: secondId });
    await secondClosed;
    assert.equal(afterClose.activeTabId, firstId);
    assert.equal(views()[0], visible);
    assert.ok(visible.getVisible());
    const element = (snapshot, name) => {
      const match = snapshot.elements.find((entry) => entry.name === name);
      assert.ok(match, name);
      return { snapshot: snapshot.snapshot, ref: match.ref };
    };
    const observe = () => run("browser_snapshot");
    const openFixture = (path) =>
      run("browser_navigate", { url: origin + path });
    const wait = (condition, value, timeoutMs) =>
      run("browser_wait", { condition, value, timeoutMs });

    await openFixture("/qa-search");
    await run("browser_fill", {
      ...element(await observe(), "Search query"),
      text: "Atlas",
    });
    await run("browser_press", {
      ...element(await observe(), "Search query"),
      key: "Enter",
    });
    const loaded = await wait("control", "Open archive record");
    assert.equal(loaded.matched, true);
    assert.match(loaded.url, /[?]query=Atlas$/);
    assert.match(loaded.text, /Archive result for Atlas: 42 entries/);
    await run("browser_click", element(loaded, "Open archive record"));
    assert.match((await wait("text", "Record opened")).text, /Record opened/);
    assert.equal((await wait("url", "query=Atlas")).matched, true);
    assert.equal((await wait("load")).readyState, "complete");
    const timedOut = await wait("text", "Unreachable marker", 250);
    assert.equal(timedOut.matched, false);
    assert.equal(timedOut.reason, "timeout");
    assert.match(timedOut.text, /Record opened/);

    await openFixture("/qa-loading");
    await run("browser_click", element(await observe(), "Start loading"));
    assert.match(
      (await wait("text-gone", "Fetching archive records")).text,
      /Archive ready/,
    );

    await openFixture("/qa-many-controls");
    const crowded = await wait("control", "Open the last record");
    assert.equal(crowded.elements.length, 100);
    await run("browser_click", element(crowded, "Open the last record"));
    assert.match((await wait("text", "Record opened")).text, /Record opened/);

    await openFixture("/qa-keyboard");
    await run("browser_fill", {
      ...element(await observe(), "Note body"),
      text: "Проверка 😀",
    });
    await run("browser_press", {
      ...element(await observe(), "Note body"),
      key: "Control+Enter",
    });
    assert.match((await wait("text", "Note checked")).text, /Проверка 😀/);

    await openFixture("/qa-scroll");
    await run("browser_scroll", {
      ...element(await observe(), "Catalog results"),
      direction: "down",
      pixels: 500,
    });
    assert.match(
      (await wait("text", "Catalog page loaded")).text,
      /62 records/,
    );

    for (const [path, fromName, toName, outcome] of [
      ["/qa-board", "Atlas card", "Reviewed column", "Atlas moved to Reviewed"],
      [
        "/qa-pointer",
        "Pointer handle",
        "Gesture destination",
        "Pointer gesture completed",
      ],
    ]) {
      await openFixture(path);
      const current = await observe();
      const { snapshot, ref: fromRef } = element(current, fromName);
      const { ref: toRef } = element(current, toName);
      await run("browser_drag", { snapshot, fromRef, toRef });
      try {
        assert.match((await wait("text", outcome)).text, new RegExp(outcome));
      } catch (error) {
        throw new Error(path + ": " + (await observe()).text, { cause: error });
      }
    }

    await openFixture("/restricted");
    const deniedWait = await wait("text", "Unreachable marker");
    assert.equal(deniedWait.matched, false);
    assert.equal(deniedWait.httpStatus, 403);
    panel.bounds(tab.id, null);
    assert.equal(visible.getVisible(), false);
    await assert.rejects(run("browser_snapshot"), /BROWSER_PANEL_HIDDEN/);
    panel.bounds(tab.id, { x: 550, y: 90, width: 300, height: 490 });
    assert.equal(views()[0], visible);
    assert.ok(visible.getVisible());
    assert.equal(visible.getBounds().width, 300);
    panel.shared(tab.id, false);
    await assert.rejects(run("browser_snapshot"), /BROWSER_PANEL_CLOSED/);
    const contents = visible.webContents;
    const closed = once(contents, "destroyed");
    panel.close(tab.id);
    assert.equal(views().length, 0);
    await closed;
    assert.equal(contents.isDestroyed(), true);
    panel.open(conversationId);
    assert.equal(views().length, 1);
    await win.loadURL(origin + "/chat");
    assert.equal(views().length, 0);
    console.log(
      "Electron: tabs, history, redirects, stale refs, SPA waits, keyboard, scrolling, dragging, screenshots and revocation passed",
    );
  } finally {
    panel.close();
    if (!win.isDestroyed()) win.destroy();
    server.close();
    await delay(50);
  }
}
app
  .whenReady()
  .then(main)
  .then(
    () => app.quit(),
    (error) => {
      console.error(error);
      app.exit(1);
    },
  );
setTimeout(() => {
  console.error("Browser test timed out");
  app.exit(1);
}, 40_000).unref();
