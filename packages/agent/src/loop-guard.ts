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

// Measure only repository inspection, never browser waits, test retries or
// service polling. Keep digests, not file contents. A write or user turn
// starts a new inspection phase.
export class InspectionHistory {
  private recent: { result: string; target: string }[] = [];
  clear() {
    this.recent = [];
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
  if (["read_file", "workspace_list", "workspace_search"].includes(name))
    return payload.path?.replace(/^\.\//, "") || ".";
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
  if (/(?:^|\s)(?:vitest|npm (?:test|run test:ui))(?=\s|$)/.test(command)) {
    const clean = output.replace(/\x1b\[[\d;]*m/g, "");
    const counts = Array.from(
      clean.matchAll(/^\s*Tests\s+(\d+) passed\s+\((\d+)\)\s*$/gm),
    );
    if (counts.length === 1 && counts[0]![1] === counts[0]![2])
      return (
        "\nRunner evidence: " +
        counts[0]![1] +
        " passing cases in this invocation (including parameterized cases), not the number added. Only report a change against a verified baseline."
      );
  }
  if (/\bgit diff\b.*--(?:short)?stat\b/.test(command))
    return "\nThis diff is a snapshot for the specified paths and revision only. It can include pre-existing edits. Do not reuse totals after any further edit.";
  return "";
}

// Do not dispatch a validation command whose apparent exit status belongs
// to an output filter. A blanket pipefail changes ordinary search | head
// semantics and isn't available in every desktop shell.
export function maskedVerification(command: string, labelled = false) {
  const check =
    /(?:^|[\s;&|/])(?:npm|pnpm|yarn|bun|npx|tsc(?:\.js)?|vitest|jest|pytest|mypy|eslint|prettier|cargo|go\s+test|make|gradlew?|mvn|dotnet\s+(?:build|test)|node\s+--(?:test|check)|python3?\s+-m\s+(?:pytest|unittest))(?=$|[\s;&|])/i;
  const pipe = /(?:^|[^|])\|(?!\|)/;
  for (const line of command.split(/\r?\n/)) {
    const stripped = line.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, " literal ");
    const ignored = /\|\|\s*(?:true|:|exit\s+0)(?:\s|;|$)/;
    if (labelled && (pipe.test(stripped) || ignored.test(stripped)))
      return true;
    if (check.test(stripped) && ignored.test(stripped)) return true;
    for (const segment of stripped.split(/&&|\|\||;/)) {
      if (/^\s*(?:grep|rg|cat|echo|ls|which|command)\s/.test(segment)) continue;
      const match = check.exec(segment);
      if (match && pipe.test(segment.slice(match.index))) return true;
    }
  }
  return false;
}
