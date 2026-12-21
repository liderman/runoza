import { createHash } from "node:crypto";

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

// A successful call can produce different output even in a tight loop
// (clocks, durations, counters). Compare inputs, never cache or skip a call.
// Keep a bounded, per-agent history of digests and durable result references.
export class ActionCycles {
  private calls: { key: string; id: string }[] = [];
  private announced = false;
  private unchangedPlans = 0;
  clear() {
    this.calls = [];
    this.announced = false;
    this.unchangedPlans = 0;
  }
  feedback(
    tool: string,
    input: unknown,
    id: string,
    failed: boolean,
    unchangedPlan: boolean,
  ) {
    if (failed || tool === "browser_wait" || tool === "wait_for_agent") {
      this.clear();
      return;
    }
    if (tool === "plan_update") {
      if (!unchangedPlan) this.clear();
      else if (++this.unchangedPlans === 3)
        return "The plan has not changed in three updates. Use the existing plan to continue or report the result.";
      return;
    }
    this.unchangedPlans = 0;
    // Display options and labels do not change what the shell runs.
    const action =
      tool === "execute" ? (input as { command: string }).command : input;
    const key = createHash("sha256")
      .update(stableInput([tool, action]))
      .digest("hex");
    const cycle = this.observe(key, id);
    if (!cycle) return;
    return (
      "Repeated successful tool sequence (" +
      cycle.period +
      " calls per cycle). Prior results for this action: " +
      cycle.previous.join(", ") +
      ". Compare what changed. If waiting for a change, allow time for it. Otherwise reuse the evidence and address a remaining requirement or answer now."
    );
  }
  observe(key: string, id: string) {
    const calls = this.calls;
    calls.push({ key, id });
    if (calls.length > 12) calls.shift();
    for (let period = 1; period * 3 <= calls.length; period++) {
      const tail = calls.slice(-3 * period);
      if (tail.some((call, i) => call.key !== tail[i % period]!.key)) continue;
      if (this.announced) return;
      this.announced = true;
      return {
        period,
        previous: [tail[period - 1]!.id, tail[2 * period - 1]!.id],
      };
    }
    this.announced = false;
  }
}

// Measure only repository inspection, never browser waits, test retries or
// service polling. Keep digests, not file contents. A write or user turn
// starts a new inspection phase.
export class InspectionHistory {
  private recent: { result: string; target: string }[] = [];
  clear() {
    this.recent = [];
  }
  // A tool that might change the workspace starts a new observation window.
  advance(tool: string, dispatched: boolean) {
    if (dispatched && !["plan_update", "skills_read"].includes(tool))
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
    const {
      query,
      mode,
      glob,
      offset,
      continueAt,
      startLine,
      endLine,
      before,
      after,
      context,
    } = args as Record<string, unknown>;
    const target = [query, glob, offset, continueAt, startLine, endLine];
    if (name === "workspace_search" && mode === "regex") target.push(mode);
    if (name === "workspace_search" && (context ?? (before || after)))
      target.push(context ?? before ?? 0, context ?? after ?? 0);
    return target.every((v) => v === undefined)
      ? path
      : path + " " + JSON.stringify(target);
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
