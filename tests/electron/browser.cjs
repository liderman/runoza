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

const profile = mkdtempSync(join(tmpdir(), "runoza-browser-test-"));
app.setPath("userData", profile);
app.enableSandbox();
app.on("window-all-closed", () => {});
app.on("quit", () => {
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  } catch {}
});

async function main() {
  const server = createServer((req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    if (req.url === "/chat") return res.end("<h1>Runóza test chat</h1>");
    res.setHeader("Set-Cookie", "fixture=yes; SameSite=Lax");
    res.end(`<!doctype html><meta charset="utf-8"><title>Shared tab fixture</title>
      <h1>${req.url === "/next" ? "Next page" : "Browser test panel"}</h1>
      <label for="message">Message</label>
      <input id="message"><button id="submit">Show message</button>
      <input type="password" aria-label="Private password">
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
  ) =>
    panel.action({
      id: randomUUID(),
      conversation_id: chat,
      browser_run_id: browserRunId,
      payload: { tool, args, grantId },
    });
  let shared;
  try {
    await win.loadURL(origin + "/chat");
    win.focus();
    const tab = panel.open(conversationId);
    panel.bounds(tab.id, { x: 440, y: 82, width: 440, height: 510 });
    await assert.rejects(
      run("browser_navigate", { url: origin }, "unshared"),
      /BROWSER_PANEL_CLOSED/,
    );
    shared = panel.shared(tab.id, true);
    await assert.rejects(
      run("browser_navigate", { url: origin }, shared.grantId, randomUUID()),
      /BROWSER_PANEL_CLOSED/,
    );
    await assert.rejects(
      run("browser_navigate", { url: "file:///etc/hosts" }),
      /BROWSER_URL_INVALID/,
    );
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
    assert.deepEqual(visible.getBounds(), {
      x: 440,
      y: 82,
      width: 440,
      height: 510,
    });
    assert.equal(visible.webContents.getURL(), origin + "/");
    const changedRoute = once(win.webContents, "did-navigate-in-page");
    await win.webContents.executeJavaScript(
      "history.replaceState(null, '', '#/chats/browser-test')",
    );
    await changedRoute;
    assert.equal(views()[0], visible);
    assert.equal(
      (await win.webContents.session.cookies.get({ name: "fixture" })).length,
      0,
    );
    let snapshot = await run("browser_snapshot");
    assert.match(snapshot.text, /Browser test panel/);
    assert.ok(
      !snapshot.elements.some((entry) => entry.name === "Private password"),
    );
    const field = snapshot.elements.find((entry) => entry.name === "Message");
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
    assert.ok(shot.preview.length <= 16000);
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
      "Electron: one visible tab, navigate, snapshot, fill, click, capture, history, bounds and revocation passed",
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
