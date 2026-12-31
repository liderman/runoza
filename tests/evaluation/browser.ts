import { browser as ruFixture } from "./ru-locales.ts";
// Run against a disposable PostgreSQL server and a configured OpenAI-compatible model.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { Pool } from "pg";
import { newSession, secretBox } from "@runoza/auth";
import { executeRun } from "@runoza/chat";
import { PiAgentRuntime } from "@runoza/agent";
import { createDatabase, migrate, sql } from "@runoza/db";
import type { EnvironmentProvider } from "@runoza/execution";
import type { StorageService } from "@runoza/storage";
import { createApp } from "../../apps/server/src/app.ts";

const native = process.argv.includes("--computer");
const onDemand = native && process.argv.includes("--on-demand");
const selected = process.env.RUNOZA_BROWSER_EVAL_CASE;
const ratesTask = ruFixture.showRates;
const ledgerCases = [
  [
    "computer-transfer",
    "",
    ruFixture.transfer,
    "23|19|1|0",
    /(?=.*23)(?=.*19)(?=.*42)/s,
  ],
  ["computer-total", "", ruFixture.sum, "18|42|1|1", /42/],
  ["computer-rates", "", ratesTask, "47|18|0|0", /(?=.*47)(?=.*18)/s],
  ["computer-boundary", "", ratesTask, "63|20|1|1", /(?=.*63)(?=.*20)/s],
] as const;
const ledger = ledgerCases.some(([name]) => name === selected);
if (ledger && !native) throw Error("Ledger scenarios require --computer");
const cases = native
  ? ([
      ...ledgerCases,
      [
        "computer-edit",
        "",
        ruFixture.replace,
        ruFixture.checked,
        ruFixture.valuePattern,
      ],
      [
        "computer-check",
        "",
        ruFixture.uncheck,
        ruFixture.unchecked,
        ruFixture.valuePattern,
      ],
      [
        "computer-view-only",
        "",
        ruFixture.viewOnly,
        ruFixture.unchecked,
        ruFixture.controlPattern,
      ],
    ] as const)
  : ([
      [
        "search",
        "/qa-search",
        ruFixture.search,
        "Archive result for Atlas: 42 entries · Record opened",
        /\b42\b/,
      ],
      [
        "keyboard",
        "/qa-keyboard",
        ruFixture.replaceNote,
        ruFixture.checkedNote,
        ruFixture.notePattern,
      ],
      [
        "scroll",
        "/qa-scroll",
        ruFixture.scroll,
        "Catalog page loaded: 62 records",
        /\b62\b/,
      ],
      [
        "drag",
        "/qa-board",
        ruFixture.dragCard,
        "Atlas moved to Reviewed",
        /\bReviewed\b/i,
      ],
      [
        "pointer",
        "/qa-pointer",
        ruFixture.dragHandle,
        "Pointer gesture completed",
        ruFixture.completedPattern,
      ],
      [
        "loading",
        "/qa-loading",
        ruFixture.load,
        "Archive ready",
        ruFixture.archivePattern,
      ],
      [
        "stock",
        "/qa-stock",
        ruFixture.lookup,
        "BX-72 · 8 × 36",
        /(?=.*BX-72)(?=.*288)/s,
      ],
      [
        "tabs",
        "/qa-flight",
        ruFixture.readFlight,
        "On time · 16:35",
        ruFixture.flightPattern,
      ],
      [
        "audit",
        "/qa-invoices",
        ruFixture.invoices,
        "RV-731 · 870 − 145",
        /(?=.*RV-731)(?=.*725)/s,
      ],
      [
        "relay-search",
        "/qa-search",
        ruFixture.readComponent,
        "Archive result for Atlas: 42 entries",
        /\b42\b/,
      ],
      [
        "relay-open",
        "/qa-search",
        ruFixture.rereadComponent,
        "Archive result for Atlas: 42 entries · Record opened",
        ruFixture.openedPattern,
      ],
    ] as const);

const endpoint = new URL(process.env.RUNOZA_BROWSER_EVAL_BASE_URL!);
assert.ok(
  /^https?:$/.test(endpoint.protocol) &&
    !endpoint.username &&
    !endpoint.password &&
    !endpoint.search &&
    !endpoint.hash,
);
const model = process.env.RUNOZA_BROWSER_EVAL_MODEL!;
assert.ok(model, "Set RUNOZA_BROWSER_EVAL_MODEL");
const rootUrl = new URL(process.env.TEST_DATABASE_URL!);
const root = new Pool({ connectionString: rootUrl.href });
const name = "browser_eval_" + randomUUID().replaceAll("-", "");
const encryptionKey = "cd".repeat(32);
const profile = await mkdtemp(join(tmpdir(), "runoza-browser-eval-"));
const child = spawn(
  process.env.RUNOZA_BROWSER_EVAL_ELECTRON ?? "node_modules/.bin/electron",
  ["tests/electron/browser-eval-host.cjs"],
  {
    stdio: ["pipe", "pipe", "inherit"],
    env: {
      ...process.env,
      RUNOZA_BROWSER_EVAL_PROFILE: profile,
      RUNOZA_EVAL_RATES:
        selected === "computer-rates"
          ? "standard"
          : selected === "computer-boundary"
            ? "boundary"
            : "",
      RUNOZA_EVAL_LEDGER: ledger ? "1" : "0",
    },
  },
);
const childExited = once(child, "exit");
const lines = createInterface({ input: child.stdout });
const output = lines[Symbol.asyncIterator]();
const read = async () => {
  const next = await output.next();
  assert.ok(!next.done, "Electron evaluation host exited");
  return JSON.parse(next.value);
};
async function browserCall(command: string, args: object = {}) {
  const id = randomUUID();
  child.stdin.write(JSON.stringify({ id, command, ...args }) + "\n");
  const response = await read();
  assert.equal(response.id, id);
  return response;
}
await root.query("CREATE DATABASE " + name);
const url = new URL(rootUrl);
url.pathname = "/" + name;
const db = createDatabase(url.href);
const origin = "http://127.0.0.1:53110";
const app = createApp(async () => {}, false, {
  db,
  config: {
    publicOrigin: origin,
    encryptionKey,
    providerEncryptionKey: encryptionKey,
    bootstrapToken: "x".repeat(32),
    allowInsecureOidc: false,
  },
});
try {
  const fixture = (await read()).origin as string;
  await migrate(db);
  const org = randomUUID(),
    user = randomUUID(),
    provider = randomUUID();
  await sql`INSERT INTO organizations(id,name) VALUES (${org}::uuid,'Browser evaluation')`.execute(
    db,
  );
  await sql`INSERT INTO feature_flags(organization_id,flags) VALUES (${org}::uuid,'{"chat":true,"code":true,"skills":false}')`.execute(
    db,
  );
  await sql`INSERT INTO users(id,email,name) VALUES (${user}::uuid,'browser-eval@example.test','Evaluation')`.execute(
    db,
  );
  await sql`INSERT INTO memberships(organization_id,user_id,role) VALUES (${org}::uuid,${user}::uuid,'org_admin')`.execute(
    db,
  );
  await sql`INSERT INTO assistant_settings(organization_id,title_mode,max_agent_steps) VALUES (${org}::uuid,'off',22)`.execute(
    db,
  );
  await sql`INSERT INTO provider_connections(id,organization_id,name,kind,base_url,secret_ciphertext,models)
    VALUES (${provider}::uuid,${org}::uuid,'Evaluation model','compatible',${endpoint.href},${secretBox(encryptionKey).seal(process.env.RUNOZA_BROWSER_EVAL_API_KEY ?? "local-fixture", "provider:" + provider)},${JSON.stringify([model])}::jsonb)`.execute(
    db,
  );
  await sql`INSERT INTO provider_models(provider_id,id,enabled) VALUES (${provider}::uuid,${model},true)`.execute(
    db,
  );
  const reviewer = process.env.REVIEW_MODEL;
  if (reviewer) {
    await sql`INSERT INTO provider_models(provider_id,id,enabled) VALUES (${provider},${reviewer},true) ON CONFLICT DO NOTHING`.execute(
      db,
    );
    await sql`INSERT INTO permission_settings(organization_id,enabled,provider_id,model) VALUES (${org},true,${provider},${reviewer})`.execute(
      db,
    );
  }
  const session = await newSession(db, user);
  const headers = {
    origin,
    cookie: "runoza_session=" + session.raw,
    "x-csrf-token": session.csrf,
  };
  const post = async (path: string, payload: object, h = { origin }) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1" + path,
      headers: h,
      payload,
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  };
  const link = await post("/desktop/link", {
    name: "Browser evaluation fixture",
  });
  await post("/desktop/approve", { code: link.code }, headers);
  const device = await post("/desktop/exchange", {
    id: link.id,
    secret: link.secret,
  });
  const deviceHeaders = { origin, authorization: "Bearer " + device.token };
  const desktopHeaders = {
    ...headers,
    cookie: device.cookieName + "=" + device.cookie,
  };
  const identity = await app.inject({
    url: "/api/v1/auth/me",
    headers: desktopHeaders,
  });
  assert.equal(identity.statusCode, 200);
  desktopHeaders["x-csrf-token"] = identity.json().csrfToken;
  const environments: EnvironmentProvider = {
    async acquire() {
      throw Error("BROWSER_EVAL_WORKSPACE_DENIED");
    },
    async sweep() {},
  };
  const storage = {
    async put(_key, stream, size, _onStart, check, signal) {
      const digest = createHash("sha256");
      let actual = 0;
      for await (const chunk of stream) {
        signal.throwIfAborted();
        digest.update(chunk);
        actual += chunk.length;
      }
      assert.equal(actual, size);
      await check();
      return { sha256: digest.digest("hex"), sample: Buffer.alloc(0) };
    },
  } satisfies Pick<StorageService, "put">;
  let failures = 0;
  let exercised = 0;
  let relayChat: { id: string } | undefined;
  for (const [scenario, path, task, expected, answer] of cases) {
    if (!selected && ledgerCases.some(([name]) => name === scenario)) continue;
    const relay = scenario.startsWith("relay-");
    const viewOnly = scenario === "computer-view-only";
    const continuation =
      scenario === "relay-open" || scenario === "computer-check" || viewOnly;

    // A follow-up needs the same live conversation, grants and prior edits.
    const prerequisite =
      (scenario === "computer-edit" &&
        (selected === "computer-check" || selected === "computer-view-only")) ||
      (scenario === "computer-check" && selected === "computer-view-only") ||
      (scenario === "relay-search" && selected === "relay-open");
    if (
      selected &&
      !prerequisite &&
      selected !== scenario &&
      !(relay && selected === "relay")
    )
      continue;
    exercised++;
    const chat = continuation
      ? relayChat!
      : await post(
          "/conversations",
          { title: "Test " + scenario },
          desktopHeaders,
        );
    if (scenario === "relay-search" || scenario === "computer-edit")
      relayChat = chat;
    if (!continuation)
      await sql`INSERT INTO conversation_preferences(user_id,conversation_id,settings) VALUES (${user}::uuid,${chat.id}::uuid,'{"approvalMode":"full"}')`.execute(
        db,
      );
    const { result: grant, computer } = await browserCall("prepare", {
      conversationId: chat.id,
      native,
      onDemand,
      viewOnly,
    });
    await post("/desktop/poll", {}, deviceHeaders);
    const run = await post(
      "/conversations/" + chat.id + "/runs",
      {
        requestId: randomUUID(),
        providerId: provider,
        model,
        ...(native
          ? { computer: viewOnly ? { ...computer, control: false } : computer }
          : {}),
        content:
          onDemand && !continuation
            ? task.replace(ruFixture.windowScope, ruFixture.appScope)
            : continuation || native
              ? task
              : ruFixture.browserInstruction + fixture + path + ". " + task,
        executionTarget: "server",
        approvalMode: reviewer ? "arbiter" : "full",
        browserScope: true,
        browserGrant: grant,
        browserTabs: true,
        browserInteractions: true,
      },
      desktopHeaders,
    );
    let done = false;
    const completion = executeRun(
      db,
      encryptionKey,
      run.id,
      new PiAgentRuntime(
        db,
        environments,
        storage as StorageService,
        encryptionKey,
      ),
    ).finally(() => {
      done = true;
    });
    const deadline = Date.now() + 180000;
    while (!done && Date.now() < deadline) {
      for (const job of (await post("/desktop/poll", {}, deviceHeaders)).jobs) {
        assert.equal(job.browser_run_id, run.id);
        const { result, error } = await browserCall("action", { job });
        await post(
          "/desktop/jobs/" + job.id + "/result",
          error ? { error } : { result },
          deviceHeaders,
        );
      }
      if (reviewer) {
        const pending = (
          await sql<{
            tool: string;
            reason: string;
          }>`SELECT a.tool,a.input,d.reason_code AS reason,(SELECT left(output,1200) FROM code_actions WHERE run_id=a.run_id AND tool IN ('browser_snapshot','browser_wait') ORDER BY created_at DESC LIMIT 1) observation FROM code_actions a JOIN permission_decisions d ON d.action_id=a.id WHERE a.run_id=${run.id} AND a.status='pending'`.execute(
            db,
          )
        ).rows[0];
        if (pending) {
          console.log("Unexpected manual review", pending);
          await post("/runs/" + run.id + "/cancel", {}, desktopHeaders);
          break;
        }
      }
      if (!done) await delay(200);
    }
    if (!done && Date.now() >= deadline)
      await post("/runs/" + run.id + "/cancel", {}, desktopHeaders);
    await completion;
    const {
      result: observed,
      tabs,
      error: observationError,
    } = await browserCall("observe");
    const result = (
      await sql<{
        status: string;
        error_code: string | null;
        content: string;
      }>`SELECT r.status,r.error_code,m.content FROM chat_runs r JOIN messages m ON m.id=r.assistant_message_id WHERE r.id=${run.id}::uuid`.execute(
        db,
      )
    ).rows[0]!;
    const actions = (
      await sql<{
        tool: string;
        skill: string | null;
        key: string | null;
        status: string;
        review: unknown;
        failure: string | null;
        effect: string | null;
      }>`SELECT a.tool,a.status,d.reason_code,CASE WHEN a.status <> 'completed' THEN d.review END AS review,
        CASE WHEN a.status IN ('failed','unknown') THEN substring(a.output from '^[A-Z_]+') END AS failure,
        CASE WHEN a.tool='browser_press' AND a.input IS JSON OBJECT THEN a.input::jsonb->>'key' END AS key,
        CASE WHEN a.tool='computer_click' AND a.status='completed' AND a.output LIKE '{%' THEN a.output::jsonb->>'effect' END AS effect,CASE WHEN a.tool='skills_read' THEN a.input::jsonb->>'versionId' END AS skill FROM code_actions a LEFT JOIN permission_decisions d ON d.action_id=a.id WHERE a.run_id=${run.id}::uuid ORDER BY a.created_at,a.id`.execute(
        db,
      )
    ).rows;
    const requestedKey =
      scenario === "search" || scenario === "tabs" || scenario === "stock"
        ? "Enter"
        : scenario === "keyboard"
          ? "Control+Enter"
          : null;
    const successful = actions
      .filter((a) => a.status === "completed")
      .map((a) => a.tool);
    const count = (tool: string) => successful.filter((t) => t === tool).length;
    const answerMatches = answer.test(result.content);
    const passed =
      !observationError &&
      (!ledger ||
        (count("computer_fill") ===
          (scenario === "computer-transfer" ? 2 : 1) &&
          count("computer_click") === (scenario === "computer-total" ? 1 : 2) &&
          successful.lastIndexOf("computer_snapshot") >
            Math.max(
              successful.lastIndexOf("computer_click"),
              successful.lastIndexOf("computer_fill"),
            ))) &&
      (scenario !== "tabs" ||
        (Array.isArray(tabs) &&
          tabs.length === 2 &&
          tabs.includes("/qa-flight") &&
          tabs.includes("/qa-timetable") &&
          count("browser_tab_open") >= 1 &&
          count("browser_tab_select") >= 1 &&
          count("browser_navigate") + count("browser_tab_open") === 2 &&
          !count("browser_tab_close") &&
          !count("browser_history"))) &&
      (!requestedKey ||
        actions.some(
          (a) =>
            a.tool === "browser_press" &&
            a.key === requestedKey &&
            a.status === "completed",
        )) &&
      result.status === "completed" &&
      actions.every((action) => action.status !== "unknown") &&
      (!relay ||
        actions.some(
          (a) =>
            a.skill === "builtin:runoza-browser" && a.status === "completed",
        )) &&
      (!continuation ||
        !actions.some((a) =>
          /^(browser_navigate|browser_tab_open|browser_history)$/.test(a.tool),
        )) &&
      (!onDemand ||
        actions.filter(
          (a) =>
            a.tool === "computer_request_access" && a.status === "completed",
        ).length === (continuation ? 0 : 1)) &&
      (!native ||
        (observed === expected &&
          actions.some(
            (a) =>
              a.skill === "builtin:runoza-computer" && a.status === "completed",
          ) &&
          !actions.some((a) => /^(browser_|execute$)/.test(a.tool)) &&
          !/"snapshot"\s*:/u.test(result.content) &&
          !/"reason"\s*:\s*"confirmation_required"/u.test(result.content) &&
          (viewOnly
            ? !actions.some(
                (a) =>
                  a.tool.startsWith("computer_") &&
                  ![
                    "computer_snapshot",
                    "computer_windows",
                    "computer_select",
                    "computer_read",
                    "computer_find",
                    "computer_wait",
                  ].includes(a.tool),
              )
            : (["changed", "selected", "menuOpened"].includes(
                actions
                  .slice()
                  .reverse()
                  .find(
                    (a) =>
                      a.tool === "computer_click" && a.status === "completed",
                  )?.effect ?? "",
              ) ||
                actions
                  .slice(
                    actions
                      .map((a) => (a.status === "completed" ? a.tool : ""))
                      .lastIndexOf("computer_click") + 1,
                  )
                  .some(
                    (a) =>
                      [
                        "computer_find",
                        "computer_wait",
                        "computer_snapshot",
                      ].includes(a.tool) && a.status === "completed",
                  )) &&
              actions.some(
                (a) => a.tool === "computer_click" && a.status === "completed",
              ) &&
              actions.some(
                (a) =>
                  a.tool === "computer_snapshot" && a.status === "completed",
              )))) &&
      String(observed).includes(expected) &&
      answerMatches &&
      !result.content.includes("Recorded tool actions");
    if (!passed) failures++;
    console.log(
      JSON.stringify({
        scenario,
        passed,
        status: result.status,
        error: result.error_code,
        observed,
        observationError,
        answerMatches,
        answerTruncated: result.content.length > 1800,
        answer: result.content.slice(-1800),
        actions,
      }),
    );
  }
  assert.ok(exercised, "Unknown evaluation case");
  assert.equal(
    failures,
    0,
    native
      ? "Live computer evaluation failed"
      : "Live browser evaluation failed",
  );
} finally {
  child.stdin.on("error", () => {});
  child.stdin.end('{"command":"stop"}\n');
  if (
    (await Promise.race([childExited, delay(3000, null, { ref: false })])) ===
    null
  ) {
    child.kill("SIGKILL");
    await childExited;
  }
  lines.close();
  child.stdout.destroy();
  await rm(profile, { force: true, recursive: true, maxRetries: 5 });
  await app.close();
  await db.destroy();
  await root.query("DROP DATABASE " + name + " WITH (FORCE)");
  await root.end();
}
