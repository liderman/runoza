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
  let computer, access, lastJob;
  const emit = (value) => process.stdout.write(JSON.stringify(value) + "\n");
  emit({ origin });
  try {
    for await (const line of createInterface({ input: process.stdin })) {
      const message = JSON.parse(line);
      const { id } = message;
      if (message.command === "stop") break;
      if (message.command === "prepare") {
        if (message.native && !message.viewOnly) lastJob = undefined;
        if (message.native && !computer) {
          const {
            createComputer,
            nativeDriver,
          } = require("../../apps/desktop/src/computer.cjs");
          const { globalShortcut, powerMonitor } = require("electron");
          await win.loadURL(origin + "/chat#/chats/" + message.conversationId);
          computer = createComputer(
            win,
            {
              powerMonitor,
              globalShortcut,
              systemPreferences: { isTrustedAccessibilityClient: () => true },
            },
            (_, onExit) =>
              nativeDriver(
                message.onDemand ? "consent" : "ipc",
                onExit,
                require("node:path").resolve("work/computer/fixture"),
              ),
          );
          if (message.onDemand)
            access = computer.prepare(message.conversationId, "ru");
          else {
            const { grant, control } = await computer.start(
              message.conversationId,
              "ru",
            );
            access = { grant, control };
          }
        } else if (message.native && computer) {
          const shared = computer.state(message.conversationId);
          if (shared) access = { grant: shared.grant, control: shared.control };
        }
        emit({
          id,
          result: panel.prepare(message.conversationId),
          computer: access,
        });
      } else if (message.command === "observe") {
        if (computer) {
          if (!lastJob) {
            emit({ id, result: "No computer actions" });
            continue;
          }
          const observation = await computer
            .action({
              ...lastJob,
              id: message.id,
              payload: {
                ...lastJob.payload,
                tool: "computer_snapshot",
                args: {},
              },
            })
            .catch((error) => ({ error: String(error.message) }));
          const elements = observation?.elements;
          if (!Array.isArray(elements)) {
            emit({
              id,
              error: observation?.error ?? "COMPUTER_OBSERVATION_UNAVAILABLE",
              result: "Observation unavailable",
            });
            continue;
          }
          if (process.env.RUNOZA_EVAL_LEDGER === "1") {
            const values = ["North", "South", "Example", "Reserve"].map(
              (name) => {
                const row = elements.find(
                  (e) => e.placeholder === name || e.title === name,
                );
                return row?.fill ? row.value : Number(row?.value);
              },
            );
            emit({ id, result: values.join("|") });
            continue;
          }
          const field = elements.find((e) => e.fill);
          const toggle = elements.find((e) => e.title === "Example");
          emit({ id, result: field.value + "|" + Number(toggle.value) });
          continue;
        }
        const view = win.contentView.children.find(
          (entry) =>
            entry instanceof WebContentsView &&
            entry.webContents !== win.webContents &&
            entry.getVisible(),
        );
        emit({
          id,
          tabs: win.contentView.children
            .filter(
              (entry) =>
                entry instanceof WebContentsView &&
                entry.webContents !== win.webContents,
            )
            .map((entry) => {
              const url = entry.webContents.getURL();
              return url && new URL(url).origin === origin
                ? new URL(url).pathname
                : null;
            }),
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
          if (computer) {
            if (
              ![
                "computer_request_access",
                "computer_focus",
                "computer_windows",
                "computer_select",
                "computer_snapshot",
                "computer_read",
                "computer_find",
                "computer_focus_element",
                "computer_action",
                "computer_wait",
                "computer_click",
                "computer_fill",
              ].includes(job.payload.tool)
            )
              throw Error("FIXTURE_TOOL_DENIED");
            lastJob = job;
            emit({ id, result: await computer.action(job) });
          } else emit({ id, result: await panel.action(job) });
        } catch (error) {
          emit({ id, error: String(error.message) });
        }
      } else throw Error("Unknown evaluation command");
    }
  } finally {
    computer?.close();
    panel.close();
    server.close();
    win.destroy();
    app.quit();
  }
})().catch((error) => {
  console.error(error);
  app.exit(1);
});
