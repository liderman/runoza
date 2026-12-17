import { createHash } from "node:crypto";
import { maskedVerification, runnerCount } from "./loop-guard.ts";
import { isTestPath } from "./project-instructions.ts";

type Status = "failed" | "passed" | "inconclusive";
type Scope = "filtered" | "package";
type Check = {
  target: string;
  status: Status;
  buildFailed?: boolean;
  scope: Scope;
  runner: "cargo" | "go";
};

// Classify direct invocations conservatively. Never construct or dispatch a
// new command from model input. A zero exit can mean no tests were selected.
export function packageCheck(
  command: string,
  output: string,
  failed: boolean,
): Check | undefined {
  const cmd = command.trim().replace(/^cd [^;&|\n]+ &&\s*/, "");
  const runner = /^(go|cargo)\s+test(?:\s|$)/.exec(cmd)?.[1];
  if (runner !== "go" && runner !== "cargo") return;
  const args = cmd
    .replace(/\s+2>&1\s*$/, "")
    .split(/\s+/)
    .slice(2);
  const scope: Scope =
    runner === "go"
      ? args.some(
          (arg) =>
            arg.startsWith("-") &&
            !/^(?:-v|-count=\d+|-timeout=\w+)$/.test(arg),
        )
        ? "filtered"
        : "package"
      : args.every(
            (arg, i) =>
              /^(?:--lib|--locked|--offline|--frozen|--workspace|--all-features|-q|-v|--quiet|--release|-p|--package)$/.test(
                arg,
              ) ||
              (i > 0 && ["-p", "--package"].includes(args[i - 1]!)),
          )
        ? "package"
        : "filtered";
  const clean = output.replace(/\x1b\[[\d;]*m/g, "");
  const bad =
    /^(?:FAIL(?:\s|$)|--- FAIL:|test result: FAILED\b|error: test failed)/m.test(
      clean,
    );
  const positive =
    runner === "go"
      ? /^ok\s+\S+\s+(?:[\d.]+s|\(cached\))/m.test(clean) &&
        !/\[no tests to run\]/.test(clean)
      : /^test result: ok\. [1-9]\d* passed; 0 failed;/m.test(clean);
  const ambiguous = /[;\n]|&&|\|\|/.test(cmd) || maskedVerification(cmd, true);
  // Scope evidence to one working directory and package. Never include a
  // command or captured tool output in the system prompt.
  const cwd = command.trim().slice(0, -cmd.length);
  const selection: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (runner === "go") {
      if (
        /^-(?:run|skip|bench|count|timeout|parallel|cpu|shuffle)$/.test(arg)
      ) {
        i++;
        continue;
      }
      if (
        !arg.startsWith("-") ||
        /^-(?:tags|race|coverpkg|buildmode)\b/.test(arg)
      )
        selection.push(arg);
    } else if (arg === "-p" || arg === "--package") {
      selection.push("-p", args[++i] ?? "");
    } else if (
      /^--(?:lib|workspace|all-features|release|features|no-default-features|target|package)\b/.test(
        arg,
      )
    )
      selection.push(arg);
  }
  const target = createHash("sha256")
    .update(JSON.stringify([runner, cwd, selection]))
    .digest("hex");
  return {
    runner,
    target,
    scope,
    ...(failed &&
    !ambiguous &&
    /(?:\[(?:build|setup) failed\]|^error\[[A-Z]\d+\]:|^error: could not compile\b)/m.test(
      clean,
    )
      ? { buildFailed: true }
      : {}),
    status: ambiguous
      ? "inconclusive"
      : failed || bad
        ? "failed"
        : positive
          ? "passed"
          : "inconclusive",
  };
}

// Keep the first observed test file as a baseline across edits. A change to
// a newly added test is not a change to the original suite. Hash individual
// nonblank lines so a normal addition does not invalidate the baseline.
export class TestBaselines {
  private files = new Map<
    string,
    { lines: string[]; warned: boolean; changed: boolean }
  >();
  private remaining = 32768;

  inspect(path: string, before: string | null, after: string) {
    if (!isTestPath(path)) return;
    let state = this.files.get(path);
    const digest = (s: string) =>
      createHash("sha256").update(s).digest("base64");
    if (!state) {
      if (this.files.size >= 128) return;
      const lines = (before ?? "")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      if (lines.length > this.remaining) return;
      this.remaining -= lines.length;
      state = { lines: lines.map(digest), warned: false, changed: false };
      this.files.set(path, state);
    }
    const entry = state;
    const original = entry.lines;
    let i = 0;
    for (const line of after.split("\n")) {
      if (i === original.length) break;
      if (line.trim() && digest(line.trim()) === original[i]) i++;
    }
    const changed = i < original.length;
    return {
      changed,
      review() {
        if (!changed || entry.warned || entry.changed) return false;
        entry.warned = true;
        return true;
      },
      committed() {
        entry.changed = changed;
      },
    };
  }
  get changed() {
    return Array.from(this.files.values()).some((file) => file.changed);
  }
}

// A narrow green rerun cannot supersede a failed package check. Track the
// scope, never replay a command, and invalidate results on a new edit.
export class PackageChecks {
  private results = new Map<string, Check>();
  private edited = new Set<Check["runner"]>();
  private sawSource = new Set<Check["runner"]>();
  private failures = new Map<string, number>();
  private repeat = false;
  feedback() {
    if (this.repeat)
      return "The same test failed repeatedly without an observed source edit. Compare expected and actual values at the first differing step. Reconsider the approach and change the responsible code before another retry. If blocked, describe the unresolved failure.";
    const last = Array.from(this.results.values()).at(-1);
    if (
      last &&
      (last.status !== "passed" ||
        last.scope === "filtered" ||
        this.failed ||
        (this.edited.has(last.runner) && !this.sawSource.has(last.runner)))
    )
      return this.guidance().trim();
  }
  edit(path: string) {
    const runner = path.endsWith(".rs") ? "cargo" : "go";
    this.edited.add(runner);
    if (!isTestPath(path)) this.sawSource.add(runner);
    this.results.clear();
    this.failures.clear();
    this.repeat = false;
  }
  observe(command: string, output: string, failed: boolean) {
    const check = packageCheck(command, output, failed);
    if (!check) return false;
    this.repeat = false;
    // Use runner-reported failed case identities across verbosity, filters,
    // cwd and timing changes. This only changes advice, never execution.
    if (check.status === "failed") {
      const names = new Set<string>();
      for (const match of output.matchAll(
        /^\s*(?:--- FAIL: (\S+)|test (\S+) \.\.\. FAILED|---- (\S+) stdout ----)/gm,
      )) {
        const name = match[1] ?? match[2] ?? match[3]!;
        if (names.size >= 64) break;
        names.add(name);
      }
      for (const name of names) {
        const key = createHash("sha256")
          .update(check.runner + ":" + name)
          .digest("hex");
        const n = (this.failures.get(key) ?? 0) + 1;
        if (n > 1) this.repeat = true;
        if (this.failures.size < 64 || n > 1) this.failures.set(key, n);
      }
    }
    if (check.status === "passed" && check.scope === "package") {
      for (const [key, c] of this.results)
        if (c.target === check.target) this.results.delete(key);
    }
    const id =
      check.scope === "package" && check.status !== "inconclusive"
        ? check.target
        : createHash("sha256")
            .update(
              JSON.stringify([command.trim(), check.status === "inconclusive"]),
            )
            .digest("hex");
    this.results.delete(id);
    if (this.results.size >= 64) {
      const oldest = Array.from(this.results.entries()).find(
        ([, c]) => c.status !== "failed",
      );
      if (oldest) this.results.delete(oldest[0]);
    }
    if (this.results.size < 64) this.results.set(id, check);
    return true;
  }
  get failed() {
    return Array.from(this.results.values()).some((c) => c.status === "failed");
  }
  guidance() {
    const last = Array.from(this.results.values()).at(-1);
    if (!last)
      return this.edited.size
        ? "\nSource or tests changed. Re-run the requested checks on this revision."
        : "";
    if (last.buildFailed)
      return "\nThe check failed during build or setup. Inspect the first diagnostic, correct it and rerun. This alone gives no evidence that the regression assertion ran.";
    if (
      Array.from(this.results.values()).some(
        (c) => c.status === "failed" && c.scope === "package",
      )
    )
      return "\nA package test command failed on the current revision. Inspect the failure and fix regressions before completion. A filtered pass cannot clear it. Report any unrelated failures.";
    if (this.failed && last.status !== "failed")
      return "\nAn earlier test selection still has an unresolved failure. Check the original failing cases or run the affected package without a filter before claiming success.";
    const prefix =
      "\nLatest " +
      last.runner +
      " check (" +
      last.scope +
      "): " +
      last.status +
      ". ";
    if (last.status === "inconclusive")
      return (
        prefix +
        "Check the actual test selection and result. Do not equate exit zero with coverage."
      );
    if (last.status === "failed")
      return (
        prefix +
        "Use the failing example to fix the implementation. Preserve prior guarantees and existing test expectations."
      );
    if (this.edited.has(last.runner) && !this.sawSource.has(last.runner))
      return (
        prefix +
        "Only test files have structured edits so far for this runner family. A pass before a fix does not reproduce a bug. For a regression task, check that the new case ran and refine the fixture to exercise the failure or state the reproduction gap. Never weaken expected behavior."
      );
    if (
      last.scope === "filtered" &&
      this.edited.has(last.runner) &&
      !Array.from(this.results.values()).some(
        (c) =>
          c.target === last.target &&
          c.scope === "package" &&
          c.status === "passed",
      )
    )
      return (
        prefix +
        "Before finishing, if allowed, run the affected package or library's tests without the name filter to catch regressions in other callers. Keep the same package and build options. Report any limitation."
      );
    return (
      prefix +
      "Check remaining acceptance criteria and report without repeating successful work."
    );
  }
}

// A diff is a natural review boundary. Review once per distinct patch,
// regardless of how often the same command was repeated. Nothing from the
// diff is copied to higher-priority instructions or executed automatically.
export class PatchReview {
  private patches = new Set<string>();
  private checks = new Map<string, number>();
  private repeated = false;
  clear() {
    this.patches.clear();
    this.checks.clear();
    this.repeated = false;
  }
  guidance() {
    return this.repeated
      ? "\nThe same test selection has passed repeatedly alongside an identical diff. Unless repetition was requested or a specific gap remains, finish now. Summarize the verified scope, remaining failures and limitations. Repeating the same successful checks cannot establish additional coverage."
      : "";
  }
  observe(command: string, output: string, inspection = false) {
    const count = runnerCount(command, output);
    if (count || packageCheck(command, output, false)?.status === "passed") {
      const key = createHash("sha256")
        .update(JSON.stringify([command.trim(), count]))
        .digest("hex");
      if (this.checks.size < 32 || this.checks.has(key))
        this.checks.set(key, (this.checks.get(key) ?? 0) + 1);
      return this.guidance() || undefined;
    }
    if (
      !/(?:^|&&|;|\n)\s*git\s+diff(?:\s|$)/.test(command) ||
      !/^diff --git /m.test(output) ||
      !/^@@ /m.test(output)
    ) {
      if (!inspection) this.clear();
      return;
    }
    const hash = createHash("sha256").update(output).digest("hex");
    if (this.patches.has(hash)) {
      if (Array.from(this.checks.values()).some((n) => n >= 2))
        this.repeated = true;
      return this.guidance() || undefined;
    }
    if (this.patches.size >= 32) this.patches.clear();
    this.patches.add(hash);
    return "Review the displayed diff against the request using the evidence already collected. Mentally trace a counterexample: could distinct inputs or caller modes become indistinguishable? Check preserved behavior through composition, recursion and copying where applicable. For each new piece of state, trace creation, copying, merging and consumption. If a distinct public caller could lose behavior, verify that boundary with a focused case. Do not start a separate experiment without a concrete gap. If requirements are covered, report the result now.";
  }
}

// Track actual observations for each version, independently of command text.
// Only counts are appended to model context. File names and tool output are
// untrusted, and never enter the system instructions.
export class WorkEvidence {
  private revisions = new Map<string, string>();
  private edits = new Set<string>();
  private observed = new Set<string>();
  private repeated = 0;
  private checks = new Map<string, boolean>();
  private reviewed = false;
  clear() {
    this.revisions.clear();
    this.edits.clear();
    this.observed.clear();
    this.repeated = 0;
    this.checks.clear();
    this.reviewed = false;
  }
  observe(
    tool: string,
    args: unknown,
    output: string,
    failed: boolean,
    inspection: boolean,
  ) {
    const a = args as {
      path?: string;
      command?: string;
      checkLabel?: string;
      temporary?: boolean;
    };
    if (a.temporary) return;
    const digest = (s: string) => createHash("sha256").update(s).digest("hex");
    const invalidate = () => {
      this.checks.clear();
      this.observed.clear();
      this.repeated = 0;
      this.reviewed = false;
    };
    if (
      !failed &&
      a.path &&
      ["read_file", "write_file", "edit_file"].includes(tool)
    ) {
      const path = digest(a.path);
      const rev = /"sha256":"([0-9a-f]{64})"/.exec(output)?.[1];
      if (tool !== "read_file") {
        this.edits.add(path);
        invalidate();
      } else if (
        rev &&
        this.revisions.has(path) &&
        this.revisions.get(path) !== rev
      )
        invalidate();
      if (rev) this.revisions.set(path, rev);
    }
    if (tool === "execute" && a.command) {
      if (
        a.checkLabel ||
        runnerCount(a.command, output) ||
        packageCheck(a.command, output, failed)
      ) {
        this.checks.set(digest(a.command.trim()), !failed);
        this.repeated = 0;
        return;
      }
      if (
        !failed &&
        /^diff --git /m.test(output) &&
        /^@@ /m.test(output) &&
        /\bgit diff\b/.test(a.command)
      ) {
        this.reviewed = true;
        return;
      }
      if (!inspection) {
        invalidate();
        return;
      }
    }
    if (
      !failed &&
      (inspection ||
        ["read_file", "workspace_search", "workspace_list"].includes(tool))
    ) {
      const key = digest(tool + "\\0" + output);
      if (this.observed.has(key)) this.repeated++;
      else {
        this.observed.add(key);
        this.repeated = 0;
      }
    }
  }
  guidance() {
    if (this.repeated >= 2)
      return "\nRecent inspections repeated earlier evidence. Identify the missing fact before another read. Batch independent requests. File revisions are tracked automatically.";
    if (!this.edits.size) return "";
    const failed = [...this.checks.values()].filter((v) => !v).length;
    return (
      "\nStructured edits touched " +
      this.edits.size +
      " files. Observed check commands since latest change: " +
      this.checks.size +
      " (" +
      failed +
      " nonzero). Diff observed: " +
      (this.reviewed ? "yes" : "no") +
      ". Exit status alone does not establish coverage. " +
      (this.reviewed && this.checks.size && !failed
        ? "If requested behavior and compatibility are covered, summarize now."
        : "Check the remaining requirements, respecting the task scope.")
    );
  }
}
