const { createServer } = require("node:http");
const { createInterface } = require("node:readline");
const { once } = require("node:events");
const { app, BrowserWindow, WebContentsView } = require("electron");
const { createBrowserPanel } = require("../../apps/desktop/src/browser.cjs");
const { browserScenario } = require("./browser-scenarios.cjs");

app.setPath("userData", process.env.RUNOZA_BROWSER_EVAL_PROFILE);
app.enableSandbox();

(async () => {
  await app.whenReady();
  const server = createServer((request, response) => {
    if (browserScenario(request, response)) return;
    if (request.url === "/chat")
      return response.end("<h1>Browser evaluation</h1>");
    response.writeHead(404).end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const win = new BrowserWindow({ width: 900, height: 650 });
  await win.loadURL(origin + "/chat");
  win.focus();
  const panel = createBrowserPanel(win);
  const send = win.webContents.send.bind(win.webContents);
  win.webContents.send = (channel, ...args) => {
    if (channel === "desktop:browser:reveal") {
      const current = panel.open(args[0]);
      panel.bounds(current.id, { x: 420, y: 80, width: 470, height: 550 });
    }
    send(channel, ...args);
  };
  const emit = (value) => process.stdout.write(JSON.stringify(value) + "\n");
  emit({ origin });
  try {
    for await (const line of createInterface({ input: process.stdin })) {
      const message = JSON.parse(line);
      const { id } = message;
      if (message.command === "stop") break;
      if (message.command === "prepare") {
        emit({ id, result: panel.prepare(message.conversationId) });
      } else if (message.command === "observe") {
        const view = win.contentView.children.find(
          (entry) =>
            entry instanceof WebContentsView &&
            entry.webContents !== win.webContents &&
            entry.getVisible(),
        );
        emit({
          id,
          result:
            view && new URL(view.webContents.getURL()).origin === origin
              ? await view.webContents.executeJavaScript(
                  'document.querySelector("#result")?.textContent ?? ""',
                )
              : "",
        });
      } else if (message.command === "action") {
        const job = message.job;
        try {
          if (
            job.payload.args?.url &&
            new URL(job.payload.args.url).origin !== origin
          )
            throw Error("BROWSER_URL_INVALID");
          emit({ id, result: await panel.action(job) });
        } catch (error) {
          emit({ id, error: String(error.message) });
        }
      } else throw Error("Unknown evaluation command");
    }
  } finally {
    panel.close();
    server.close();
    win.destroy();
    app.quit();
  }
})().catch((error) => {
  console.error(error);
  app.exit(1);
});
