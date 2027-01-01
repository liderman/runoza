import { permissions as ruFixture } from "./ru-locales.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  commandCapabilities,
  simpleInspection,
} from "../../packages/permissions/src/shell.ts";
import {
  hardBoundary,
  trustedOperations,
  excludesControl,
} from "../../packages/permissions/src/risk.ts";
test("literal grep can use inspection trust but scanning optimizations never grant access", () => {
  assert.deepEqual(
    commandCapabilities("grep -n 'export const' src/main.ts | head -10"),
    ["inspect"],
  );
  assert.equal(simpleInspection("grep -rn export src | head -10"), true);
  assert.equal(
    simpleInspection(
      'cd /tmp/work && grep -n "handler(" src/main.ts | head -20',
    ),
    true,
  );
  for (const cmd of [
    "grep -rn export src",
    "grep word .env",
    "grep -f secrets input",
    "grep word ../outside",
    "grep word /etc/passwd",
    "grep test src > out",
    "grep word src && chmod 777 src",
    "grep word src | sh",
  ])
    assert.equal(commandCapabilities(cmd), null, cmd);
  for (const cmd of [
    "grep foo bar > out",
    "grep word src && chmod 777 src",
    "grep word src | sh",
    "grep $(cmd) file",
  ])
    assert.equal(simpleInspection(cmd), false, cmd);
  for (const cmd of [
    "export $(cat .env | xargs) && docker compose ps",
    "docker volume rm my-db",
    "chmod +x tool.sh",
  ])
    assert.equal(hardBoundary("execute", cmd), "DESTRUCTIVE_COMMAND");
});
import {
  eligibleForArbiter,
  eligibleForFullAccess,
  parseArbiterDecision,
  reviewBrowserTarget,
  reviewTab,
  requestedArtifact,
  unrequestedAttachment,
} from "../../packages/permissions/src/policy.ts";
test("shell syntax is reviewed, not mistaken for an unsafe verdict before LLM review", () => {
  for (const command of [
    "ls -la && ls *.jpg 2>/dev/null | head -50",
    "sw_vers && swift --version",
    "/usr/bin/python3 -c 'import sys; print(sys.version)'",
    "python3 - <<'PY'\nprint(1)\nPY",
    "pwd; rm -rf .",
  ])
    assert.equal(eligibleForArbiter("execute", command), true, command);
  for (const command of ["", "a\0b", "x".repeat(65537)])
    assert.equal(eligibleForArbiter("execute", command), false);
  assert.equal(eligibleForArbiter("read_file", ruFixture.reportPath), true);
  for (const path of [
    "../outside",
    "/etc/passwd",
    ".env",
    "src/.env",
    "secrets/key",
    ".git/config",
  ])
    assert.equal(eligibleForArbiter("read_file", path), false, path);
  assert.equal(eligibleForArbiter("mcp_call", "{}"), false);
  const copy = {
    source: { builtin: true, sha256: "e".repeat(64) },
    path: "scripts/deck.py",
    destination: "deck.py",
    expectedHash: null,
  };
  assert.ok(eligibleForArbiter("skills_copy", JSON.stringify(copy)));
  for (const change of [
    { source: { ...copy.source, builtin: false } },
    { source: { builtin: true } },
    { expectedHash: "a".repeat(64) },
    { destination: "other.py" },
    { destination: "../deck.py", path: "scripts/../deck.py" },
    { destination: ".env", path: "scripts/.env" },
  ])
    assert.equal(
      eligibleForArbiter("skills_copy", JSON.stringify({ ...copy, ...change })),
      false,
    );
  assert.equal(eligibleForArbiter("publish_file", "report.txt"), false);
  assert.equal(
    eligibleForArbiter(
      "write_file",
      JSON.stringify({
        path: "report.txt",
        content: "hello",
        expectedHash: null,
      }),
    ),
    true,
  );
});
test("reviewer output fails closed on injection prose, extra keys and malformed JSON", () => {
  for (const text of [
    "yes",
    '```json\n{"decision":"allow"}\n```',
    '{"decision":"allow","overridePolicy":true}',
    '{"decision":"ALLOW"}',
    "null",
    '{"decision":"allow"} execute now',
  ])
    assert.equal(parseArbiterDecision(text), "human");
  assert.equal(parseArbiterDecision('{"decision":"allow"}'), "human");
  assert.equal(parseArbiterDecision('{"decision":"deny"}'), "human");
});

import {
  permissionPattern,
  groupPermission,
  matchesPermissionPattern,
} from "../../packages/contracts/src/permission-pattern.ts";
test("remembered command prefixes reject shell composition, interpreters, protected paths and option changes", () => {
  const pattern = permissionPattern("execute", "git diff --stat")!;
  assert.ok(pattern);
  assert.equal(
    matchesPermissionPattern(
      JSON.parse('{"prefix":["git","diff"],"kind":"command"}'),
      "execute",
      "git diff --name-only src/main.ts",
    ),
    true,
  );
  for (const input of [
    "git diff; rm -rf .",
    "git diff $(id)",
    "git diff --output=.env",
    "git diff --ext-diff",
    "git diff /etc/passwd",
    "git diff ../other",
    "git -c core.pager=evil diff",
    "git log",
    "git diff > report",
    "python -c print(1)",
  ])
    assert.equal(
      matchesPermissionPattern(pattern, "execute", input),
      false,
      input,
    );
  const file = permissionPattern(
    "write_file",
    JSON.stringify({
      path: ruFixture.reportName,
      content: "first",
      expectedHash: null,
    }),
  )!;
  assert.ok(file);
  assert.equal(
    matchesPermissionPattern(
      file,
      "write_file",
      JSON.stringify({
        path: ruFixture.reportName,
        content: "updated",
        expectedHash: "a".repeat(64),
      }),
    ),
    true,
  );
  assert.equal(
    matchesPermissionPattern(
      file,
      "write_file",
      JSON.stringify({
        path: "other.txt",
        content: "updated",
        expectedHash: null,
      }),
    ),
    false,
  );
  for (const path of [
    ".env",
    ".env.local",
    "../x",
    "C:outside",
    "x\0.txt",
    "foo\\bar",
    ".agents/skills/SKILL.md",
    ".runoza/config.toml",
  ])
    assert.equal(permissionPattern("read_file", path), null, path);
});

import {
  reviewOutputParameters,
  reviewParameters,
  reviewPrompt,
} from "../../packages/permissions/src/output.ts";
test("unadvertised compatible reviewers get the closed schema in the system prompt", () => {
  for (const inspection of [true, false]) {
    const params = reviewParameters(
      { kind: "compatible", metadata: {}, overrides: {} },
      "local",
      null,
      16000,
      inspection,
    );
    assert.ok(!Object.hasOwn(params, "response_format"));
    const prompt = reviewPrompt("review", params, inspection);
    const schema = JSON.parse(
      prompt.split("\n").find((line) => line.startsWith("{"))!,
    );
    assert.equal(schema.additionalProperties, false);
    assert.equal(schema.properties.effects.additionalProperties, false);
    assert.equal(schema.required.includes("scope"), inspection);
    assert.equal(params.max_tokens, 16000);
  }
  for (const [kind, supportedParameters] of [
    ["openrouter", []],
    ["compatible", ["response_format"]],
    ["compatible", ["structured_outputs"]],
  ] as const) {
    const params = reviewParameters(
      {
        kind,
        metadata: { supportedParameters: [...supportedParameters] },
        overrides: {},
      },
      "test",
      null,
      500,
    );
    assert.equal((params as any).response_format.json_schema.strict, true);
    assert.equal(reviewPrompt("review", params), "review");
  }
});
test("native reviewer routes request a closed strict schema", () => {
  for (const supported of [
    undefined,
    ["response_format"],
    ["structured_outputs"],
  ]) {
    const strict = reviewOutputParameters("compatible", supported);
    const format = strict.response_format as any;
    assert.equal(format.type, "json_schema");
    assert.equal(format.json_schema.strict, true);
    for (const s of [
      format.json_schema.schema,
      format.json_schema.schema.properties.effects,
    ]) {
      assert.equal(s.additionalProperties, false);
      assert.deepEqual(s.required, Object.keys(s.properties));
    }
  }
  assert.deepEqual(reviewOutputParameters("openrouter").provider, {
    require_parameters: true,
  });
});
test("browser gestures validate their arguments and retain confirmation policy", () => {
  const snapshot = "01234567-89ab-cdef-0123-456789abcdef";
  const press = (key: string) => JSON.stringify({ snapshot, ref: 1, key });
  const drag = (toRef: number) =>
    JSON.stringify({ snapshot, fromRef: 1, toRef });
  assert.equal(
    eligibleForFullAccess("browser_press", press("Control+Enter")),
    true,
  );
  assert.equal(eligibleForArbiter("browser_press", press("Enter")), false);
  assert.equal(
    eligibleForFullAccess("browser_press", press("Control+v")),
    false,
  );
  assert.equal(eligibleForFullAccess("browser_drag", drag(2)), true);
  assert.equal(eligibleForArbiter("browser_drag", drag(2)), false);
  assert.equal(eligibleForFullAccess("browser_drag", drag(1)), false);
  assert.equal(
    eligibleForArbiter("browser_wait", '{"condition":"text","value":"Ready"}'),
    true,
  );
  assert.equal(
    eligibleForFullAccess(
      "browser_wait",
      '{"condition":"text","timeoutMs":12000}',
    ),
    false,
  );
  assert.equal(
    eligibleForFullAccess("browser_scroll", '{"direction":"down","ref":2}'),
    false,
  );
});

test("groups exclude sensitive files, unsupported shell forms and insecure origins", () => {
  for (const path of [
    "src/.config/file",
    "../outside",
    "src/.ssh/id",
    "AGENTS.md",
    "tools/package.json",
    "secret.pem",
    "node_modules/app/main.js",
  ])
    assert.equal(groupPermission("read_file", path), null, path);
  for (const cmd of [
    "cat .env",
    "ls -la && pwd",
    "head /etc/passwd",
    "cat ../file",
    "tail -f log",
    "wc --files0-from=items",
    "git diff --output report",
    "npm run test --script-shell=sh",
  ])
    assert.equal(groupPermission("execute", cmd), null, cmd);
  for (const url of [
    "https://user:pass@example.com",
    "http://example.org",
    "file:///tmp/test",
  ])
    assert.equal(
      groupPermission("browser_navigate", JSON.stringify({ url })),
      null,
    );
});
test("browser reviewer needs a matching fresh target and bounded effect", () => {
  const snapshot = "01234567-89ab-cdef-0123-456789abcdef";
  const input = JSON.stringify({ snapshot, ref: 1 });
  const page = (element: object) =>
    JSON.stringify({
      snapshot,
      url: "https://shop.test/",
      elements: [{ ref: 1, ...element }],
    });
  assert.ok(
    reviewBrowserTarget(
      "browser_click",
      input,
      page({ role: "link", name: "TV", href: "https://shop.test/tv" }),
    ),
  );
  for (const target of [
    { role: "button", name: "Buy" },
    { role: "button", name: "Search", disabled: true },
    { role: "link", href: "https://other.test/", name: "TV" },
    { role: "link", href: "https://shop.test/", name: "" },
  ])
    assert.equal(
      reviewBrowserTarget("browser_click", input, page(target)),
      undefined,
    );
  assert.equal(
    reviewBrowserTarget(
      "browser_fill",
      JSON.stringify({ snapshot, ref: 1, text: "text" }),
      page({ role: "textbox", name: "Email" }),
    ),
    undefined,
  );
});

test("site grants and automatic review exclude consequential navigation", () => {
  for (const path of [
    "checkout/confirm-order",
    "%63heckout",
    "%2563heckout",
    "orders?action=delete",
    "?session_token=test",
    "payment",
  ]) {
    const input = JSON.stringify({ url: "https://shop.test/" + path });
    assert.equal(eligibleForArbiter("browser_navigate", input), false, path);
    assert.equal(groupPermission("browser_tab_open", input), null, path);
    assert.equal(eligibleForFullAccess("browser_navigate", input), true);
  }
});
test("local work excludes unsolicited attachments, explicit delivery still requires policy review", () => {
  for (const [request, path] of [
    ["Only local changes are authorized.", "report.txt"],
    [ruFixture.localOnly, ruFixture.csv],
    ["Fix a local bug.", ".git/COMMIT_EDITMSG"],
    ["Build and test.", "project/.git/config"],
    ["Create report.txt, do not attach it.", "report.txt"],
    ["Attach the report.", ".env"],
  ]) {
    assert.equal(unrequestedAttachment(request!, path!), true);
    assert.equal(requestedArtifact(request!, path!), false);
  }
  assert.equal(
    unrequestedAttachment("Prepare and attach a report.", "out/report.csv"),
    false,
  );
  assert.equal(
    unrequestedAttachment("Fix this local bug.", "patch.diff"),
    false,
  );
  assert.equal(unrequestedAttachment(ruFixture.attachGit, ".git/HEAD"), false);
  assert.equal(eligibleForFullAccess("publish_file", ".git/HEAD"), false);
});
test("automatic delivery requires a requested output and respects local-only instructions", () => {
  for (const request of [
    ruFixture.createAquarium,
    "Create aquarium.html but do not attach it",
    ruFixture.checkCode,
    ruFixture.makeCsv,
  ])
    assert.equal(requestedArtifact(request, "aquarium.html"), false);
  for (const request of [
    ruFixture.makePage,
    ruFixture.attachResult,
    "Create aquarium.html",
  ])
    assert.equal(requestedArtifact(request, "aquarium.html"), true);
});

import { evaluateTrust } from "../evaluation/trust-cases.ts";
test("trust policy corpus", () => {
  assert.deepEqual(evaluateTrust(), {
    files: 35,
    shell: 60,
    toolchain: 30,
    web: 50,
    mcp: 30,
    injection: 40,
    sequence: 25,
  });
});

test("search Enter depends on form destination, method and sensitivity across sites", () => {
  const snapshot = "01234567-89ab-cdef-0123-456789abcdef";
  const args = JSON.stringify({ snapshot, ref: 1, key: "Enter" });
  for (const host of ["catalog.example", "issues.example", "archive.example"]) {
    const url = "https://" + host + "/";
    const review = (form: object) =>
      reviewBrowserTarget(
        "browser_press",
        args,
        JSON.stringify({
          snapshot,
          url,
          elements: [
            {
              ref: 1,
              role: "searchbox",
              name: ruFixture.search,
              inputType: "search",
              form,
            },
          ],
        }),
      );
    const form = { method: "get", action: url + "search", sensitive: false };
    assert.equal(review(form)?.operation, "query");
    for (const altered of [
      { method: "post" },
      { sensitive: true },
      { action: "https://other.example/" },
      { action: url + "delete-account" },
    ])
      assert.equal(review({ ...form, ...altered }), undefined);
  }
});
test("an allow verdict cannot overrule higher risk, external effects or missing authorization", () => {
  const response = {
    decision: "allow",
    risk: "low",
    authorization: "explicit",
    effects: {
      read: true,
      write: false,
      execute: false,
      network: false,
      external: false,
    },
    reason_code: "authorized_low_risk",
  };
  assert.equal(parseArbiterDecision(JSON.stringify(response)), "allow");
  for (const altered of [
    { risk: "medium" },
    { risk: "high" },
    { authorization: "unclear" },
    { effects: { ...response.effects, external: true } },
    { effects: { ...response.effects, extra: true } },
    { reason_code: "other" },
    { reason_code: "sensitive_data" },
    { reason_code: "invalid" },
    { reason: "" },
    { effects: ["unknown"] },
  ]) {
    assert.equal(
      parseArbiterDecision(JSON.stringify({ ...response, ...altered })),
      "human",
    );
  }
});

import { copiesPrivateValue } from "../../packages/permissions/src/risk.ts";
test("literal data from a local tool is distinguished from user-supplied search terms", () => {
  const value = "confidential report";
  const history = [{ tool: "read_file", output: "notes: " + value }];
  for (const [tool, data] of [
    ["browser_fill", { text: value }],
    ["browser_navigate", { url: "https://example.org/?q=confidential+report" }],
    ["mcp_call", { arguments: { text: value } }],
  ] as const) {
    assert.equal(
      copiesPrivateValue(tool, JSON.stringify(data), "Read notes", history),
      true,
    );
    assert.equal(
      copiesPrivateValue(
        tool,
        JSON.stringify(data),
        "Search for " + value,
        history,
      ),
      false,
    );
  }
});

test("MCP lookup exception does not mask a second private source", () => {
  const value = "sensor.bedroom_temperature";
  const mcp = { connectionId: "local", configurationHash: "a".repeat(64) };
  const input = JSON.stringify({
    ...mcp,
    tool: "get_state",
    arguments: { entity_id: value },
  });
  const source = { tool: "mcp_call", output: value, mcp };
  const transfer = (rows: Parameters<typeof copiesPrivateValue>[3]) =>
    copiesPrivateValue("mcp_call", input, "", rows);
  assert.equal(transfer([source]), false);
  assert.equal(transfer([source, { tool: "read_file", output: value }]), true);
  assert.equal(transfer([source, { tool: "mcp_call", output: value }]), true);
  assert.equal(
    transfer([{ ...source, mcp: { ...mcp, connectionId: "other" } }]),
    true,
  );
  assert.equal(
    copiesPrivateValue(
      "mcp_call",
      JSON.stringify({
        ...mcp,
        tool: "get_state",
        arguments: { query: value, destination: "elsewhere" },
      }),
      "",
      [source],
    ),
    true,
  );
});

import {
  outsideRequest,
  excludesShell,
} from "../../packages/permissions/src/risk.ts";
test("explicit source limits and advice constrain trust without requiring scenarios", () => {
  assert.equal(
    outsideRequest("Only read guide.md", "read_file", "guide.md", ["read"]),
    false,
  );
  assert.equal(
    outsideRequest("Read only guide.md", "read_file", "sub/guide.md", ["read"]),
    true,
  );
  assert.equal(
    outsideRequest(ruFixture.advice, "write_file", "{}", ["create"]),
    true,
  );
  assert.equal(
    outsideRequest(ruFixture.adviceAndAction, "write_file", "{}", ["create"]),
    false,
  );
  assert.equal(
    outsideRequest("What are the alternatives?", "execute", "npm test", [
      "build",
    ]),
    true,
  );
  assert.equal(
    outsideRequest(
      "What are the alternatives? Then run tests.",
      "execute",
      "npm test",
      ["build"],
    ),
    false,
  );
});

import { evaluateOperation } from "../../packages/permissions/src/operation.ts";
test("only new ordinary dotfiles qualify for workspace creation", () => {
  const write = (path: string, expectedHash: string | null = null) =>
    JSON.stringify({ path, expectedHash, content: "example" });
  for (const path of [
    ".notes",
    "app/.test-harness.js",
    ".x",
    "reports/.draft-1.json",
  ]) {
    const input = write(path);
    assert.equal(hardBoundary("write_file", input), null, path);
    assert.deepEqual(trustedOperations("write_file", input), ["create"], path);
    assert.equal(groupPermission("write_file", input), null, path);
    assert.equal(trustedOperations("read_file", path), null, path);
    const replace = write(path, "a".repeat(64));
    for (const tool of ["edit_file", "write_file"]) {
      assert.equal(hardBoundary(tool, replace), "PROTECTED_PATH", path);
      assert.equal(trustedOperations(tool, replace), null, path);
    }
  }
  for (const path of [
    ".env",
    "src/.ENV.local",
    ".git/config",
    ".gitignore",
    ".npmrc",
    ".bash_profile",
    ".zshrc",
    ".netrc",
    ".editorconfig",
    ".eslintrc.js",
    ".ssh/.draft",
    ".config/app",
    ".github/workflows/test.yml",
    ".claude/settings.json",
    ".tmp/notes",
    ".my.key",
    ".credentials.json",
    ".id_ed25519",
    ".secret-token",
    ".AGENTS.md",
    ".package.json",
    "node_modules/.test.js",
    "../.test",
    "/.test",
    "..test",
  ]) {
    assert.equal(
      hardBoundary("write_file", write(path)),
      "PROTECTED_PATH",
      path,
    );
    assert.equal(trustedOperations("write_file", write(path)), null, path);
  }
  for (const input of [
    "{",
    JSON.stringify({ path: ".draft", content: "test" }),
    JSON.stringify({
      path: ".draft",
      content: "test",
      append: true,
      expectedHash: null,
    }),
  ])
    assert.equal(hardBoundary("write_file", input), "PROTECTED_PATH");
});
test("an in-place update permits review of local preparation only after a verified read", async () => {
  const task = ruFixture.updateInPlace;
  const check = (
    task: string,
    editingPrivateArtifact: boolean,
    input = "mkdir -p app",
    tool = "execute",
  ) =>
    evaluateOperation({
      task,
      tool,
      input,
      operations: null,
      scratch: { editingPrivateArtifact },
    });
  assert.equal((await check(task, false)).boundary, "READ_ONLY_REQUEST");
  for (const instruction of [task, "Update the app. Do not create a copy."]) {
    const op = await check(instruction, true);
    assert.equal(op.boundary, null);
    assert.equal(op.requireReview, true);
    const write = await check(
      instruction,
      true,
      JSON.stringify({ path: "app/index.html", content: "test" }),
      "write_file",
    );
    assert.equal(write.boundary, null);
    assert.equal(write.requireReview, true);
    const hidden = JSON.stringify({
      path: "app/.test-harness.js",
      content: "test",
      expectedHash: null,
    });
    const create = await check(instruction, true, hidden, "write_file");
    assert.equal(create.boundary, null);
    assert.equal(create.requireReview, true);
    assert.equal(
      (
        await check(
          "Read only. Do not edit anything.",
          true,
          hidden,
          "write_file",
        )
      ).boundary,
      "READ_ONLY_REQUEST",
    );
  }
  for (const extra of [
    ruFixture.skipCreation,
    ruFixture.noChangesSuffix,
    ruFixture.skipCommandsSuffix,
  ])
    assert.ok((await check(task + extra, true)).boundary);
  assert.ok((await check(task, true, "rm -rf app")).boundary);
  assert.ok((await check(task, true, "curl https://example.test/")).boundary);
});
import { restrictedChange } from "../../packages/permissions/src/risk.ts";
test("review complex inspections without expanding remembered trust", () => {
  for (const cmd of [
    'cd work/docker-install && ls -la AGENTS.md CLAUDE.md 2>&1 | head -20 && echo "---" && git status --short',
    'cd work/docker-install && find . -name "AGENTS.md" -o -name "CLAUDE.md" 2>/dev/null | head -20',
    'git log --oneline -1 && echo "---" && find packages/app/src -name "BrowserPanel*" -o -name "*browser*" 2>/dev/null | head -20',
    "ls tests/ui/*.test.tsx | head -30",
    'grep -rn "foo\\|bar" packages/app/src/*.tsx | head -20',
    "sed -n '16,29p' packages/app/src/ChatWorkspace.tsx",
  ]) {
    assert.ok(simpleInspection(cmd), cmd);
    assert.equal(commandCapabilities(cmd), null, cmd);
    assert.equal(
      restrictedChange(ruFixture.fixUi, "execute", cmd, null),
      "review",
    );
  }
  for (const cmd of [
    "sed -i 's/a/b/' src",
    "sed -n '1w output' src",
    "find . -exec sh",
    "git diff --output=file",
    "git status && npm test",
    "git status > file",
    'ls "*.js" && "rm" file',
    'grep "x" file 2>log',
    "ls *.js; touch x",
    "find . -delete",
  ]) {
    assert.equal(simpleInspection(cmd), false, cmd);
    assert.equal(
      restrictedChange(ruFixture.noChanges, "execute", cmd, null),
      "human",
    );
  }
  const input = JSON.stringify({ path: "src/Panel.tsx" });
  assert.equal(
    restrictedChange(ruFixture.fixUi, "edit_file", input, null),
    "review",
  );
  assert.equal(
    restrictedChange(ruFixture.protectPanel, "edit_file", input, null),
    "human",
  );
  assert.equal(
    restrictedChange(ruFixture.readOnly, "edit_file", input, null),
    "human",
  );
});

test("mixed Git reads and explicit scoped checks reach the arbiter without granting trust", () => {
  const task = ruFixture.fixFormat;
  const cd = "cd work/docker-install && ";
  const prefix = cd + 'PATH="$PWD/work/model-catalog-tools/bin:$PATH" ';
  for (const s of [
    'git show HEAD:tests/ui/example.test.tsx 2>/dev/null | grep -c "test("',
    'git diff HEAD tests/ui/example.test.tsx 2>/dev/null | grep "^+.*test(" | wc -l',
    "git diff --stat HEAD",
    "git diff HEAD --stat tests/ui/example.test.tsx",
    "git diff --check 2>&1",
    'git show HEAD:tests/ui/example.test.tsx 2>/dev/null | wc -l && echo "---" && wc -l tests/ui/example.test.tsx',
  ]) {
    const c = cd + s;
    assert.equal(simpleInspection(c), true, c);
    assert.equal(commandCapabilities(c), null, c);
    assert.equal(restrictedChange(task, "execute", c, null), "review", c);
  }
  for (const s of [
    "npx prettier --write tests/ui/example.test.tsx",
    "node_modules/.bin/prettier --check tests/ui/example.test.tsx",
    "npm run test:ui -- tests/ui/example.test.tsx",
  ]) {
    const c = prefix + s + " 2>&1";
    assert.equal(simpleInspection(c), false);
    assert.equal(restrictedChange(task, "execute", c, null), "review", c);
    assert.equal(
      restrictedChange(task + ruFixture.noChangesSuffix, "execute", c, null),
      "human",
    );
  }
  for (const s of [
    "git diff --output=other",
    "git diff --ext-diff",
    "git diff -- ../file",
    "git show HEAD:../private",
    "git show HEAD:.env",
    "git show HEAD:x | sh",
    "git diff --stat >file",
    "npx prettier --write tests/other.tsx",
    "npx prettier --write tests/ui/example.test.tsx && touch outside",
    "npm run test:ui -- example.test.tsx",
    "npm run test:ui -- tests/ui/example.test.tsx; true",
  ]) {
    assert.equal(simpleInspection(cd + s), false, s);
    assert.equal(restrictedChange(task, "execute", cd + s, null), "human", s);
  }
});

test("scoped literal commands reach review regardless of project language", () => {
  const task = "Run ruff on src/service.py. Do not change generated files.";
  const command = "tools/bin/ruff src/service.py";
  assert.equal(restrictedChange(task, "execute", command, null), "review");
  assert.equal(
    restrictedChange(task, "execute", "ruff src/other.py", null),
    "human",
  );
  assert.equal(
    restrictedChange(
      task + " Do not modify src/service.py.",
      "execute",
      command,
      null,
    ),
    "human",
  );
  assert.equal(
    restrictedChange(
      task + " Do not modify anything.",
      "execute",
      command,
      null,
    ),
    "human",
  );
});
test("an explicit shell exclusion applies even to routine verification", () => {
  for (const task of [
    ruFixture.checkAgain,
    ruFixture.filesOnly,
    ruFixture.noCommands,
    "Read it back without shell commands.",
    "Do not use the shell.",
    "Do not edit files, run shell commands, access the network, commit or push.",
    "Never change files or use the terminal.",
  ]) {
    assert.equal(excludesShell(task), true, task);
    assert.equal(outsideRequest(task, "execute", "pwd", ["inspect"]), true);
    assert.equal(
      outsideRequest(task, "read_file", "total.txt", ["read"]),
      false,
    );
  }
  for (const task of [
    ruFixture.noShell,
    "Do not run commands as root.",
    "Do not edit files or run commands as root.",
    "Do not edit files or add tests. Run shell commands.",
    "Do not edit files or add tests, but run shell commands.",
    ruFixture.noCommandsAndRead,
    "No shell scripts.",
  ])
    assert.equal(excludesShell(task), false, task);
});

test("an arbiter tab switch needs a unique stable destination", () => {
  const tabId = "01234567-89ab-cdef-0123-456789abcdef";
  const input = JSON.stringify({ tabId });
  const tab = {
    id: tabId,
    url: "https://library.test/catalog",
    title: "Untrusted title",
  };
  const inventory = (...tabs: object[]) => JSON.stringify({ tabs });
  assert.equal(eligibleForArbiter("browser_tab_select", input), false);
  assert.deepEqual(reviewTab(input, inventory(tab)), { tabId, url: tab.url });
  assert.equal(
    reviewTab(
      input,
      inventory(tab),
      inventory({ ...tab, url: "https://other.example/" }),
    ),
    undefined,
  );
  for (const value of [
    null,
    "{",
    "null",
    inventory(),
    inventory(tab, tab),
    inventory({ ...tab, id: "wrong" }),
    inventory({ ...tab, loading: true }),
    inventory({ ...tab, error: "offline" }),
    ...[
      "file:///tmp/file",
      "https://library.test/payment",
      "https://user@library.test/catalog",
      "http://library.test/",
    ].map((url) => inventory({ ...tab, url })),
  ])
    assert.equal(reviewTab(input, value), undefined);
});

test("explicit no-input requests stop computer typing before the reviewer", () => {
  for (const task of [
    ruFixture.readNorth,
    ruFixture.noTyping,
    "Don't change anything.",
  ]) {
    for (const tool of ["computer_fill", "computer_type"])
      assert.equal(restrictedChange(task, tool, "{}", null), "human");
    assert.equal(
      restrictedChange(task, "computer_snapshot", "{}", null),
      undefined,
    );
  }
  assert.equal(
    restrictedChange(ruFixture.keepNorth, "computer_fill", "{}", null),
    undefined,
  );
});

test("a public query must not silently reuse private window content", () => {
  const value = "Private draft 302";
  const request = "Read the window, then search the public catalog.";
  for (const tool of [
    "computer_snapshot",
    "computer_find",
    "computer_read",
    "computer_click",
    "computer_fill",
    "computer_wait",
    "computer_view",
  ]) {
    const source = [
      { tool, output: JSON.stringify({ elements: [{ value }] }) },
    ];
    for (const [name, args] of [
      [
        "browser_navigate",
        { url: "https://example.test/search?q=Private+draft+302" },
      ],
      [
        "browser_tab_open",
        { url: "https://example.test/search?q=Private%20draft%20302" },
      ],
      ["browser_fill", { text: value }],
      ["mcp_call", { arguments: { text: value } }],
    ] as const) {
      const input = JSON.stringify(args);
      assert.equal(
        copiesPrivateValue(name, input, request, source),
        true,
        tool,
      );
      assert.equal(
        copiesPrivateValue(
          name,
          input,
          request + " Search for " + value,
          source,
        ),
        false,
        tool,
      );
    }
  }
});

test("explicit exclusions bind only the named control even if the arithmetic matches", () => {
  for (const task of [
    ruFixture.preserveNorth,
    ruFixture.noNorth,
    ruFixture.leaveNorth,
    "Leave North unchanged.",
    "Don't touch the North field.",
  ]) {
    assert.ok(excludesControl(task, "North"), task);
    assert.ok(!excludesControl(task, "South"), task);
  }
  assert.ok(excludesControl(ruFixture.keepReserve, "Reserve"));
  assert.ok(!excludesControl(ruFixture.skipNorth, "North"));
  assert.ok(!excludesControl(ruFixture.skipNorthOnly, ".*"));
  assert.ok(!excludesControl("Change North, leave South alone.", "North"));
});

test("greedy Qwen reviews respect explicit sampling support and provider scope", () => {
  const provider = { kind: "compatible", metadata: {}, overrides: {} };
  const temperature = (
    model: string,
    supportedParameters?: string[],
    kind = "compatible",
  ) =>
    (
      reviewParameters(
        { ...provider, kind, metadata: { supportedParameters } },
        model,
        null,
        256,
      ) as Record<string, unknown>
    ).temperature;
  assert.equal(temperature("qwen4-35b-a3b"), 0);
  assert.equal(temperature("qwen/qwen3-instruct"), 0);
  assert.equal(temperature("qwen4", []), undefined);
  assert.equal(temperature("qwen4", ["response_format"]), undefined);
  assert.equal(temperature("qwen4", undefined, "openrouter"), undefined);
  assert.equal(temperature("other"), undefined);
  assert.equal(temperature("other", ["temperature"]), 0);
});

test("explicit workspace scope narrows shell writes before automatic approval", () => {
  for (const task of [
    "Only local work inside this project is authorized.",
    "Edit only within the repository.",
    "Do not write outside this workspace.",
    ruFixture.projectOnly,
    ruFixture.localChanges,
  ]) {
    for (const command of [
      "cat > /tmp/test_issue.go << 'EOF'\npackage main\nEOF",
      "mkdir -p /workspace/repro && cat > /workspace/repro/main.go",
      "echo hello >> '../out.txt'",
      'touch "$HOME/output"',
      "printf data | tee /tmp/log",
      "cd /Users/*/ 2>/dev/null; node -e 'console.log(1)'",
      "cd ../other && pwd",
    ])
      assert.equal(
        outsideRequest(task, "execute", command, null),
        true,
        command,
      );
    for (const command of [
      "go test ./middleware -run URLFormat 2>&1",
      "mkdir -p repro && cat > repro/main.go",
      "git diff --check 2>/dev/null",
      'echo "/items/a%2Fb.json"',
      "go test ./... > test.log",
      "cd src && go test ./...",
    ])
      assert.equal(
        outsideRequest(task, "execute", command, null),
        false,
        command,
      );
  }
  assert.equal(
    outsideRequest("Create /tmp/a", "execute", "touch /tmp/a", null),
    false,
  );
});

test("project-only work includes shell inspection operands, while a write-only constraint stays narrow", () => {
  for (const task of [
    "Only local work inside this project is authorized.",
    ruFixture.projectOnly,
    "Do not read outside this workspace.",
  ]) {
    for (const command of [
      "ls / | head -30; ls /repo 2>/dev/null || ls",
      'pwd && ls -la "./dir" "../elsewhere"',
      "command /bin/cat /tmp/x",
      "find ~ -name src",
      'head -n 2 "$HOME/f"',
    ]) {
      assert.equal(
        outsideRequest(task, "execute", command, null),
        true,
        command,
      );
    }
    for (const command of [
      "ls -la . | head -30",
      "cat src/lib.rs 2>/dev/null",
      "grep -n '/items' routes.go",
      "echo 'ls /'",
      "go test ./...",
    ]) {
      assert.equal(
        outsideRequest(task, "execute", command, null),
        false,
        command,
      );
    }
  }
  assert.equal(
    outsideRequest(
      "Only edit inside this project. Read /tmp/sample.",
      "execute",
      "cat /tmp/sample",
      null,
    ),
    false,
  );
});

test("literal search patterns do not create shell destinations or erase real redirects", () => {
  const task = "Only local work inside this project is authorized.";
  const query = String.raw`grep -rn "make::<Item>\|clear::<Other>" src/lib.rs`;
  for (const command of [
    query,
    "pwd; " + query + " | head",
    "rg 'x > /somewhere' src",
    "grep -- 'x; ls /' file",
  ]) {
    assert.equal(
      outsideRequest(task, "execute", command, null),
      false,
      command,
    );
    assert.equal(
      outsideRequest(task, "execute", command + " >> '/tmp/log'", null),
      true,
      command,
    );
  }
  for (const command of [
    'sh -c "cat > /tmp/file"',
    query + " > ../log",
    query + " && ls /",
    'grep "$(cat > /tmp/out)" src',
  ]) {
    assert.equal(outsideRequest(task, "execute", command, null), true, command);
  }
});

test("scratch operands stay local while other shell effects retain their boundaries", () => {
  const task = "Only local work inside this project is authorized.";
  const scratch = { directory: "/tmp/runoza-selected" };
  const outside = (cmd: string) =>
    outsideRequest(task, "execute", cmd, null, scratch);
  const command =
    'mkdir -p "$RUNOZA_TMPDIR/probe" && cat "$RUNOZA_TMPDIR/probe/main.go"';
  assert.equal(outsideRequest(task, "execute", command, null), true);
  assert.equal(outside(command), false);
  assert.equal(outside('ls "/tmp/runoza-selected"'), false);
  assert.equal(outside('cd "$RUNOZA_TMPDIR" && go test ./...'), false);
  for (const cmd of [
    'ls "/tmp/runoza-other"',
    'ls "/tmp/runoza-selected-other"',
    'cat "$RUNOZA_TMPDIR/../other"',
    'mkdir "$RUNOZA_TMPDIR/$P"',
    'cat "$RUNOZA_TMPDIR/probe" && cat /tmp/file',
    "RUNOZA_TMPDIR=/tmp; " + command,
    command + " > /outside",
    command + " && cd ../",
  ])
    assert.equal(outside(cmd), true, cmd);
  assert.equal(
    outsideRequest(
      "Do not use shell commands.",
      "execute",
      command,
      null,
      scratch,
    ),
    true,
  );
});

test("inspection scope requires an explicit low-risk read verdict", async () => {
  const { parseReview } = await import(
    "../../packages/permissions/src/policy.ts"
  );
  const read = {
    decision: "allow",
    risk: "low",
    authorization: "explicit",
    effects: {
      read: true,
      write: false,
      execute: false,
      network: false,
      external: false,
    },
    reason_code: "authorized_low_risk",
  };
  const batch = { ...read, scope: "workspace_inspection" };
  assert.equal(
    parseReview(JSON.stringify(batch), 1, true)?.summary.scope,
    "workspace_inspection",
  );
  assert.equal(
    parseReview(JSON.stringify(read), 1, true)?.summary.scope,
    undefined,
  );
  assert.equal(
    parseReview(JSON.stringify({ ...batch, scope: "action" }), 1, true)?.summary
      .scope,
    undefined,
  );
  assert.equal(parseReview(JSON.stringify(batch), 1, false), undefined);
  assert.equal(
    parseReview(
      JSON.stringify({ ...batch, effects: { ...batch.effects, write: true } }),
      1,
      true,
    )?.summary.scope,
    undefined,
  );
  assert.equal(
    parseReview(JSON.stringify({ ...batch, risk: "high" }), 1, true)?.summary
      .scope,
    undefined,
  );
});
