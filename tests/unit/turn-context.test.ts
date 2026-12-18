import test from "node:test";
import assert from "node:assert/strict";
import {
  currentClock,
  withClock,
  withEnvironment,
  requiresWebSearch,
  requiresSourceAudit,
  fileOnlyAudit,
} from "../../packages/agent/src/turn-context.ts";

test("the runtime date uses the client zone, handles midnight and DST, and leaves persisted prompts intact", () => {
  const instant = new Date("2026-12-12T21:01:02Z");
  assert.match(
    currentClock(undefined, instant),
    /2026-12-12, current time 21:01:02 \(UTC\)/,
  );
  assert.match(
    currentClock("Europe/Moscow", instant),
    /2026-12-13, current time 00:01:02/,
  );
  assert.match(
    currentClock("America/New_York", new Date("2026-03-08T07:01:02Z")),
    /03:01:02/,
  );
  const original = [
    { role: "developer", content: "Rules" },
    { role: "user", content: "Hello" },
  ];
  assert.deepEqual(withClock(original, "now"), [
    ...original,
    { role: "system", content: "now" },
  ]);
  assert.equal(original[0]?.content, "Rules");
  assert.deepEqual(withClock(original.slice(1), "now"), [
    original[1],
    { role: "system", content: "now" },
  ]);
});

test("focus web search on public lookups, not local tasks or old assistant claims", () => {
  const topic = "Найди события в мире за 10 декабря 2026 года";
  for (const text of [
    topic,
    "поищи в интернете",
    "Найди последние новости технологий",
    "Search the web for open source agents",
    "Find world events on December 10, 2026",
  ])
    assert.ok(requiresWebSearch(text, []), text);
  for (const text of [
    "не ищи в интернете",
    "Поищи в интернете, но не используй поиск",
    "Найди события за 2026 в логах",
    "проверь события в календаре на сегодня",
    "Найди новости в файле за 2026",
    "Найди дату в репозитории",
    "Find recent events in local logs",
    "Explain how to search the web",
    "Какая сегодня дата?",
    "Ищи уже!",
  ])
    assert.ok(!requiresWebSearch(text, []), text);
  const user = (content: string) => ({ role: "user", content });
  const followup = "ищи уже!";
  assert.ok(
    requiresWebSearch(followup, [
      user(topic),
      user("технологии"),
      user(followup),
    ]),
  );
  assert.ok(
    !requiresWebSearch(followup, [
      { role: "assistant", content: topic },
      user(followup),
    ]),
  );
  assert.ok(
    !requiresWebSearch(followup, [
      user(topic),
      user("только в файле"),
      user(followup),
    ]),
  );
});

import { codingClock } from "../../packages/agent/src/turn-context.ts";
test("coding requests reuse a short clock snapshot except for live lookups, long waits and midnight", () => {
  const t = new Date("2026-12-13T20:59:00Z");
  const clock = codingClock("Europe/Moscow", "Проверь тесты");
  const later = new Date(+t + 19000);
  assert.equal(clock(t), clock(later));
  assert.match(
    clock(new Date(+t + 61000)),
    /2026-12-14, current time 00:00:01/,
  );
  assert.match(clock(new Date(+t + 500000)), /00:07:20/);
  const live = codingClock("UTC", "Который час?");
  assert.notEqual(live(t), live(later));
});

test("fresh source audits require evidence without overriding scope", () => {
  for (const s of [
    "Проведи аудит текущих исходников, только чтение. Не открывай сайты.",
    "Перепроверь реализацию в репозитории",
    "Review the source files in this repo",
    "Review the implementation in the repository",
  ])
    assert.equal(requiresSourceAudit(s), true, s);
  for (const s of [
    "Inspect this repository.",
    "Проверь статус Git в репозитории",
    "Explain the repository layout",
    "Проверь погоду",
    "Проверь исходники без инструментов",
    "Review the pasted diff for this repository",
    "Audit the repo from memory",
    "Не читай исходники. Проверь только по истории",
    "Review this repo without reading files",
  ])
    assert.equal(requiresSourceAudit(s), false, s);
});

test("file-only audits honor the selected tools without changing mixed requests", () => {
  assert.ok(
    fileOnlyAudit(
      "Аудит исходников. Используй лишь read_file и прочитай каждый из трёх файлов полностью.",
    ),
  );
  assert.ok(fileOnlyAudit("Audit source files with only read_file."));
  assert.ok(
    !fileOnlyAudit(
      "Проверь исходники. Используй только read_file и workspace_search.",
    ),
  );
  assert.ok(
    !fileOnlyAudit("Review the codebase with read_file and git status"),
  );
});

test("the environment reuses the assignment prefix and keeps tool groups and live state separate", () => {
  const input = [
    { role: "system", content: "stable" },
    { role: "user", content: "request" },
  ];
  const first = withEnvironment(input, "scratch");
  const next = [
    ...input,
    { role: "assistant", tool_calls: [] },
    { role: "tool", content: "output" },
  ];
  const wire = withClock(withEnvironment(next, "scratch"), "budget");
  assert.deepEqual(wire.slice(0, first.length), first);
  assert.deepEqual(wire.slice(first.length), [
    ...next.slice(2),
    { role: "system", content: "budget" },
  ]);
  assert.deepEqual(
    withEnvironment(
      [...next, { role: "user", content: "new" }],
      "new snapshot",
    ).at(-1),
    { role: "system", content: "new snapshot" },
  );
  assert.equal(input.length, 2);
});
