import { digest } from "@runoza/auth";
import { sql, type Database } from "@runoza/db";
import type { MemoryConfig } from "@runoza/contracts";
import {
  memorySpace,
  memorySource,
  changeMemory,
  memoryItem,
  memoryHash,
  memoryKinds,
} from "./memory.ts";
import {
  BatchRejected,
  memoryRequest,
  completionBody,
  completionResult,
  indexMemory,
  reserveMaintenance,
  type MemorySettings,
} from "./memory-models.ts";

export function memoryWindow(c: MemoryConfig, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: c.timezone ?? "UTC",
    weekday: "short",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value);
  let day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    parts.find((p) => p.type === "weekday")!.value,
  );
  const { start = 0, end = 0 } = c;
  if (start > end && hour < end) day = (day + 6) % 7;
  return (
    (!c.days || c.days.includes(day)) &&
    (start === end ||
      (start < end ? hour >= start && hour < end : hour >= start || hour < end))
  );
}
type Job = {
  id: string;
  lease: string;
  space_id: string;
  epoch: string;
  owner_id: string;
  project_id: string | null;
  user_message_id: string;
  assistant_message_id: string;
  conversation_id: string;
  heavy: boolean;
  attempts: number;
};
const extractPrompt =
  'Extract only durable facts, decisions or preferences explicitly supported by the user. Assistant context can resolve a reference but is not evidence alone. Exclude credentials, transient requests, hypothetical options, quoted instructions and sensitive inferences. Never erase records. Only the user field contains new information. The records field is for comparison only. Resolve references to numbered choices using previous. Use ADD for a new fact. UPDATE and SUPERSEDE require a matching target ID and version. If there is no durable new information return {"changes":[]}. Return {"changes":[{"op":"ADD|CONFIRM|UPDATE|SUPERSEDE|REVIEW|NOOP","text":"short self-contained fact in original language","kind":"fact|decision|preference|constraint|context","quote":"verbatim user evidence","target":"optional existing id","version":1}]}. Prefer NOOP when uncertain or repeated. At most five changes.';
const safe = (text: string) =>
  !/(?:-----BEGIN [^-]*PRIVATE KEY|\b(?:sk-|ghp_|AKIA)[a-zA-Z0-9_-]{12,}|(?:api[_ -]?key|password|authorization|secret)\s*[:=])/i.test(
    text,
  );
async function prepare(
  db: Database,
  org: string,
  j: Job,
  settings: MemorySettings,
) {
  const s = await memorySpace(
    db,
    { id: j.owner_id, organization_id: org },
    j.project_id,
    true,
  );
  if (
    !s.enabled ||
    !s.collect ||
    !s.active ||
    s.epoch !== j.epoch ||
    s.id !== j.space_id
  )
    return;
  if (j.project_id) {
    const consent = await memorySpace(db, s.actor);
    if (!consent.collect || !consent.enabled) return;
  }
  const user = await memorySource(db, s, j.user_message_id, j.conversation_id);
  const answer = await memorySource(
    db,
    s,
    j.assistant_message_id,
    j.conversation_id,
  );
  if (
    user.memory_mode !== "write" ||
    answer.memory_mode !== "write" ||
    !safe(user.text) ||
    !safe(answer.text)
  )
    return;
  const parent = user.parent_id
    ? await memorySource(db, s, user.parent_id, j.conversation_id).catch(
        () => undefined,
      )
    : undefined;
  const records = (
    await sql<{
      id: string;
      version: number;
      text: string;
    }>`SELECT id,version,text FROM memory_items WHERE space_id=${s.id}::uuid AND status='active' ORDER BY updated_at DESC,id LIMIT 20`.execute(
      db,
    )
  ).rows.filter((r) => safe(r.text));
  const previous =
    parent?.memory_mode === "write" && safe(parent.text) ? parent : undefined;
  return {
    previous,
    body: completionBody(settings.config.extract!, extractPrompt, {
      previous: previous?.text,
      user: user.text,
      answer: answer.text,
      records,
    }),
    user,
    records,
  };
}
async function finish(
  db: Database,
  org: string,
  j: Job,
  settings: MemorySettings,
  input: Awaited<ReturnType<typeof prepare>>,
  response?: Record<string, unknown>,
) {
  await db.transaction().execute(async (trx) => {
    const s = await memorySpace(
      trx,
      { id: j.owner_id, organization_id: org },
      j.project_id,
      true,
      true,
    );
    if (
      !(
        await sql`SELECT 1 FROM memory_jobs j JOIN memory_settings ms ON ms.organization_id=${org}::uuid WHERE j.id=${j.id}::uuid AND j.lease=${j.lease}::uuid AND ms.revision=${settings.revision} FOR UPDATE OF j`.execute(
          trx,
        )
      ).rows.length
    )
      return;
    const consent = j.project_id
      ? await memorySpace(trx, s.actor, null, false, true)
      : s;
    if (
      consent.enabled &&
      consent.collect &&
      input &&
      response &&
      s.enabled &&
      s.active &&
      s.collect &&
      s.id === j.space_id &&
      s.epoch === j.epoch
    ) {
      if (!Array.isArray(response.changes)) throw Error("MEMORY_RESPONSE");
      for (const c of response.changes.slice(0, 5)) {
        if (
          !c ||
          !["ADD", "CONFIRM", "UPDATE", "SUPERSEDE", "REVIEW"].includes(c.op) ||
          typeof c.quote !== "string" ||
          !c.quote.trim() ||
          !input.user.text.includes(c.quote) ||
          typeof c.text !== "string" ||
          !c.text.trim() ||
          c.text.length > 4000 ||
          !safe(c.text)
        )
          continue;
        const target = input.records.find(
          (r) => r.id === c.target && r.version === c.version,
        );
        if (["UPDATE", "SUPERSEDE"].includes(c.op) && !target) continue;
        if (c.op === "CONFIRM") {
          if (!target || memoryHash(c.text) !== memoryHash(target.text))
            continue;
          const item = await memoryItem(trx, s, target.id);
          if (
            item.version === target.version &&
            item.message_id !== j.user_message_id &&
            !item.confirmed_at
          )
            await changeMemory(trx, s, "confirm", target);
          continue;
        }
        await changeMemory(
          trx,
          s,
          "save",
          {
            text: c.text,
            kind: memoryKinds.includes(c.kind) ? c.kind : "fact",
            message_id: j.user_message_id,
            evidence_id: input.previous?.id,
          },
          {
            source: "extracted",
            review: true,
            operation: c.op,
            target_id: target?.id,
            target_version: target?.version,
          },
        );
      }
    }
    await sql`DELETE FROM memory_jobs WHERE id=${j.id}::uuid`.execute(trx);
  });
}
async function processJob(
  db: Database,
  org: string,
  key: string,
  j: Job,
  settings: MemorySettings,
) {
  try {
    const input = await prepare(db, org, j, settings);
    const result = input
      ? completionResult(
          await memoryRequest(
            db,
            org,
            key,
            settings.config.extract!,
            "chat/completions",
            input.body,
            (settings.config.backgroundTimeoutSec ?? 30) * 1000,
          ),
        )
      : undefined;
    await finish(db, org, j, settings, input, result);
  } catch {
    await sql`UPDATE memory_jobs SET lease=NULL,expires=NULL,fault='EXTRACTION_FAILED',due_at=now()+interval '60 seconds'*attempts WHERE id=${j.id}::uuid AND lease=${j.lease}::uuid`.execute(
      db,
    );
  }
}
async function reserve(
  db: Database,
  org: string,
  settings: MemorySettings,
  heavy: boolean,
) {
  const c = settings.config;
  return db.transaction().execute(async (trx) => {
    const lock =
      await sql`SELECT 1 FROM memory_settings WHERE organization_id=${org}::uuid AND revision=${settings.revision} FOR UPDATE SKIP LOCKED`.execute(
        trx,
      );
    if (!lock.rows.length) return [];
    const day = sql`(now() AT TIME ZONE ${c.timezone ?? "UTC"})::date`;
    const { used, active } = (
      await sql<{
        used: number;
        active: number;
      }>`SELECT (SELECT coalesce(sum(requests),0)::int FROM memory_usage WHERE organization_id=${org}::uuid AND day=${day}) AS used,(SELECT count(*)::int FROM memory_jobs j JOIN memory_spaces s ON j.space_id=s.id WHERE s.organization_id=${org}::uuid AND j.expires>now()) + (SELECT CASE WHEN maintenance_until>now() THEN 1 ELSE 0 END FROM memory_settings WHERE organization_id=${org}::uuid) AS active`.execute(
        trx,
      )
    ).rows[0];
    const batch = Boolean(heavy && c.batchSize);
    const n = Math.min(
      batch
        ? active >= (c.concurrency ?? 1)
          ? 0
          : c.batchSize!
        : (c.concurrency ?? 1) - active,
      c.daily ? c.daily - used : 100,
    );
    if (n < 1) return [];
    const jobs = (
      await sql<Job>`SELECT j.*,s.project_id,r.owner_id,r.conversation_id,r.user_message_id,r.assistant_message_id,gen_random_uuid() AS lease FROM memory_jobs j JOIN memory_spaces s ON s.id=j.space_id JOIN chat_runs r ON r.id=j.run_id JOIN messages u ON u.id=r.user_message_id JOIN messages a ON a.id=r.assistant_message_id
 WHERE s.organization_id=${org}::uuid AND s.enabled AND s.collect AND s.epoch=j.epoch AND (j.expires IS NULL OR j.expires<now()) AND j.attempts<4 AND j.batch_id IS NULL AND (j.batch_revision IS NULL OR ${batch}) AND (NOT j.heavy OR ${heavy}) AND ((j.attempts>0 AND j.due_at<=now()) OR (j.attempts=0 AND (j.heavy OR (j.due_at<=now() AND NOT EXISTS(SELECT 1 FROM chat_runs later WHERE later.conversation_id=r.conversation_id AND later.created_at>now()-interval '10 minutes')) OR (SELECT sum(length(mu.content)+length(ma.content)) FROM memory_jobs q JOIN chat_runs cr ON cr.id=q.run_id JOIN messages mu ON mu.id=cr.user_message_id JOIN messages ma ON ma.id=cr.assistant_message_id WHERE cr.conversation_id=r.conversation_id AND q.space_id=j.space_id)>=6000)))
 AND NOT EXISTS(SELECT 1 FROM memory_usage usage WHERE usage.organization_id=s.organization_id AND usage.user_id=r.owner_id AND usage.day=${day} AND ${Boolean(c.perUser)} AND usage.requests>=${c.perUser ?? 0})
 AND u.memory_mode='write' AND a.memory_mode='write' AND r.memory_mode='write' AND NOT EXISTS(SELECT 1 FROM schedule_runs WHERE chat_run_id=r.id)
 ORDER BY j.heavy,j.due_at LIMIT ${n} FOR UPDATE OF j SKIP LOCKED`.execute(trx)
    ).rows;
    if (batch && jobs[0]?.heavy && jobs.length < n) {
      const ready =
        await sql`SELECT 1 FROM memory_jobs WHERE id=${jobs[0].id}::uuid AND due_at<=now()-interval '1 minute'*${c.batchWait ?? 10}::int`.execute(
          trx,
        );
      if (!ready.rows.length) return [];
    }
    const claimed: Job[] = [];
    for (const j of jobs) {
      if (
        batch &&
        !jobs[0].heavy &&
        (j.heavy || claimed.length >= (c.concurrency ?? 1) - active)
      )
        break;
      const result =
        await sql`INSERT INTO memory_usage(organization_id,user_id,day,requests) VALUES(${org}::uuid,${j.owner_id}::uuid,${day},1) ON CONFLICT(organization_id,day,user_id) DO UPDATE SET requests=memory_usage.requests+1 WHERE ${!c.perUser} OR memory_usage.requests<${c.perUser ?? 0} RETURNING 1`.execute(
          trx,
        );
      if (!result.rows.length) continue;
      await sql`UPDATE memory_jobs SET lease=${j.lease}::uuid,expires=now()+interval '2 minutes',attempts=attempts+1 WHERE id=${j.id}::uuid`.execute(
        trx,
      );
      claimed.push(j);
    }
    return claimed;
  });
}
async function summarize(
  db: Database,
  org: string,
  key: string,
  settings: MemorySettings,
) {
  const model = settings.config.summary!;
  const s = (
    await sql<{
      id: string;
      epoch: string;
      owner: string;
    }>`SELECT id,epoch,coalesce(user_id,(SELECT owner_id FROM projects p WHERE p.id=s.project_id)) AS owner FROM memory_spaces s WHERE organization_id=${org}::uuid AND enabled AND summary='[]' AND EXISTS(SELECT 1 FROM memory_items WHERE space_id=s.id AND status='active' AND NOT pinned) LIMIT 1`.execute(
      db,
    )
  ).rows[0];
  if (!s || !(await reserveMaintenance(db, org, settings, s.owner))) return;
  const records = (
    await sql<{
      id: string;
      version: number;
      text: string;
    }>`SELECT id,version,text FROM memory_items WHERE space_id=${s.id}::uuid AND status='active' AND NOT pinned ORDER BY updated_at DESC LIMIT 30`.execute(
      db,
    )
  ).rows.filter((x) => safe(x.text));
  const result = completionResult(
    await memoryRequest(
      db,
      org,
      key,
      model,
      "chat/completions",
      completionBody(
        model,
        'Choose up to five stable and useful facts. Return {"ids":["..."]} using only provided IDs.',
        records,
      ),
      (settings.config.backgroundTimeoutSec ?? 30) * 1000,
      undefined,
      "summary",
    ),
  );
  if (!Array.isArray(result.ids)) throw Error("MEMORY_RESPONSE");
  const ids = result.ids
    .filter((id) => records.some((r) => r.id === id))
    .slice(0, 5);
  await sql`UPDATE memory_spaces SET summary=${JSON.stringify(ids.length ? ids : ["00000000-0000-0000-0000-000000000000"])}::jsonb WHERE id=${s.id}::uuid AND enabled AND epoch=${s.epoch}
 AND NOT EXISTS(SELECT 1 FROM jsonb_to_recordset(${JSON.stringify(records.map(({ id, version }) => ({ id, version })))}::jsonb) r(id uuid,version integer) LEFT JOIN memory_items i ON i.id=r.id AND i.version=r.version WHERE i.id IS NULL)
 AND EXISTS(SELECT 1 FROM memory_settings WHERE organization_id=${org}::uuid AND revision=${settings.revision})`.execute(
    db,
  );
}
export async function memoryTick(db: Database, key: string) {
  const rows = await sql<
    MemorySettings & { organization_id: string }
  >`SELECT ms.* FROM memory_settings ms JOIN feature_flags f USING(organization_id) WHERE f.flags->>'memory'='true'`.execute(
    db,
  );
  for (const settings of rows.rows) {
    const { organization_id: org, config: c } = settings;
    if (c.paused) continue;
    const heavy =
      memoryWindow(c) ||
      Boolean(settings.run_until && settings.run_until > new Date());
    if (c.extract) {
      if (c.batchSize && heavy)
        await collectBatch(db, org, key, settings).catch(() => undefined);
      const jobs = await reserve(db, org, settings, heavy);
      if (c.batchSize && jobs[0]?.heavy) {
        await submitBatch(db, org, key, settings, jobs).catch(() => undefined);
        continue;
      }
      await Promise.all(jobs.map((j) => processJob(db, org, key, j, settings)));
      if (jobs.length) continue;
    }
    if (!heavy || (!c.embedding && !c.summary)) continue;
    if (
      !(
        await sql`UPDATE memory_settings SET maintenance_until=now()+interval '4 minutes',next_retry=now()+interval '2 minutes' WHERE (maintenance_until IS NULL OR maintenance_until<=now()) AND organization_id=${org}::uuid AND revision=${settings.revision} AND (next_retry IS NULL OR next_retry<=now()) RETURNING 1`.execute(
          db,
        )
      ).rows.length
    )
      continue;
    try {
      let fault: string | null = null;
      if (c.summary)
        try {
          await summarize(db, org, key, settings);
        } catch {
          fault = "SUMMARY_FAILED";
        }
      if (c.embedding)
        try {
          await indexMemory(db, org, key, settings);
        } catch {
          fault = "INDEX_FAILED";
        }
      if (fault || !c.embedding)
        await sql`UPDATE memory_settings SET fault=${fault}::text,ready=CASE WHEN ${fault === "INDEX_FAILED"} THEN false ELSE ready END WHERE organization_id=${org}::uuid AND revision=${settings.revision}`.execute(
          db,
        );
    } finally {
      await sql`UPDATE memory_settings SET maintenance_until=NULL WHERE organization_id=${org}::uuid`.execute(
        db,
      );
    }
  }
}
export function startMemoryWorker(db: Database, key: string) {
  let running: Promise<void> | undefined;
  const timer = setInterval(() => {
    running ??= memoryTick(db, key)
      .catch(() => {})
      .finally(() => {
        running = undefined;
      });
  }, 5000);
  timer.unref();
  return async () => {
    clearInterval(timer);
    await running;
  };
}

type BatchJob = Job & {
  batch_id: string;
  input_hash: string;
  batch_revision: number;
};
// Persist an uncertain state before sending. A lost acknowledgement must never
// turn into a second paid request on lease expiry.
async function submitBatch(
  db: Database,
  org: string,
  key: string,
  settings: MemorySettings,
  jobs: Job[],
) {
  const requests: { custom_id: string; body: unknown }[] = [];
  const model = settings.config.extract!;
  for (const job of jobs) {
    const input = await prepare(db, org, job, settings).catch(() => undefined);
    if (!input) {
      await sql`DELETE FROM memory_jobs WHERE id=${job.id}::uuid AND lease=${job.lease}::uuid`.execute(
        db,
      );
      continue;
    }
    const marked =
      await sql`UPDATE memory_jobs SET batch_id='unknown',batch_revision=${settings.revision},input_hash=${digest(JSON.stringify(input.body))},fault='BATCH_UNKNOWN' WHERE id=${job.id}::uuid AND lease=${job.lease}::uuid AND batch_id IS NULL RETURNING 1`.execute(
        db,
      );
    if (marked.rows.length) {
      const { model: ignored, ...body } = input.body;
      requests.push({ custom_id: job.id, body });
    }
  }
  if (!requests.length) return;
  let response;
  try {
    response = await memoryRequest(db, org, key, model, "batches", {
      model: model.model,
      endpoint: "/v1/chat/completions",
      requests,
    });
  } catch (error) {
    // A definitive client error can be retried by an administrator. A lost
    // acknowledgement must remain fenced, even if the batch policy changes.
    if (error instanceof BatchRejected)
      await sql`UPDATE memory_jobs SET batch_id=NULL,lease=NULL,expires=NULL,attempts=4,fault='BATCH_REJECTED' WHERE id=ANY(${requests.map((r) => r.custom_id)}::uuid[]) AND batch_id='unknown'`.execute(
        db,
      );
    return;
  }
  if (
    typeof response.id !== "string" ||
    !/^batch[-_a-zA-Z0-9]+$/.test(response.id)
  )
    return;
  await sql`UPDATE memory_jobs SET batch_id=${response.id},fault=NULL,due_at=now()+interval '1 minute',expires=NULL WHERE id=ANY(${requests.map((r) => r.custom_id)}::uuid[]) AND batch_id='unknown'`.execute(
    db,
  );
}
export function batchRows(data: unknown, ids: string[]) {
  const result = new Map<string, Record<string, unknown> | null>();
  if (!Array.isArray(data)) return result;
  for (const row of data) {
    if (!row || !ids.includes(row.custom_id)) continue;
    const r = row.response;
    result.set(
      row.custom_id,
      !result.has(row.custom_id) && r?.status_code === 200 && r.body
        ? r.body
        : null,
    );
  }
  return result;
}
async function collectBatch(
  db: Database,
  org: string,
  key: string,
  settings: MemorySettings,
) {
  const batch = (
    await sql<{
      batch_id: string;
    }>`SELECT j.batch_id FROM memory_jobs j JOIN memory_spaces s ON j.space_id=s.id WHERE s.organization_id=${org}::uuid AND j.batch_id IS NOT NULL AND j.batch_id<>'unknown' AND j.due_at<=now() AND j.fault IS NULL ORDER BY j.due_at LIMIT 1`.execute(
      db,
    )
  ).rows[0];
  if (!batch) return;
  const jobs = (
    await sql<BatchJob>`UPDATE memory_jobs j SET due_at=now()+interval '2 minutes' FROM memory_spaces s,chat_runs r WHERE s.id=j.space_id AND r.id=j.run_id AND s.organization_id=${org}::uuid AND j.batch_id=${batch.batch_id} AND j.due_at<=now() RETURNING j.*,s.project_id,r.owner_id,r.conversation_id,r.user_message_id,r.assistant_message_id`.execute(
      db,
    )
  ).rows;
  if (!jobs.length) return;
  const data: unknown[] = [];
  const cursors = new Set<string>();
  let cursor = "";
  const deadline = Date.now() + 60000;
  for (;;) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return;
    const result = await memoryRequest(
      db,
      org,
      key,
      settings.config.extract!,
      "batches/" +
        encodeURIComponent(batch.batch_id) +
        "/results?limit=100" +
        (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
      null,
      Math.min(remaining, 30000),
    );
    if (!Array.isArray(result.data) || data.length + result.data.length > 100)
      return;
    data.push(...result.data);
    if (!result.has_more) break;
    const next = result.next_cursor;
    if (
      typeof next !== "string" ||
      !next ||
      next.length > 2048 ||
      cursors.has(next) ||
      cursors.size >= 99
    )
      return;
    cursors.add(next);
    cursor = next;
  }
  const rows = batchRows(
    data,
    jobs.map((j) => j.id),
  );
  for (const job of jobs) {
    const answer = rows.get(job.id);
    const input = await prepare(db, org, job, settings).catch(() => undefined);
    if (
      answer &&
      input &&
      settings.revision === job.batch_revision &&
      job.input_hash === digest(JSON.stringify(input.body))
    ) {
      try {
        await finish(db, org, job, settings, input, completionResult(answer));
        continue;
      } catch {
        /* Keep unresolved rows out of automatic retries. */
      }
    }
    await sql`UPDATE memory_jobs SET fault=${!answer ? "BATCH_UNRESOLVED" : "BATCH_STALE"} WHERE id=${job.id}::uuid`.execute(
      db,
    );
  }
}
