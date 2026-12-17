import {
  requestsBareAnswer,
  initialWorkspaceTool,
} from "../../packages/agent/src/turn-context.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAgentPrompt,
  codingConfig,
  requestsLiveBrowser,
  requestsBrowserSkill,
} from "../../packages/agent/src/prompt.ts";
import {
  editContent,
  editWarning,
  workspaceSearch,
  workspaceDirectoryArgs,
  contentHash,
} from "../../packages/agent/src/workspace-tools.ts";
import { loopDecision } from "../../packages/agent/src/loop-guard.ts";
import { actionVerification } from "../../packages/contracts/src/verification.ts";
import { microcompact } from "../../packages/providers/src/microcompaction.ts";
import {
  historyMessages,
  type ContextMessage,
} from "../../packages/providers/src/compaction.ts";
import type { CodeAction } from "@runoza/contracts";
import type { Executor } from "@runoza/execution";
import {
  readProjectGuidance,
  regressionGuidance,
  instructionFile,
  repositoryTask,
  redundantComposeExport,
} from "../../packages/agent/src/project-instructions.ts";
import type { AgentTool } from "@earendil-works/pi-agent-core";

test("browser implementation requests do not force a live browser operation", () => {
  assert.equal(
    requestsLiveBrowser("Доработай встроенный браузер и проверь тесты"),
    false,
  );
  assert.equal(
    requestsLiveBrowser(
      "Открой сайт во встроенном браузере и проверь страницу",
    ),
    true,
  );
  assert.equal(repositoryTask("Проверь код в репозитории"), true);
  assert.equal(repositoryTask("Не читай исходники"), false);
  assert.equal(
    repositoryTask("В репозитории прочитай только README.md"),
    false,
  );
  assert.equal(
    redundantComposeExport(
      "cd repo && export $(cat .env | xargs) && docker-compose ps",
    ),
    true,
  );
  assert.equal(redundantComposeExport("docker compose ps"), false);
  assert.equal(
    redundantComposeExport("export $(cat .env | xargs) && npm run lint"),
    false,
  );
});
test("workspace instructions prefer AGENTS, respect a missing file and refuse symlinks", async () => {
  for (const [names, expected] of [
    [["CLAUDE.md", "AGENTS.md"], "AGENTS.md"],
    [["CLAUDE.md"], "CLAUDE.md"],
    [["README.md"], undefined],
    [["link", "CLAUDE.md"], undefined],
  ] as const) {
    const entries = names.map((name) => ({
      name: name === "link" ? "AGENTS.md" : name,
      kind: name === "link" ? ("link" as const) : ("file" as const),
      size: 10,
    }));
    const reads: string[] = [];
    const tools = [
      {
        name: "workspace_list",
        execute: async () => ({
          details: {
            instructionEntry: instructionFile(entries),
          },
          content: [
            {
              type: "text",
              text: JSON.stringify({ entries }) + "\nExit code: 0",
            },
          ],
        }),
      },
      {
        name: "read_file",
        execute: async (_: string, args: { path: string }) => {
          reads.push(args.path);
          return { content: [] };
        },
      },
    ] as unknown as AgentTool[];
    await readProjectGuidance(
      tools,
      new AbortController().signal,
      "fixture",
      1024,
    );
    assert.deepEqual(reads, expected ? [expected] : []);
  }
});

test("prompt is deterministic, capability scoped and preserves permission/recovery rules", () => {
  const input = {
    code: true,
    target: "desktop" as const,
    instructions: "Project A",
    structuredTools: true,
  };
  assert.deepEqual(buildAgentPrompt(input), buildAgentPrompt(input));
  assert.match(buildAgentPrompt(input).text, /edit_file/);
  assert.match(buildAgentPrompt(input).text, /macOS/);
  assert.match(buildAgentPrompt(input).text, /unknown/);
  const plain = buildAgentPrompt({ ...input, code: false });
  assert.ok(
    !plain.sections.some(
      (s) => s.id === "execution_target" || s.id === "coding",
    ),
  );
  assert.ok(!plain.text.includes("edit_file"));
  assert.match(
    plain.text,
    /stop interacting with that site and report the observed message or HTTP status/,
  );
  assert.notEqual(
    plain.fingerprint,
    buildAgentPrompt({ ...input, instructions: "Project B" }).fingerprint,
  );
  assert.equal(
    codingConfig({ RUNOZA_CODING_TOOLS: "false" }).structuredTools,
    false,
  );
});
test("exact edit preserves BOM, CRLF and unicode and rejects stale/ambiguous intent", () => {
  assert.equal(
    editContent("\ufeffone\r\n😀two\r\n", "😀two", "три"),
    "\ufeffone\r\nтри\r\n",
  );
  assert.throws(() => editContent("aaa", "aa", "b"), /FILE_EDIT_MATCH/);
  assert.throws(() => editContent("hello", "missing", "x"), /FILE_EDIT_MATCH/);
  assert.throws(() => editContent("hello", "", "x"), /FILE_EDIT_INPUT/);
});
test("directory root aliases use identical inputs for permission review and execution", () => {
  for (const name of ["workspace_list", "workspace_search"]) {
    for (const path of [".", "./"]) {
      const raw = Object.freeze({ path, query: "needle", glob: "*.ts" });
      const effective = workspaceDirectoryArgs(name, raw);
      assert.deepEqual(effective, { ...raw, path: "" });
      assert.equal(raw.path, path);
      assert.equal(workspaceDirectoryArgs(name, effective), effective);
    }
    for (const path of [
      "..",
      "/",
      "/.",
      "a/../",
      ".//",
      "./../",
      " .",
      "a/.",
      "src",
    ]) {
      const raw = { path };
      assert.equal(workspaceDirectoryArgs(name, raw), raw);
    }
  }
  for (const name of ["read_file", "write_file", "edit_file", "files_export"]) {
    assert.equal(workspaceDirectoryArgs(name, { path: "." }).path, ".");
  }
});
test("workspace search pages output and excludes symlinks", async () => {
  const content = "first\nneedle 😀\nneedle second";
  const executor = {
    async listFiles() {
      return [
        { name: "a.ts", kind: "file", size: Buffer.byteLength(content) },
        { name: "outside", kind: "link", size: 1 },
      ];
    },
    async readFile(path: string) {
      assert.equal(path, "a.ts");
      return {
        content,
        base64: Buffer.from(content).toString("base64"),
        sha256: contentHash(content),
      };
    },
  } as unknown as Executor;
  const r = await workspaceSearch(
    executor,
    workspaceDirectoryArgs("workspace_search", {
      path: ".",
      query: "needle",
      glob: "*.ts",
      limit: 1,
    }),
    new AbortController().signal,
  );
  assert.equal(r.matches.length, 1);
  assert.equal(r.matches[0]?.line, 2);
  assert.equal(r.truncated, true);
  await assert.rejects(
    workspaceSearch(
      executor,
      { path: "../", query: "x" },
      new AbortController().signal,
    ),
    /FILE_PATH/,
  );
  const c = new AbortController();
  c.abort();
  await assert.rejects(
    workspaceSearch(executor, { path: "", query: "x" }, c.signal),
  );
});
test("verification distinguishes command result, planned and uncertain work", () => {
  const a = {
    id: "a",
    check_label: "Focused test",
    status: "pending",
    exit_code: null,
  } as CodeAction;
  assert.equal(actionVerification(a)?.outcome, "not_run");
  assert.equal(
    actionVerification({ ...a, status: "unknown" })?.outcome,
    "unknown",
  );
  assert.equal(
    actionVerification({ ...a, status: "completed", exit_code: 0 })?.outcome,
    "passed",
  );
  assert.equal(
    actionVerification({ ...a, status: "failed", exit_code: 1 })?.outcome,
    "failed",
  );
  assert.equal(actionVerification({ ...a, check_label: undefined }), null);
});
test("loop guard does not deduplicate successful polling or a changed input", () => {
  let state = {};
  for (let i = 1; i <= 5; i++) {
    state = loopDecision(state, "same", true);
    assert.equal((state as any).stop, i === 5);
  }
  assert.equal(loopDecision(state, "changed", true).failures, 1);
  assert.equal(loopDecision(state, "same", false).failures, 0);
});
test("microcompaction preserves complete batches, errors and recent results and only clears saved evidence", () => {
  const messages: ContextMessage[] = historyMessages(
    [{ role: "user", content: "Keep the important goal" }],
    "fixture",
  );
  const saved = new Map();
  for (let i = 0; i < 14; i++) {
    const assistant = historyMessages(
      [{ role: "assistant", content: "" }],
      "fixture",
    )[0]!;
    if (assistant.role !== "assistant") throw Error("fixture");
    assistant.content = [
      {
        type: "toolCall",
        id: `call${i}`,
        name: "read_file",
        arguments: { path: `file${i}` },
      },
    ];
    messages.push(assistant, {
      role: "toolResult",
      toolCallId: `call${i}`,
      toolName: "read_file",
      content: [
        {
          type: "text",
          text: i === 3 ? "x".repeat(5000) : "old data ".repeat(3000),
        },
      ],
      isError: i === 1,
      timestamp: 0,
    });
    if (i !== 2)
      saved.set(`call${i}`, {
        actionId: `action${i}`,
        status: "completed",
        tool: "read_file",
        chars: 27000,
      });
  }
  const result = microcompact({
    messages,
    model: "fixture",
    trigger: 1,
    saved,
  });
  assert.equal(result.cleared, 1);
  assert.ok(result.after < result.before);
  assert.match(JSON.stringify(result.messages[2]), /history_read/);
  assert.ok(JSON.stringify(result.messages[4]).includes("old data"));
  assert.ok(JSON.stringify(result.messages[6]).includes("old data"));
  assert.deepEqual(result.messages.slice(-20), messages.slice(-20));
  assert.equal(result.messages[8], messages[8]);
  assert.match(JSON.stringify(messages[2]), /old data/);
});

import {
  RegressionProgress,
  InspectionHistory,
  inspectionTarget,
  maskedVerification,
  ScratchHistory,
} from "../../packages/agent/src/loop-guard.ts";
test("interleaved successful reads refocus without suppressing a changed result", () => {
  const h = new InspectionHistory();
  assert.equal(h.observe("a", "f"), undefined);
  h.observe("b", "g");
  assert.equal(h.observe("a", "f"), "refocus");
  assert.equal(h.observe("a", "g"), undefined);
  assert.equal(h.observe("a", "f"), "duplicate");
  assert.equal(h.observe("new", "f"), "refocus");
  h.clear();
  assert.equal(h.observe("a", "f"), undefined);
  assert.equal(
    inspectionTarget("execute", { command: "grep foo src/a.ts | head" }),
    "src/a.ts",
  );
  assert.equal(inspectionTarget("browser_wait", {}), undefined);
});
test("reject masked verification status without affecting inspection pipelines", () => {
  for (const command of [
    "cd repo && node node_modules/typescript/bin/tsc.js --noEmit 2>&1 | grep error | head -20",
    "npm run test:ui 2>&1 | tail -80",
    'PATH="$PWD/bin:$PATH" npm run typecheck | tee log',
    "python3 -m pytest | head",
    "npm run test:ui || true",
    'go test ./doc -run "TestA|TestB" 2>&1; echo "exit=$?"',
    "cargo test || printf failed",
    'cargo test > test.log 2>&1; echo "exit=$?"; tail -8 test.log',
    "npm test; true",
  ])
    assert.ok(maskedVerification(command), command);
  assert.ok(maskedVerification("custom-check | tail", true));
  for (const command of [
    "npm run test:ui",
    'grep -n "vitest|npm" src | head',
    "grep npm README.md | head",
    "npm test && git status | head",
    "npm run typecheck || exit 1",
    'go test .; rc=$?; echo "$rc"; exit "$rc"',
    "go test ./doc && echo ok",
    'echo "go test"; echo done',
  ])
    assert.equal(maskedVerification(command), false, command);
});

import { checkEvidence } from "../../packages/agent/src/loop-guard.ts";
test("Git blob and worktree variants keep the same inspection history", () => {
  const h = new InspectionHistory();
  const commands = [
    "git show HEAD:tests/a.tsx 2>/dev/null | wc -l",
    'grep -c "test(" tests/a.tsx',
    "git diff HEAD --stat tests/a.tsx",
    "git diff HEAD tests/a.tsx 2>/dev/null | grep test",
    "wc -l tests/a.tsx",
  ];
  for (const [i, c] of commands.entries()) {
    const key = inspectionTarget("execute", {
      command: "cd work/project && " + c,
    });
    assert.equal(
      key,
      inspectionTarget("read_file", { path: "work/project/tests/a.tsx" }),
      c,
    );
    assert.equal(
      h.observe(String(i), key!),
      i === 3 ? "refocus" : i === 4 ? "conclude" : undefined,
    );
  }
  assert.equal(h.observe("5", "elsewhere/tests/a.tsx"), undefined);
});
test("runner evidence distinguishes current totals, partial and failed checks", () => {
  const c = "cd repo && npm run test:ui -- tests/x.test.tsx";
  assert.match(
    checkEvidence(c, " Tests  \x1b[32m8 passed\x1b[0m (8)\n", 0),
    /8 passing cases/,
  );
  for (const msg of [
    "Tests 1 failed | 7 passed (8)",
    "Tests 3 passed (4)",
    "Tests 2 passed (2)\nTests 3 passed (3)",
  ])
    assert.equal(checkEvidence(c, msg, 0), "");
  assert.equal(checkEvidence(c, "Tests 8 passed (8)", 1), "");
  assert.match(
    checkEvidence("git diff HEAD --stat src", "", 0),
    /specified paths/,
  );
});

test("bare response requests are distinct from restrictions on actions", () => {
  for (const text of [
    "Если его нет, верни только номер порта.",
    "Назови только дату.",
    "Read config.json and return only the number.",
    "Reply with just the code.",
  ])
    assert.equal(requestsBareAnswer(text), true, text);
  for (const text of [
    "Исправь только функцию sum.",
    "Только прочитай README.md.",
    "Read only the first file.",
    "Check the output for errors.",
  ])
    assert.equal(requestsBareAnswer(text), false, text);
});

test("workspace search counts text files and preserves long literal matches", async () => {
  const query = "ю".repeat(610);
  const files = new Map([
    ["a.txt", "prefix " + query],
    ["b.txt", "unrelated"],
    ["c.js", query],
    ["nested/д.txt", query],
  ]);
  const executor = {
    async listFiles(dir: string) {
      return [
        ...(dir ? [] : [{ name: "nested", kind: "directory", size: 0 }]),
        ...Array.from(files, ([path, content]) => ({
          path,
          name: path.split("/").at(-1)!,
          kind: "file",
          size: Buffer.byteLength(content),
        })).filter((f) =>
          dir ? f.path.startsWith(dir + "/") : !f.path.includes("/"),
        ),
      ];
    },
    async readFile(path: string) {
      const content = files.get(path)!;
      return {
        content,
        base64: Buffer.from(content).toString("base64"),
        sha256: contentHash(content),
      };
    },
  } as unknown as Executor;
  const search = (glob: string) =>
    workspaceSearch(
      executor,
      { path: "", query, glob },
      new AbortController().signal,
    );
  const r = await search("*.txt");
  assert.equal(r.scannedFiles, 3);
  assert.equal(r.truncated, false);
  assert.deepEqual(
    r.matches.map((m) => m.path),
    ["a.txt", "nested/д.txt"],
  );
  assert.ok(r.matches.every((m) => m.text.includes(query)));
  assert.equal((await search("nested/?.txt")).scannedFiles, 1);
  assert.equal((await search("*".repeat(180) + "missing")).scannedFiles, 0);
});

test("initial workspace tools apply only to direct file or search requests", () => {
  for (const task of [
    "Найди во всех *.txt файлах строку Подпись через workspace_search. Ничего не меняй.",
    "Find the term using `workspace_search`.",
    "Use workspace_search to locate the references.",
  ])
    assert.equal(initialWorkspaceTool(task), "workspace_search", task);
  for (const task of [
    "Прочитай notes.md, назови только дату.",
    "Read the file `example.config.json`.",
    "Прочитайте файл Данные.csv",
  ])
    assert.equal(initialWorkspaceTool(task), "read_file", task);
  for (const task of [
    "Прочитай инструкцию и выполни её.",
    "Read https://example.test/data.json",
    "Read file.txt with bash.",
    "Прочитай data.txt через терминал.",
    "Расскажи о workspace_search",
    "Найди строки, не используй workspace_search.",
    "Find a way to avoid using workspace_search.",
    "First edit README.md, then use workspace_search.",
    "Find mentions of workspace_search in the docs.",
  ])
    assert.equal(initialWorkspaceTool(task), undefined, task);
});

test("only explicit skill reads take priority in live browser requests", () => {
  for (const task of [
    "Сначала прочитай комплектный навык builtin:runoza-browser.",
    "Use the same tab and read builtin:runoza-browser before checking.",
    "Load the bundled browser skill `builtin:runoza-browser`.",
  ])
    assert.equal(requestsBrowserSkill(task), true, task);
  for (const task of [
    "Не загрузи builtin:runoza-browser.",
    "Do not read builtin:runoza-browser.",
    "Find mentions of builtin:runoza-browser on the current page.",
  ])
    assert.equal(requestsBrowserSkill(task), false, task);
});

test("quoted multiline checks distinguish pattern alternatives from shell filters", () => {
  for (const script of [
    "node -e \"\nconst re = /^(a|b)$/\nconsole.log(re.test('a'))\n\"",
    'python3 -c \'import re\nprint(re.match("a|b", "a"))\'',
  ]) {
    assert.equal(maskedVerification(script, true), false);
    assert.equal(maskedVerification(script + " | tail -2", true), true);
    assert.equal(maskedVerification(script + " || true", true), true);
    assert.equal(maskedVerification(script + "\nnpm test | head"), true);
  }
  assert.equal(
    maskedVerification("# don't change\nnpm test | tail\n# don't hide"),
    true,
  );
});

test("requested regression coverage favors durable assertions without overriding explicit repros", () => {
  assert.match(
    regressionGuidance("Add regression tests for duration parsing"),
    /failing assertion/,
  );
  assert.match(
    regressionGuidance("Добавь регрессионный тест"),
    /existing test suite/,
  );
  assert.equal(
    regressionGuidance("Add regression tests and a standalone demo"),
    "",
  );
  assert.equal(regressionGuidance("Review the project"), "");
});

test("scratch feedback leaves normal tests, reads and explicit retries available", () => {
  const h = new ScratchHistory();
  assert.equal(h.destination("doc/tmp_example.go"), true);
  assert.equal(h.observe("cat > doc/tmp_example.go"), false);
  assert.equal(h.destination("doc/yaml_docs_test.go"), false);
  assert.equal(h.observe("cat > case_repro_test.go"), true);
  assert.equal(h.observe("cat > test/date.test.js <<'EOF'"), false);
  assert.equal(h.observe("cat > src/debugger.ts"), false);
  assert.equal(
    h.observe("mkdir -p test/tmpcase && cat > test/tmpcase/repro.js <<'EOF'"),
    true,
  );
  assert.equal(h.observe("cat test/tmpcase/repro.js"), false);
  assert.match(h.notice(), /temporary diagnostic/);
  for (const n of [2, 3, 4, 5, 6, 7])
    assert.equal(
      h.observe("cat > test/tmpcase/repro.js <<'EOF'\n" + n),
      n === 4 || n === 7,
    );
  assert.match(h.notice(), /diagnostic loop/);
  h.clear();
  assert.equal(h.observe("cat > test/tmpcase/repro.js <<'EOF'"), true);
});

test("regression cleanup reminder only covers a test written in the current run once", () => {
  const h = new ScratchHistory();
  const cmd = "rm zz_explore_test.go && sed -n 500,720p tree_test.go";
  assert.equal(h.removingScratch(cmd), false);
  h.wroteTest("zz_explore_test.go");
  assert.equal(h.removingScratch("cat zz_explore_test.go"), false);
  assert.equal(h.removingScratch("rm tree_test.go"), false);
  assert.equal(h.removingScratch(cmd), true);
  assert.equal(h.removingScratch(cmd), false);
  h.wroteTest("src/index.ts");
  assert.equal(h.removingScratch("rm src/index.ts"), false);
  assert.match(h.wroteTest("src/widget.test.ts")!, /real assertions/);
  assert.ok(h.removingScratch("rm -f -- './src/widget.test.ts'"));
  const write = "cat > ./doc/zz_dbg_test.go <<'EOF'\npackage doc\nEOF";
  assert.ok(h.observe(write));
  assert.equal(h.removingScratch("rm doc/zz_dbg_test.go"), false);
  assert.match(h.wroteCommand(write)!, /single regression case/);
  assert.equal(h.wroteCommand("cat > src/main.go"), undefined);
  assert.ok(h.removingScratch("rm doc/zz_dbg_test.go"));
  h.wroteTest("test_widget.py");
  h.clear();
  assert.equal(h.removingScratch("rm test_widget.py"), false);
});

test("disposable file commands get one reminder before normal approval", () => {
  const h = new ScratchHistory();
  for (const command of [
    "printf 'package pkg\\n' > doc/probe_test.go\ngo test ./doc\nrm doc/probe_test.go",
    "git show HEAD:dir/file.go > saved.go; cat saved.go; rm saved.go",
    "cat > './test_widget.py' <<'EOF'\npass\nEOF\npytest && rm -f -- test_widget.py",
    'echo ok > src/x.spec.ts; npm test; rm "./src/x.spec.ts"',
  ]) {
    assert.ok(h.removingScratch(command));
    assert.equal(h.removingScratch(command), false);
  }
  h.clear();
  for (const command of [
    "cat > a_test.go; rm b_test.go",
    "cat >> example.go; rm example.go",
    "printf 'example > a_test.go; rm a_test.go'",
    "rm a_test.go; cat > a_test.go",
  ])
    assert.equal(h.removingScratch(command), false);
});

test("test counts reflect single successful local Mocha and Jest summaries", () => {
  const cmd = "node_modules/.bin/mocha specs --grep 'open|close'";
  assert.match(
    checkEvidence(cmd, "  7 passing (160ms)\n", 0),
    /7 passing cases/,
  );
  assert.match(
    checkEvidence("./node_modules/.bin/jest", "Tests: 34 passed, 34 total", 0),
    /34 passing cases/,
  );
  for (const output of [
    "0 passing",
    "7 passing\n8 passing",
    "7 passing\n 2 failing",
  ])
    assert.equal(checkEvidence(cmd, output, 0), "");
  assert.equal(checkEvidence(cmd, "7 passing", 1), "");
  assert.equal(checkEvidence("echo mocha", "7 passing", 0), "");
  assert.equal(checkEvidence(cmd + " | tail", "7 passing", 0), "");
  assert.ok(maskedVerification("node_modules/.bin/mocha specs | tail"));
  assert.equal(checkEvidence("jest", "Tests: 3 passed, 4 total", 0), "");
  assert.match(
    regressionGuidance("React form input regression tests"),
    /DOM event/,
  );
  assert.doesNotMatch(regressionGuidance("Go regression tests"), /DOM event/);
});

test("JS edits flag lost statement separators without rewriting source", () => {
  for (const next of ["[a,b] = values", "(function () {})()", "`template`"]) {
    const before = "const values = fn();\r\n  " + next;
    const after = "const values = fn(2)\r\n  " + next;
    assert.match(
      editWarning("src/file.js", before, after)!,
      /removed semicolon/,
    );
    assert.equal(editWarning("src/file.go", before, after), undefined);
    assert.equal(editWarning("src/file.ts", before, before), undefined);
    assert.equal(
      editWarning("src/file.ts", before, "const values = fn(2)\nx()"),
      undefined,
    );
  }
  assert.equal(editWarning("a.js", "fn();\n[x]", "fn()\n;[x]"), undefined);
});

test("repository prompts prioritize the caller contract over unrelated audit instructions", () => {
  const request = "Implement a regression test for a repository bug";
  const input = {
    code: true,
    target: "server" as const,
    instructions: "Local convention",
    request,
  };
  assert.doesNotMatch(
    buildAgentPrompt({
      ...input,
      request: "Audit the unit tests in this repository",
    }).text,
    /remove the test name filter/,
  );
  assert.doesNotMatch(
    buildAgentPrompt({ ...input, structuredTools: false }).text,
    /edit_file/,
  );
  const scoped = buildAgentPrompt(input);
  assert.match(scoped.text, /behavior to preserve/);
  assert.match(scoped.text, /remove the test name filter/);
  assert.match(scoped.text, /Local convention/);
  assert.match(scoped.text, /permission policy/);
  assert.doesNotMatch(
    scoped.text,
    /sensor capabilities|one-hour active|expect.*Version=null/,
  );
  assert.doesNotMatch(
    buildAgentPrompt({ ...input, planning: true }).text,
    /remove the test name filter/,
  );
  assert.match(
    buildAgentPrompt({ ...input, browserSkill: true }).text,
    /browser_snapshot/,
  );
  assert.match(
    buildAgentPrompt({ ...input, code: false }).text,
    /sensor capabilities/,
  );
});

test("test retries and unexecuted commands preserve inspection history until a change", () => {
  const history = new InspectionHistory();
  for (const command of [
    'cd pkg && go test -run "A|B" -v 2>&1',
    "cargo test -p lib --lib",
    "npm test",
    "./node_modules/.bin/mocha specs",
    "python3 -m pytest",
  ]) {
    history.clear();
    history.observe("v1", "src");
    history.advance("execute", command, true);
    assert.equal(history.observe("v1", "src"), "refocus", command);
    history.advance("execute", "rejected command", false);
    assert.equal(history.observe("v1", "src"), "duplicate");
    assert.notEqual(history.observe("v2", "src"), "duplicate");
    history.advance("edit_file", "", true);
    assert.equal(history.observe("v1", "src"), undefined);
    history.advance("execute", command + " && make format", true);
    assert.equal(history.observe("v1", "src"), undefined);
  }
});

test("discovery guidance stops after verification or a successful edit even when investigation continues", () => {
  for (const [tool, cmd] of [
    ["edit_file", ""],
    ["execute", "cargo test --lib"],
  ] as const) {
    const d = new RegressionProgress();
    d.observe("edit_file", "", true);
    for (let i = 0; i < 11; i++)
      assert.equal(d.observe("read_file", "", false), undefined);
    assert.match(
      d.observe("execute", "grep -n symbol f", false)!,
      /Review progress/,
    );
    d.observe(tool, cmd, tool === "execute");
    for (let i = 0; i < 30; i++)
      assert.doesNotMatch(
        d.observe("read_file", "", false) ?? "",
        /Review progress/,
      );
  }
});

test("failed checks refocus later investigations even across compound shell reads and reset on edits", () => {
  const p = new RegressionProgress();
  const read = () =>
    p.observe("execute", "grep symbol lib.rs; sed -n 1,3p lib.rs", false);
  p.observe(
    "execute",
    "cargo test -p lib --lib",
    true,
    "running...\nthread 'check' panicked at f.rs:10\nleft: 42\nright: 0\n" +
      "x".repeat(9000),
  );
  for (let i = 0; i < 7; i++) assert.equal(read(), undefined);
  const reminder = read()!;
  assert.match(reminder, /left: 42/);
  assert.ok(reminder.length < 1300);
  p.observe("edit_file", "", false);
  for (let i = 0; i < 11; i++) assert.equal(read(), undefined);
  const verify = read()!;
  assert.match(verify, /validate the current change/);
  assert.doesNotMatch(verify, /left: 42/);
  assert.match(p.guidance(), /test command/);
  p.observe("execute", "cd lib && cargo test --lib", false, "test result: ok");
  assert.equal(p.guidance(), "");
  for (let i = 0; i < 24; i++) assert.equal(read(), undefined);
});

import { inspectionSequence } from "../../packages/agent/src/loop-guard.ts";
import { simpleInspection } from "../../packages/permissions/src/shell.ts";
test("composed inspections avoid redundant workspace scans without expanding grants", () => {
  for (const cmd of [
    "sha256sum src/a.rs src/b.rs",
    "shasum -a 256 src/main.go",
    "sed -n 1,42p src/a.rs; echo ====; grep -n 'a;b' src/b.rs",
    "cd src; grep -n 'fn' x.rs; cat y.rs",
  ]) {
    assert.equal(simpleInspection(cmd), false, cmd);
    assert.ok(inspectionSequence(cmd, simpleInspection), cmd);
  }
  for (const cmd of [
    "sha256sum --check input",
    "sha256sum ../input",
    "ls; echo test > result",
    "ls; go test .",
    "cat a; echo $(date)",
    "grep 'unterminated; cat a",
    "echo ====; sed -i s/a/b/ src/a.rs",
    "echo ====; cat a | python script.py",
  ]) {
    assert.equal(inspectionSequence(cmd, simpleInspection), false, cmd);
  }
});

test("long inspections preserve verification guidance independently of compaction", () => {
  const p = new RegressionProgress();
  p.observe("edit_file", "", false);
  for (let i = 0; i < 24; i++) p.observe("read_file", "", false);
  assert.match(p.guidance(), /validate the current change/);
  p.observe("execute", "go test ./pkg", true, "--- FAIL: TestRun");
  assert.equal(p.guidance(), "");
});
test("the existing suite reminder needs a successful relevant read and permits new files", () => {
  const h = new ScratchHistory();
  const task = "Implement a fix with regression tests";
  const dest = "another_test.go";
  h.read("cmd/impl.go");
  h.read("cmd/impl.test.js");
  assert.equal(h.destination(dest, task), false);
  h.read("cmd/impl_test.go");
  assert.equal(h.destination(dest, task + " in " + dest), false);
  assert.equal(h.destination(dest, task + " in a new test file"), false);
  assert.equal(h.destination(dest, task), true);
  assert.match(h.notice(), /test filter/);
  assert.equal(h.destination(dest, task), false);
  assert.equal(h.destination("cmd/another_test.go", task), false);
  h.clear();
  assert.equal(h.destination(dest, task), false);
});

test("warn about standalone module lifetime only after an observed runner needing forced exit", () => {
  const h = new ScratchHistory();
  const cmd = "node --require ./env -e 'console.log(42)'";
  assert.equal(h.inlineLifetime(cmd), false);
  h.observedRunner("echo --exit");
  h.observedRunner("node_modules/.bin/mocha specs");
  assert.equal(h.inlineLifetime(cmd), false);
  h.observedRunner("node_modules/.bin/mocha --exit --require ./env specs");
  assert.ok(h.inlineLifetime(cmd));
  assert.equal(h.inlineLifetime(cmd), false);
  assert.ok(h.inlineLifetime("node -e 'require(\"env\")'"));
  assert.equal(h.inlineLifetime("node -e 'require(\"env\").close()'"), false);
  assert.equal(h.inlineLifetime("node -e 'console.log(42)'"), false);
  h.clear();
  assert.equal(h.inlineLifetime(cmd), false);
});

import { diagnosticText } from "../../packages/agent/src/tool-feedback.ts";
import { inspectionOnly } from "../../packages/agent/src/loop-guard.ts";
test("labels do not turn inspections into masked checks", () => {
  for (const cmd of [
    "git status --short | head",
    "grep -rn cargo . | sed -n '1,30p'",
    "find src -type f | xargs ls -la",
    "git log | wc -l; git show HEAD:file | diff - file; echo done",
    "node_modules/.bin/mocha --version; node --version",
  ]) {
    assert.ok(inspectionOnly(cmd), cmd);
    assert.equal(maskedVerification(cmd, true), false, cmd);
  }
  assert.equal(
    maskedVerification("git log | head && go vet ./doc; echo done", true),
    true,
  );
  assert.equal(
    maskedVerification("cargo test; rc=$?; echo done; exit $rc", true),
    false,
  );
  assert.match(
    diagnosticText("read_file", "FILE_RANGE", {
      startLine: 1000,
      endLine: 120,
    }),
    /inclusive.*1000/,
  );
  assert.match(
    diagnosticText("read_file", "FILE_RANGE", { startLine: 1, continueAt: 20 }),
    /Mixed units/,
  );
});
import { PackageChecks } from "../../packages/agent/src/verification.ts";
test("build failures are not evidence of a failed assertion", () => {
  for (const [cmd, diagnostic] of [
    [
      "cargo test --lib sample",
      "error[E0373]: closure may outlive borrowed value",
    ],
    ["go test ./doc", "FAIL pkg [build failed]"],
  ] as const) {
    const checks = new PackageChecks();
    checks.observe(cmd, diagnostic, true);
    assert.match(checks.guidance(), /build or setup/);
  }
});
