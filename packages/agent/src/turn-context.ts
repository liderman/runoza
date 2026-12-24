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
  const live =
    /(?<![\p{L}\p{N}_])(?:врем[яе]|который час|часов|дат[ау]|сегодня|time|today|date|clock)(?![\p{L}\p{N}_])/iu.test(
      request,
    );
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
  const action =
    /^(?:(?:пожалуйста|давай|теперь|please|now)[, ]+)*(?:найди(?:те)?|поищи(?:те)?|ищи(?:те)?|проверь(?:те)?|загугли|посмотри(?:те)?|используй|search|find|look up|check|use|google)(?:\s|$|[.!?,])/iu;
  const online =
    /(?:в интернет(?:е|у)?(?:\s|$|[.,?!])|в сети(?:\s|$|[.,?!])|по интернету|веб[- ]?поиск|через поисковик|\b(?:web_search|online|the internet|the web|web search)\b)/iu;
  const news =
    /(?:новост|событи[яйе] в мире|мировые события|\b(?:news|current events|world events|latest developments)\b)/iu;
  const dated =
    /(?:\b(?:19|20)\d\d\b|сегодня|вчера|недел|последн|актуальн|\b(?:today|yesterday|latest|recent|week)\b)/iu;
  return (
    action.test(text) &&
    (online.test(text) ||
      (news.test(text) && dated.test(text)) ||
      /^(?:загугли|google)\s/iu.test(text))
  );
}
function restricted(text: string) {
  return (
    !searchQueryAllowed("public", text, []) ||
    /(?:не (?:надо |нужно )?(?:ищи|гугли|используй|выходи|проверяй)|без (?:сети|поиска|интернета)|в (?:файл|проект|репозитор|логах|журнал|папке|чате|браузер|календар|почте)|на диске|из (?:файл|вложен)|только (?:по|из)|локальн|\b(?:offline|without|don't|do not|local|workspace|repository|logs?|files?|calendar|browser|mcp)\b)/iu.test(
      text,
    )
  );
}
export function requiresWebSearch(
  request: string,
  history: readonly { role: string; content: string }[],
) {
  const text = request.trim().normalize("NFKC").replace(/\s+/gu, " ");
  if (restricted(text)) return false;
  if (publicLookup(text)) return true;
  if (
    !/^(?:ищи|поищи|найди|search|look it up)(?: уже| again| now)?[.! ]*$/iu.test(
      text,
    )
  )
    return false;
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
    /(?:аудит|перепроверь|проверь|сверь|проанализируй|ревью|\b(?:audit|review|verify|recheck|inspect)\b)/iu.test(
      text,
    ) &&
    (/(?:исходник|исходн\p{L}*\s+код|по коду проекта|\b(?:source files?|source code|codebase)\b)/iu.test(
      text,
    ) ||
      (/(?:репозитори|\b(?:repository|repo)\b)/iu.test(text) &&
        /(?:реализаци|аудит кода|ревью кода|\b(?:implementation|code review|code audit)\b)/iu.test(
          text,
        ))) &&
    !/(?:не (?:читай|открывай (?:файл|проект)|используй (?:файл|инструмент)|обращайся|просматривай|проверяй)|без (?:инструмент|чтения|доступа)|по (?:памяти|истории|переписке)|только (?:по |этот )?(?:diff|патч|текст|фрагмент|git|описани)|\b(?:no tools|without (?:tools|reading|access)|(?:do not|don't|never) (?:read|access|inspect|use tools)|(?:provided|pasted|attached) (?:patch|diff|code|files?)|from memory|git only)\b)/iu.test(
      text,
    )
  );
}

export function fileOnlyAudit(text: string) {
  return (
    requiresSourceAudit(text) &&
    /(?:только|лишь|исключительно|\bonly)\s+[\x60"']?read_file\b(?![\x60"']?\s*(?:(?:и\s+|and\s+|,\s*)(?:\w+_|git\b|execute\b)))/iu.test(
      text,
    )
  );
}

// Apply only to an explicit response constraint. "Read only file A" and
// "change only function B" limit the task, not the format of its answer.
export function requestsBareAnswer(request: string) {
  return /(?:^|[^\p{L}])(?:ответь|верни|назови|выведи|сообщи|укажи)\s+(?:мне\s+)?(?:только|исключительно)\s+|\b(?:return|reply(?: with)?|answer(?: with)?|respond with|output|print)\s+(?:only|just)\s+/iu.test(
    request,
  );
}

// A tool preference narrows the initial model menu only. The runtime still
// checks permissions on every call, including calls from a resumed round.
export function initialWorkspaceTool(request: string) {
  const text = request.trim().normalize("NFKC").replace(/\s+/gu, " ");
  if (
    /^(?:(?:пожалуйста|please)[, ]+)?(?:прочитай(?:те)?|read) (?:(?:файл|the file) )?[`"']?[\p{L}\p{N}_-][\p{L}\p{N}_.-]*\.[\p{L}\p{N}]{1,12}[`"']?(?=[.,!?;:]?(?: |$))/iu.test(
      text,
    ) &&
    !/(?:терминал|команд|не (?:используй|читай)|без инструмент|\b(?:shell|execute|bash|terminal|without tools|do not use|don't use)\b)/iu.test(
      text,
    )
  )
    return "read_file";
  if (
    /^(?:(?:пожалуйста|please)[, ]+)?(?:найди(?:те)?|поищи(?:те)?|ищи|используй(?:те)?|search|find|use) /iu.test(
      text,
    ) &&
    /(?:через|с помощью|используй(?:те)?|\busing|\bvia|\buse) [`"']?workspace_search\b/iu.test(
      text,
    ) &&
    !/(?:^| )(?:не|без|not|never|don't|without|avoid|сначала|first) /iu.test(
      text.slice(0, text.search(/workspace_search/iu)),
    )
  )
    return "workspace_search";
  return undefined;
}
