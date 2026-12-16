import { PackageChecks, TestBaselines } from "./verification.ts";
import { maskedVerification, runnerCount } from "./loop-guard.ts";

export const implementationGuidance =
  "Review implementation claims, including previous answers, against the current workspace. Trace behavior from caller through contract, adapters and registration to the running implementation. Search tracked sources across languages and extensions (including JS, CJS, MJS and native entry points), not only declarations. Check what happens when the capability is absent or fails. Keep unavailable controls labelled and fail visibly. Preserve security boundaries and never add a general execution bridge as a shortcut. Inspect assertions. Identify a case that would fail with the dependency disconnected and exercise both success and failure. Add focused regression tests when authorized. A UI mock, type check or passing suite alone cannot establish that the real operation occurred. Verify an observable effect through the actual boundary when safe and permitted. In an audit do not change files. Separate new tests from existing tests, distinguish inspection from execution and name any unverified dependency. If a necessary link or outcome is missing, report partial progress or a blocker, never completion.";

// Bounded observations, never a proof of correctness. Only fixed phrases and
// status enums go into the system message. Source and paths stay untrusted.
const source = /\.[cm]?[jt]sx?$/i;
const testFile =
  /(?:^|\/)(?:__tests__|tests?|spec|fixtures?|__mocks__|mocks?)\/|\.(?:spec|test|mock)\./i;
const runner =
  /^(?:\w+=(?:"[^"]*"|[^\s"]+)\s+)*(?:(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:test|check)(?:[:\s]|$)|(?:npx\s+|(?:\.\/)?node_modules\/\.bin\/)?(?:vitest|jest|mocha|playwright)\b|node\s+(?:\S+\s+)*--test\b)/;
const count = /(?:\bTests\s*:?\s+[1-9]\d* passed\b|(?:ℹ|#)\s+pass [1-9]\d*\b)/;
const declaration = /\b([A-Za-z_$][\w$]{1,95})\?\s*(?::\s*)?\(/g;
const member = /\.\s*([A-Za-z_$][\w$]{1,95})\s*(?:\?\.)?\s*\(/g;
const implementation =
  /(?:^|[;{},\n])\s*(?:export\s+)?(?:async\s+)?(?:function\s+)?([A-Za-z_$][\w$]{1,95})\s*(?:\([^()]{0,500}\)\s*(?::[^;{}=\n]{1,150})?\s*\{|[:=]\s*(?:async\s*)?(?:function\b|(?:\([^()]{0,500}\)|\w{1,100})\s*=>))/g;
function facts() {
  return {
    contracts: new Set<string>(),
    calls: new Set<string>(),
    implementations: new Set<string>(),
    tests: new Set<string>(),
  };
}
type Facts = ReturnType<typeof facts>;
function collect(set: Set<string>, pattern: RegExp, body: string) {
  for (const match of body.matchAll(pattern)) {
    if (set.size >= 256) break;
    set.add(match[1]!);
  }
}
function inspect(file: Facts, body: string, test: boolean, changed: boolean) {
  if (test) {
    if (
      /\b(?:it|test)\s*\(/.test(body) &&
      /\b(?:expect|assert)\b/.test(body) &&
      !/\b(?:mock|spyOn|jest|vi\.fn)\b/.test(body)
    )
      collect(file.tests, member, body);
    return;
  }
  collect(file.implementations, implementation, body);
  if (changed) {
    collect(file.contracts, declaration, body);
    collect(file.calls, member, body);
  }
}

export class CompletionEvidence {
  readonly baselines = new TestBaselines();
  private checks = new PackageChecks();
  private files = new Map<string, Facts>();
  private edited = false;
  private editedTests = false;
  private sawFailingCase = false;
  constructor(private readonly regression = false) {}
  private get missingReproduction() {
    return (
      this.regression && this.editedTests && this.edited && !this.sawFailingCase
    );
  }
  private checked = new Set<string>();
  private testResult: "missing" | "failed" | "passed" | "inconclusive" =
    "missing";

  observe(tool: string, args: unknown, failed: boolean, output: string) {
    if (
      !["read_file", "write_file", "edit_file", "execute"].includes(tool) ||
      !args ||
      typeof args !== "object"
    )
      return;
    const a = args as {
      path?: string;
      command?: string;
      oldText?: string;
      newText?: string;
      content?: string;
      append?: boolean;
    };
    if (tool === "execute") {
      if (typeof a.command !== "string") return;
      if (this.checks.observe(a.command, output, failed))
        return this.checks.feedback();
      const command = a.command.trim().replace(/^cd [^;&|\n]+ &&\s*/, "") ?? "";
      if (!runner.test(command)) return;
      this.checked.clear();
      const clean = output.replace(/\x1b\[[\d;]*m/g, "");
      const counted =
        /^(?:npx\s+|(?:\.\/)?node_modules\/\.bin\/)?(?:jest|mocha)\b/.test(
          command,
        )
          ? !!runnerCount(command, clean)
          : count.test(clean);
      if (!this.edited) {
        if (
          !this.regression ||
          !this.editedTests ||
          maskedVerification(command, true) ||
          /[;\n]|\|\||&&/.test(command)
        )
          return;
        // A nonzero process exit alone can be a build or setup error. Even
        // a real failing case is only evidence, never automatic attribution.
        if (
          failed &&
          /(?:\bTests\s*:?\s+[1-9]\d* failed\b|^\s*[1-9]\d* failing\b|^(?:ℹ|#)\s+fail [1-9]\d*\b)/m.test(
            clean,
          )
        ) {
          this.sawFailingCase = true;
          return "Check that the failure is the expected behavioral difference before editing the source.";
        }
        if (!failed && counted)
          return "The tests passed before any observed implementation edit. Verify that the new case ran, that the assertion actually executes in this library and that the fixture crosses the real boundary. Refine the case before editing the source or state the reproduction gap.";
        return;
      }
      this.testResult = failed
        ? "failed"
        : maskedVerification(command, true) ||
            /[;\n]|\|\||&&/.test(command) ||
            !counted
          ? "inconclusive"
          : "passed";
      if (this.testResult === "passed") {
        for (const [path, file] of this.files) {
          const name = path.split("/").pop()!;
          if (
            clean.includes(name) ||
            command
              .split(/\s+/)
              .some(
                (arg) =>
                  arg === path ||
                  (path.endsWith("/" + arg) && arg.includes(name)),
              )
          )
            for (const symbol of file.tests) this.checked.add(symbol);
        }
      }
      return;
    }
    if (typeof a.path !== "string") return;
    const path = a.path.replace(/^\.\//, "");
    if (!failed && tool !== "read_file" && /\.(?:go|rs)$/.test(path))
      this.checks.edit(path);
    if (
      failed ||
      !path ||
      !source.test(path) ||
      !["read_file", "write_file", "edit_file"].includes(tool)
    )
      return;
    if (!this.files.has(path) && this.files.size >= 128) return;
    const file = this.files.get(path) ?? facts();
    this.files.set(path, file);
    const test = testFile.test(path);
    if (tool === "read_file") {
      let body = output;
      try {
        const page = JSON.parse(output.replace(/\nExit code: 0\s*$/, ""));
        if (typeof page?.content === "string") body = page.content;
      } catch {
        /* plain text */
      }
      inspect(file, body, test, false);
      return;
    }
    this.edited ||= !test;
    this.editedTests ||= test;
    this.checked.clear();
    this.testResult = "missing";
    const removed = tool === "write_file" && !a.append ? file : facts();
    if (tool === "edit_file") inspect(removed, a.oldText ?? "", test, true);
    const previous = new Set(file.contracts);
    for (const key of Object.keys(file) as (keyof Facts)[])
      for (const symbol of removed[key]) file[key].delete(symbol);
    inspect(file, a.newText ?? a.content ?? "", test, true);
    if (tool === "edit_file") {
      // Ignore unchanged methods in the surrounding replacement.
      for (const symbol of removed.contracts)
        if (!previous.has(symbol)) file.contracts.delete(symbol);
    }
  }

  gaps() {
    const all = [...this.files.values()];
    const missing = new Set<string>(),
      untested = new Set<string>();
    for (const file of all)
      for (const symbol of file.contracts) {
        if (!all.some((other) => other !== file && other.calls.has(symbol)))
          continue;
        if (!all.some((other) => other.implementations.has(symbol)))
          missing.add(symbol);
        if (!this.checked.has(symbol)) untested.add(symbol);
      }
    return { missing, untested };
  }

  // Hold replies only for observed gaps or changed assertions. Do not
  // retract streamed text or generate additional requests on behalf of the user.
  pending() {
    const { missing, untested } = this.gaps();
    return (
      this.missingReproduction ||
      this.checks.failed ||
      this.baselines.changed ||
      missing.size > 0 ||
      untested.size > 0
    );
  }
  report(answer: string, russian: boolean) {
    const { missing, untested } = this.gaps();
    if (this.checks.failed) {
      const note = russian
        ? "**Runóza · Проверка пакета.** Остался неуспешный запуск тестов. Успех других тестов не подтверждает исправление."
        : "**Runóza · Package check.** A failed test run remains unresolved. Passing other tests does not establish that the suite passes.";
      answer = note + "\n\n" + answer;
    }
    if (this.missingReproduction) {
      const note = russian
        ? "**Runóza · Регрессия.** До правки исходников не зафиксировано падение теста JavaScript после изменения тестов. Способность нового теста обнаружить исходную ошибку не подтверждена."
        : "**Runóza · Regression.** No failing JavaScript test case was observed between changing tests and editing the implementation. Detection of the original bug is unverified.";
      answer = note + "\n\n" + answer;
    }
    if (this.baselines.changed) {
      const note = russian
        ? "**Runóza · Изменение теста.** В тестовом файле изменены или удалены исходные строки. Успех изменённых тестов сам по себе не подтверждает сохранение прежнего поведения."
        : "**Runóza · Test change.** Original lines in a test file were changed or removed. Passing the modified tests alone cannot establish compatibility with the original behavior.";
      answer = note + "\n\n" + answer;
    }
    if (!missing.size && !untested.size) return answer;
    const absent = [...missing].slice(0, 4).join(", ");
    const uncovered = [...untested].slice(0, 4).join(", ");
    const notice = russian
      ? [
          "**Runóza · Работоспособность не подтверждена.**",
          absent &&
            "В просмотренном коде не найдено тело метода (" + absent + ").",
          uncovered &&
            "Нет подтверждения запуска теста реального вызова (" +
              uncovered +
              ").",
        ]
      : [
          "**Runóza · Functionality unverified.**",
          absent &&
            "No method body observed in inspected source (" + absent + ").",
          uncovered &&
            "No matching test run observed for the real call (" +
              uncovered +
              ").",
        ];
    // Keep reports of limitations, even if they mention steps that succeeded.
    const caveat =
      /не (?:реализ|готов|подтверж|провер|работ|удалось|найден|хватает|выполн|заверш)|отсутств|частичн|ограничени|только (?:интерфейс|макет)|\b(?:unverified|incomplete|missing|partial|not|cannot|couldn't|blocked|unavailable)\b/iu;
    const claim =
      /(?:^|\s)(?:готов[оаы]?|реализовал[аи]?|(?:полностью\s+)?реализован[аоы]?|всё работает|выполнен[аоы]?|завершен[аоы]?)(?:[\s.!,:]|$)|\b(?:done|implemented|complete[d]?|fully working|ready)\b/iu;
    const plain = answer.replace(/[*_#]/g, "");
    if (
      missing.size &&
      untested.size &&
      claim.test(plain) &&
      !caveat.test(plain)
    ) {
      const details = answer
        .split("\n")
        .filter((line) => !claim.test(line.replace(/[*_#]/g, "")))
        .join("\n")
        .trim();
      return [notice.filter(Boolean).join(" "), details]
        .filter(Boolean)
        .join("\n\n");
    }
    return notice.filter(Boolean).join(" ") + "\n\n" + answer;
  }
  guidance() {
    const reminder =
      this.checks.guidance() +
      (this.missingReproduction
        ? "\nThe new test has no observed failure before the implementation edit. Verify assertion syntax against working examples and state the gap. Do not undo edits or stash work to reconstruct a baseline."
        : "") +
      (this.baselines.changed
        ? "\nA test file lost original lines. Verify preserved behavior against the original expectations before claiming compatibility. State any remaining gap."
        : "");
    if (!this.edited) return reminder;
    const { missing, untested } = this.gaps();
    return (
      reminder +
      "\nCurrent run after the latest structured source edit: recognized test runner result = " +
      this.testResult +
      ". " +
      (missing.size
        ? "No concrete implementation observed for a newly used optional method. Inspect the actual runtime source with read_file, including preload/host adapters. A silent no-op is incomplete. "
        : "") +
      (untested.size
        ? "No matching behavioral test evidence for the optional method. Inspect and run a focused non-mock test that exercises the real adapter, or explicitly mark it unverified. "
        : "") +
      "These are limited observations. Never infer functional coverage from a passed count. Respect task scope and never repeat denied actions."
    );
  }
}
