import { languagePatterns } from "./locales/patterns.ts";
import { searchQueryAllowed } from "@runoza/permissions";

// Append the live clock at dispatch, outside the immutable journal configuration.
// A turn resumed after a long approval wait can cross midnight.
export function currentClock(timeZone = "UTC", now = new Date()) {
  const local = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const { year, month, day, hour, minute, second } = Object.fromEntries(
    local.map(({ type, value }) => [type, value]),
  );
  return `Runóza clock: today is ${year}-${month}-${day}, current time ${hour}:${minute}:${second} (${timeZone}). This is the authoritative current date. Compare dates against it, even when earlier replies disagree. Your training cutoff is not today's date.`;
}

// A timestamp at the start of the system prompt otherwise invalidates the
// provider's entire prefix cache on each tool call. Use a labelled snapshot
// for coding work, refreshed after a wait, a date change or a new request.
export function codingClock(timeZone: string | undefined, request: string) {
  let snapshot: { at: number; text: string } | undefined;
  const live = languagePatterns.timeRequest.test(request);
  const read = (now = new Date(), fresh = false) => {
    const clock = currentClock(timeZone, now);
    if (live || fresh) return clock;
    const at = now.getTime();
    if (
      !snapshot ||
      at < snapshot.at ||
      at - snapshot.at >= 300000 ||
      snapshot.text.split(",")[0] !== clock.split(",")[0]
    )
      snapshot = { at, text: clock };
    return (
      snapshot.text +
      " Time shown is a snapshot for this coding task, not a stopwatch."
    );
  };
  return read;
}

// Providers can reuse the complete previous request when the next assistant
// turn follows it verbatim. Keep the stable environment with the assignment,
// never between an assistant call and its replies. Render live state separately.
export function withEnvironment(
  messages: readonly { role?: string }[],
  environment: string,
) {
  if (!environment) return messages.slice();
  const result = messages.slice();
  // A follow-up user input must not move this immutable entry past previous tools.
  const assignment = messages.findIndex((m) => m.role === "user");
  const entry = { role: "system", content: environment };
  result.splice(assignment === -1 ? result.length : assignment + 1, 0, entry);
  return result;
}

export type WorkspaceState = {
  cwd?: string;
  directory?: string;
};
type EnvironmentState = WorkspaceState & {
  planVersion?: number;
  clock?: string;
};
type WireMessage = { role?: string; tool_call_id?: string; content?: unknown };

// Keep each fact where the model first saw it. Moving even an unchanged
// last message past the next assistant turn loses the provider's KV suffix.
// State belongs to one run, outside the durable conversation. Store no file
// contents or model messages. Transient directives and live clocks stay last.
export function environmentLog() {
  let previous: EnvironmentState = {};
  const entries: { at: number; anchor: string; content: string }[] = [];
  const anchor = (m?: WireMessage) =>
    m?.role === "tool" ? "tool:" + m.tool_call_id : (m?.role ?? "");

  return (
    messages: WireMessage[],
    state: EnvironmentState,
    advisory?: string,
  ) => {
    // After compaction or replacement, fold the current facts into one
    // fresh entry. Never insert an event inside a group of tool replies.
    if (
      entries.some(
        ({ at, anchor: key }) =>
          at > messages.length ||
          anchor(messages[at - 1]) !== key ||
          messages[at]?.role === "tool",
      ) ||
      (previous.clock && !state.clock) ||
      (previous.directory && !state.directory) ||
      (previous.cwd && !state.cwd) ||
      (previous.planVersion != null && state.planVersion == null)
    ) {
      entries.length = 0;
      previous = {};
    }

    const changes: string[] = [];
    if (state.planVersion !== previous.planVersion)
      changes.push("Plan expectedVersion=" + state.planVersion);
    if (state.cwd !== previous.cwd)
      changes.push(
        "Workspace root (initial command directory): " +
          JSON.stringify(state.cwd) +
          ". Use relative paths.",
      );
    if (state.directory !== previous.directory)
      changes.push("Temporary directory: " + JSON.stringify(state.directory));
    if (state.clock && state.clock !== previous.clock)
      changes.push(state.clock);
    // Keep a progress reminder after its completed turn, even on a retry.
    // Never edit old messages, tool data, or the declaration of a tool.
    if (advisory && entries.at(-1)?.at !== messages.length)
      changes.push(advisory);
    if (changes.length) {
      entries.push({
        at: messages.length,
        anchor: anchor(messages.at(-1)),
        content: changes.join("\n"),
      });
      previous = { ...state };
    }

    if (!entries.length) return messages;
    const result: WireMessage[] = [];
    let start = 0;
    for (const { at, content } of entries) {
      for (; start < at; start++) result.push(messages[start]!);
      result.push({ role: "system", content });
    }
    for (; start < messages.length; start++) result.push(messages[start]!);
    return result;
  };
}

export function withClock(messages: unknown[], clock: string) {
  return clock ? [...messages, { role: "system", content: clock }] : messages;
}

// Focus only high-confidence public requests. Other tasks keep normal tool
// selection, including local file searches and explicit browser operations.
function publicLookup(text: string) {
  const action = languagePatterns.lookupAction;
  const online = languagePatterns.onlineLookup;
  const news = languagePatterns.news;
  const dated = languagePatterns.datedSearch;
  return (
    action.test(text) &&
    (online.test(text) ||
      (news.test(text) && dated.test(text)) ||
      languagePatterns.directSearch.test(text))
  );
}
function restricted(text: string) {
  return (
    !searchQueryAllowed("public", text, []) ||
    languagePatterns.restrictedSearch.test(text)
  );
}
export function requiresWebSearch(
  request: string,
  history: readonly { role: string; content: string }[],
) {
  const text = request.trim().normalize("NFKC").replace(/\s+/gu, " ");
  if (restricted(text)) return false;
  if (publicLookup(text)) return true;
  if (!languagePatterns.followUpSearch.test(text)) return false;
  let remaining = 4;
  for (let i = history.length - 2; i >= 0 && remaining > 0; i--) {
    const previous = history[i]!;
    if (previous.role !== "user") continue;
    remaining--;
    const prior = previous.content.trim();
    if (restricted(prior)) return false;
    if (publicLookup(prior)) return true;
  }
  return false;
}

// A fresh source audit cannot be satisfied by an earlier assistant summary.
// Do not force file access for an explanation, a pasted diff or a prohibition.
export function requiresSourceAudit(text: string) {
  return (
    languagePatterns.auditAction.test(text) &&
    (languagePatterns.sourceCode.test(text) ||
      (languagePatterns.repository.test(text) &&
        languagePatterns.implementation.test(text))) &&
    !languagePatterns.skipAudit.test(text)
  );
}

export function fileOnlyAudit(text: string) {
  return requiresSourceAudit(text) && languagePatterns.fileOnly.test(text);
}

// Apply only to an explicit response constraint. "Read only file A" and
// "change only function B" limit the task, not the format of its answer.
export function requestsBareAnswer(request: string) {
  return languagePatterns.bareAnswer.test(request);
}

// A tool preference narrows the initial model menu only. The runtime still
// checks permissions on every call, including calls from a resumed round.
export function initialWorkspaceTool(request: string) {
  const text = request.trim().normalize("NFKC").replace(/\s+/gu, " ");
  if (
    languagePatterns.readFile.test(text) &&
    !languagePatterns.skipRead.test(text)
  )
    return "read_file";
  if (
    languagePatterns.searchFiles.test(text) &&
    languagePatterns.explicitSearch.test(text) &&
    !languagePatterns.negatedSearch.test(
      text.slice(0, text.search(/workspace_search/iu)),
    )
  )
    return "workspace_search";
  return undefined;
}
