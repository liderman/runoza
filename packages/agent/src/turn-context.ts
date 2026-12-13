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
    /(?:врем[яе]|который час|часов|дат[ау]|сегодня|time\b|today|date\b|clock\b)/iu.test(
      request,
    );
  return (now = new Date(), fresh = false) => {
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
}

export function withClock(messages: unknown[], clock: string) {
  const first = messages[0] as { role?: string; content?: unknown } | undefined;
  if (
    (first?.role === "system" || first?.role === "developer") &&
    typeof first.content === "string"
  )
    return [
      { ...first, content: first.content + "\n\n" + clock },
      ...messages.slice(1),
    ];
  return [{ role: "system", content: clock }, ...messages];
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
