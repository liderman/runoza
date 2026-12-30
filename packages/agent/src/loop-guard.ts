import { createHash } from "node:crypto";
import type { Message } from "@earendil-works/pi-ai";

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

// Compare a small, contiguous run of single-command turns. A shared exit
// status is not evidence. Batches, user input, other actions, and failures
// are boundaries. Never skip execution or change the tool's actual response.
function commandTurn(messages: readonly Message[], end: number) {
  const result = messages[end - 1];
  const request = messages[end - 2];
  if (
    result?.role !== "toolResult" ||
    result.toolName !== "execute" ||
    result.isError ||
    request?.role !== "assistant"
  )
    return;
  const calls = request.content.filter((part) => part.type === "toolCall");
  const call = calls[0];
  const part = result.content[0];
  if (
    calls.length !== 1 ||
    call?.id !== result.toolCallId ||
    call.name !== "execute" ||
    part?.type !== "text"
  )
    return;
  const command = call.arguments.command;
  if (
    typeof command !== "string" ||
    !command ||
    command.length > 8192 ||
    part.text.length > 8192
  )
    return;
  const output = part.text.replace(/\nExit code: \d+$/, "").trim();
  if (!output) return;
  return { command, output };
}

// Estimate novelty against observations from the current streak. Formatting
// and order can change without adding information. This is advisory only:
// token overlap is not semantic equality, and must never authorize a call.
function terms(text: string) {
  return new Set(text.match(/[\p{L}\p{N}_]+/gu));
}

function familiar(current: Set<string>, seen: Set<string>) {
  let shared = 0;
  for (const word of current) if (seen.has(word)) shared++;
  return shared >= 3 && shared >= 0.75 * current.size;
}

function repeatedObservation(messages: readonly Message[], end: number) {
  const latest = commandTurn(messages, end);
  if (!latest) return false;
  const inputs = new Set<string>(),
    outputs = new Set<string>();
  let count = 0;
  while (count < 6) {
    const prior = commandTurn(messages, end - 2 * (count + 1));
    if (!prior) break;
    // Exact calls already have their own cycle guard, including polling.
    if (!count && prior.command === latest.command) return false;
    for (const word of terms(prior.command)) inputs.add(word);
    for (const word of terms(prior.output)) outputs.add(word);
    count++;
  }
  return (
    count >= 2 &&
    familiar(terms(latest.command), inputs) &&
    familiar(terms(latest.output), outputs)
  );
}

// A single batch is not a loop. Count at most one visit to each source per
// turn. Give renamed questions more latitude than exact repetitions.
export function imageAdvisory(
  messages: readonly Message[],
  payload?: Record<string, unknown>,
) {
  const counts = new Map<string, number>();
  const questions = new Map<string, number>();
  let end = messages.length;
  const start = Math.max(0, end - 48);
  while (end > start) {
    const latest = end === messages.length;
    const results = new Map<string, string>();
    while (end > start) {
      const result = messages[end - 1];
      if (result?.role !== "toolResult" || result.isError) break;
      results.set(result.toolCallId, result.toolName);
      end--;
    }
    const request = messages[--end];
    if (!results.size || request?.role !== "assistant") break;
    const calls = request.content.filter((part) => part.type === "toolCall");
    if (
      calls.length !== results.size ||
      calls.some((call) => results.get(call.id) !== call.name)
    )
      break;
    const visited = new Set<string>();
    const asked = new Set<string>();
    for (const call of calls) {
      if (call.name !== "analyze_image") continue;
      const { imageId, question, referenceIds, focus } = call.arguments;
      if (typeof imageId !== "string" || typeof question !== "string") continue;
      const source = JSON.stringify([imageId, referenceIds ?? []]);
      const exact = JSON.stringify([source, question.trim(), focus]);
      if (!latest && !counts.has(source)) continue;
      if (!visited.has(source))
        counts.set(source, (counts.get(source) ?? 0) + 1);
      if (!asked.has(exact) && (latest || questions.has(exact)))
        questions.set(exact, (questions.get(exact) ?? 0) + 1);
      visited.add(source);
      asked.add(exact);
    }
    // A user turn, failure, or a full turn without analysis breaks the streak.
    if (!calls.some((c) => c.name === "analyze_image")) break;
  }
  const totals = [...counts.values()];
  const repeated = totals.some((n) => n >= 5);
  const sameQuestion = [...questions.values()].some((total) => total >= 3);
  const sameBatch = totals.length >= 3 && totals.every((n) => n >= 3);
  if (repeated || sameQuestion || sameBatch) {
    const advice = repeated
      ? "Repeated inspection of the same source. Stop sweeping arbitrary crops. Consolidate supported observations now, identify unresolved details and continue independent work. Do not select a disputed reading by guesswork."
      : "Several views of the same source have been inspected. Reconcile the evidence now. Check units, scale and orientation. If inconclusive, mark it uncertain and move on to other sources or the next task. Avoid blind crop searches.";
    // Modify only this provider request. A new task, any intervening
    // non-vision turn or failed tool restores the full catalog. Never remove
    // a required tool or leave an empty catalog.
    if (
      payload &&
      (!payload.tool_choice || payload.tool_choice === "auto") &&
      Array.isArray(payload.tools)
    ) {
      const remaining = payload.tools.filter(
        (t) => (t?.function?.name ?? t?.name) !== "analyze_image",
      );
      if (remaining.length && remaining.length < payload.tools.length) {
        payload.tools = remaining;
        return (
          advice +
          " Image analysis is paused for this turn. Do not delegate a repeat. Use the existing observations or report what could not be verified."
        );
      }
    }
    return advice;
  }
  if (totals.filter((n) => n >= 2).length >= 3)
    return "Multiple sources have already had a second inspection. Reconcile their results before more calls. Do not repeat the entire batch. Check only a specific disputed detail that changes the outcome. Keep assumptions explicit and proceed with the remaining work.";
}

export function shellAdvisory(messages: readonly Message[]) {
  // A stall may start at any point in a long sequence. Advise on its
  // leading edge and once more after three further low-novelty turns.
  // Derive both edges from bounded history so retries are idempotent.
  let consecutive = 0;
  while (
    consecutive < 5 &&
    repeatedObservation(messages, messages.length - 2 * consecutive)
  )
    consecutive++;
  if (consecutive === 1)
    return "Recent command variations returned nearly the same evidence. Reuse it. Identify what is still unknown before another command, or proceed with the requested change or answer.";
  if (consecutive === 4)
    return "The same command pattern is continuing without clear progress. Change approach now. Use the existing observations to act, wait for a real state change if necessary, or explain the specific blocker.";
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
