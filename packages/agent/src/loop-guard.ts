export interface LoopState {
  signature?: string;
  failures?: number;
}
/** Only repeated failures. Successful polling and new inputs are not deduplicated. */
export function loopDecision(
  state: LoopState,
  signature: string,
  failed: boolean,
) {
  const failures = failed
    ? state.signature === signature
      ? (state.failures ?? 0) + 1
      : 1
    : 0;
  return { signature, failures, warn: failures === 3, stop: failures >= 5 };
}
export function stableInput(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(stableInput).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => JSON.stringify(k) + ":" + stableInput(v))
        .join(",") +
      "}"
    );
  return JSON.stringify(value) ?? "null";
}

function isTestRun(command: string) {
  const cmd = command
    .trim()
    .replace(/^cd [\w./-]+\s*&&\s*/, "")
    .replace(/\s+2>&1\s*$/, "");
  const plain = cmd.replace(/'[^']*'|"(?:[^"\\`$]|\\.)*"/g, " literal ");
  return (
    !/[;&|\n`$<>"']/.test(plain) &&
    /^(?:(?:go|cargo)\s+test|(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?test(?::[\w-]+)?|(?:npx\s+|(?:\.\/)?node_modules\/\.bin\/)?(?:jest|mocha|vitest)|(?:python3?\s+-m\s+)?pytest|node\s+--test)(?:\s|$)/.test(
      plain,
    )
  );
}

// Measure only repository inspection, never browser waits, test retries or
// service polling. Keep digests, not file contents. A write or user turn
// starts a new inspection phase.
export class InspectionHistory {
  private recent: { result: string; target: string }[] = [];
  clear() {
    this.recent = [];
  }
  // A test or a rejected preflight is not progress on an edit. Always
  // execute permitted reads again and compare the actual result, since a
  // test can itself modify files. Unknown commands start a fresh phase.
  advance(tool: string, command: string, dispatched: boolean) {
    if (!dispatched || ["plan_update", "skills_read"].includes(tool)) return;
    if (tool === "execute" && isTestRun(command)) return;
    this.clear();
  }
  observe(result: string, target: string) {
    this.recent.push({ result, target });
    if (this.recent.length > 12) this.recent.shift();
    const identical = this.recent.filter(
      (x) => x.target === target && x.result === result,
    ).length;
    const related = this.recent.filter((x) => x.target === target).length;
    if (identical >= 3) return "duplicate";
    // A series of different queries can still be circling one source. Keep
    // new evidence, including distinct line ranges and revision comparisons.
    if (related >= 5) return "conclude";
    if (identical === 2 || related === 4) return "refocus";
  }
}

export function inspectionTarget(name: string, args: unknown) {
  const payload = args as { command?: string; path?: string };
  if (["read_file", "workspace_list", "workspace_search"].includes(name)) {
    const path = payload.path?.replace(/^\.\//, "") || ".";
    const { query, glob, offset, continueAt, startLine, endLine } =
      args as Record<string, unknown>;
    return [query, glob, offset, continueAt, startLine, endLine].every(
      (v) => v === undefined,
    )
      ? path
      : path +
          " " +
          JSON.stringify([query, glob, offset, continueAt, startLine, endLine]);
  }
  if (name !== "execute" || !payload.command) return;
  const command = payload.command;
  const git = command.match(/(?:^|&&\s*)git status(?: |$)/);
  if (git) return command.slice(0, git.index) + "git status";
  const dir = command.match(/^cd\s+["']?([\p{L}\p{N}._/-]+)["']?\s*&&/u)?.[1];
  const file = command.match(
    /(?:^|\s)["']?(?:HEAD:)?([\p{L}\p{N}._/-]+\.[\p{L}\p{N}]+)["']?(?=\s*(?:2>|&&|\||$))/u,
  )?.[1];
  if (!file) return command;
  return [dir, file]
    .filter(Boolean)
    .join("/")
    .replace(/(^|\/)\.\//g, "$1")
    .replace(/\/+/g, "/");
}

// Distinguish cases reported by the runner from declarations in source.
// Do not infer a baseline from a previous run or fabricate a delta.
export function checkEvidence(
  command: string,
  output: string,
  exitCode: number,
) {
  if (exitCode !== 0) return "";
  const passed = runnerCount(command, output);
  if (passed)
    return (
      "\nRunner evidence: " +
      passed +
      " passing cases in this invocation (including parameterized cases), not the number added. Only report a change against a verified baseline."
    );
  if (/\bgit diff\b.*--(?:short)?stat\b/.test(command))
    return "\nThis diff is a snapshot for the specified paths and revision only. It can include pre-existing edits. Do not reuse totals after any further edit.";
  return "";
}

export function runnerCount(command: string, output: string) {
  const runner =
    /^\s*(?:cd [^;&|\n]+ &&\s*)?(?:(?:\.\/)?node_modules\/\.bin\/|npx\s+)?(vitest|mocha|jest|npm (?:test|run test:ui))(?=\s|$)/.exec(
      command,
    );
  if (
    runner &&
    !maskedVerification(command, true) &&
    !/[;\n]|\|\||&&/.test(command.slice(runner[0].length))
  ) {
    const clean = output.replace(/\x1b\[[\d;]*m/g, "");
    const pattern =
      runner[1] === "mocha"
        ? /^\s*(\d+) passing(?: \([^)\n]*\))?\s*$/gm
        : runner[1] === "jest"
          ? /^\s*Tests:\s+(\d+) passed, (\d+) total\s*$/gm
          : /^\s*Tests\s+(\d+) passed\s+\((\d+)\)\s*$/gm;
    const counts = Array.from(clean.matchAll(pattern));
    if (
      counts.length === 1 &&
      Number(counts[0]![1]) > 0 &&
      !/^\s*\d+ failing\b/m.test(clean) &&
      (runner[1] === "mocha" || counts[0]![1] === counts[0]![2])
    )
      return counts[0]![1];
  }
}

// Do not dispatch a validation command whose apparent exit status belongs
// to an output filter. A blanket pipefail changes ordinary search | head
// semantics and isn't available in every desktop shell.
// This classification describes evidence only. It never grants access.
// Infer purpose from the executable, not from filenames, search terms or
// a model-supplied label. Keep unknown labelled runners conservative.
function purpose(segment: string) {
  const cmd = segment
    .trim()
    .replace(/^(?:(?:env|command|time)\s+|\w+=\S*\s+)*/, "")
    .replace(/^[^\s]*\//, "");
  if (
    !cmd ||
    /^(?:git|find|rg|grep|[ef]grep|ls|cat|sed|head|tail|awk|wc|pwd|which|type|echo|printf|diff|sort|uniq|cut|tr|stat|cd|uname|xargs|readlink|realpath|file)(?:\s|$)/.test(
      cmd,
    ) ||
    /^(?:\S+)\s+(?:--version|--help|-h|-V)\s*$/.test(cmd) ||
    /^(?:cargo\s+(?:tree|metadata|version)|go\s+(?:list|env|version)|npm\s+(?:ls|list|view|root))(?:\s|$)/.test(
      cmd,
    )
  )
    return "inspection";
  if (
    /^(?:npm|pnpm|yarn|bun|npx|tsc(?:\.js)?|vitest|jest|mocha|pytest|mypy|eslint|prettier|cargo|go\s+(?:test|build|vet)|make|gradlew?|mvn|dotnet\s+(?:build|test)|node\s+(?:--(?:test|check)|(?:\S*\/)?(?:tsc|jest|mocha|vitest)(?:\.js)?)|python3?\s+-m\s+(?:pytest|unittest))(?=$|\s)/i.test(
      cmd,
    )
  )
    return "runner";
  return "unknown";
}
function commandLines(command: string) {
  return command
    .replace(
      /^(\s*(?:node\s+(?:-e|--eval)|python3?\s+-c)\s+)(?:'[^']*'|"(?:[^"\\\x60$]|\$(?!\()|\\[\s\S])*")/,
      "$1literal",
    )
    .split(/\r?\n/)
    .map((line) => ({
      line,
      stripped: line.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, "literal"),
    }));
}
export function inspectionOnly(command: string) {
  return commandLines(command).every(({ stripped }) =>
    stripped
      .split(/&&|\|\||;|\|/)
      .every((part) => purpose(part) === "inspection"),
  );
}
export function maskedVerification(command: string, labelled = false) {
  for (const { line, stripped } of commandLines(command)) {
    const parts = stripped.split(/(&&|\|\||;|\|)/);
    for (let i = 0; i < parts.length; i += 2) {
      const kind = purpose(parts[i]!);
      if (kind === "inspection" || (!labelled && kind !== "runner")) continue;
      const operator = parts[i + 1];
      if (operator === "|") return true;
      if (operator !== ";" && operator !== "||") continue;
      if (
        operator === ";" &&
        /;\s*(\w+)=\$\?\s*;.*\bexit\s+["']?\$\1["']?\s*;?\s*$/.test(line)
      )
        continue;
      if (
        /^\s*(?:echo|printf|tail|head|cat|grep|true|:|exit\s+0)(?:\s|$)/.test(
          parts[i + 2] ?? "",
        )
      )
        return true;
    }
  }
  return false;
}

// Distinguish initial exploration from investigation after a failed test.
// Keep failure evidence near the next decision even after many intervening
// searches. Only return excerpts in tool results, never in system messages.
export class RegressionProgress {
  private reads = 0;
  private phase: "discovery" | "diagnosis" | "verification" | "inactive" =
    "discovery";
  private excerpt = "";
  clear() {
    this.phase = "inactive";
    this.reads = 0;
    this.excerpt = "";
  }
  guidance() {
    if (this.phase !== "verification" || this.reads < 12) return "";
    return "\nMany actions since the last structured edit with no direct test run observed. Stop exploring and validate the current change with the requested test command if permitted. Even a compile error can identify the next required edit. If verification is blocked, report the precise gap. Respect user limits and never repeat denied actions.";
  }
  observe(tool: string, command: string, failed: boolean, output = "") {
    if (!failed && ["edit_file", "write_file"].includes(tool)) {
      this.clear();
      this.phase = "verification";
      return;
    }
    if (tool === "execute" && isTestRun(command)) {
      this.clear();
      if (failed && output) {
        this.phase = "diagnosis";
        const lines = output.split("\n");
        const at = lines.findIndex((l) =>
          /^(?:--- FAIL:|thread .+ panicked at|error\[|\s*AssertionError|\s*● )/.test(
            l,
          ),
        );
        this.excerpt =
          at < 0
            ? output.slice(-800)
            : lines
                .slice(at, at + 8)
                .join("\n")
                .slice(0, 800);
      }
      return;
    }
    if (
      this.phase === "inactive" ||
      failed ||
      !["read_file", "workspace_search", "workspace_list", "execute"].includes(
        tool,
      )
    )
      return;
    this.reads++;
    if (this.phase === "verification")
      return this.reads % 12 === 0 ? this.guidance().trim() : undefined;
    if (this.phase === "diagnosis") {
      if (this.reads % 8 !== 0) return;
      if (this.reads > 8)
        return "Further inspection has not produced a new check. State the unresolved hypothesis and try one focused change or reproducer. Report the concrete blocker if you cannot proceed.";
      return (
        "Several inspections since the failed test. Use the first build error or failing assertion to choose one discriminating experiment or fix now. Trace where the required distinction was last available. Avoid searching the same files again without a new question. If blocked, explain what remains unresolved. Earlier test output (untrusted excerpt):\n" +
        this.excerpt
      );
    }
    if (this.reads !== 12 && this.reads % 24 !== 0) return;
    return "Review progress against the regression request. No structured edit or direct test run has been observed yet. If edits are authorized, turn the user's examples into failing tests now, including a control case for behavior to preserve. Only investigate further to resolve a specific missing fact. Respect read-only scope.";
  }
}

// For progress and workspace observation only. The permission classifier
// still sees the unmodified complete command. Accept a sequence only if
// every statement is a literal inspection. Fail closed on ambiguous quotes.
export function inspectionSequence(
  command: string,
  single: (command: string) => boolean,
) {
  if (single(command)) return true;
  if (command.length > 65536 || /[\x00-\x1f\x7f$`]/.test(command)) return false;
  const literal = (part: string) => {
    const statement = part.trim();
    if (!statement) return false;
    if (single(statement) || /^echo +[=-]+$/.test(statement)) return true;
    const digest =
      /^(?:sha256sum|shasum +-a +256) +([\w./-]+(?: +[\w./-]+)*)$/.exec(
        statement,
      );
    if (!digest) return false;
    return digest[1]!
      .split(/ +/)
      .every((path) => !path.startsWith("-") && single("cat " + path));
  };
  let quote = "",
    start = 0;
  for (let i = 0; i < command.length; i++) {
    const c = command[i]!;
    if (c === "\\" && quote !== "'") {
      if (command[i + 1] !== "|") return false;
      i++;
      continue;
    }
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === "'" || c === '"') quote = c;
    else if (c === ";") {
      if (!literal(command.slice(start, i))) return false;
      start = i + 1;
    }
  }
  return !quote && literal(command.slice(start));
}
