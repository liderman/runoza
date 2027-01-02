import { sql, type Database } from "@runoza/db";
import { fail, digest, type Identity } from "@runoza/auth";
import { projectAccess } from "./index.ts";
import { rankMemory, type MemoryConfig } from "./memory-models.ts";

type Actor = Pick<Identity, "id" | "organization_id">;
export type MemoryMode = "off" | "read" | "write";
export interface MemorySpace {
  id: string;
  enabled: boolean;
  personal_preferences: boolean;
  collect: boolean;
  epoch: string;
  summary: string[];
  project_id: string | null;
  role: "owner" | "viewer" | "editor";
  actor: Actor;
  config: MemoryConfig;
  active: boolean;
}
export interface MemoryItem {
  id: string;
  text: string;
  kind: string;
  topic: string;
  pinned: boolean;
  version: number;
  status: "active" | "review" | "superseded";
  source_type: string;
  operation: string;
  target_id: string | null;
  target_version: number | null;
  message_id: string | null;
  evidence_id: string | null;
  created_at: string;
  updated_at: string;
  event_at: string | null;
  confirmed_at: string | null;
  author_id: string;
  fingerprint: string;
}
export interface MemoryInput {
  id?: string;
  text?: string;
  topic?: string;
  kind?: string;
  pinned?: boolean;
  version?: number;
  message_id?: string;
  evidence_id?: string;
  event_at?: string;
  status?: string;
  conversation_id?: string;
  project_id?: string;
  author_id?: string;
  source_type?: string;
  period?: string;
  time_field?: string;
  timezone?: string;
  as_of?: string;
  from?: string;
  to?: string;
  query?: string;
  purpose?: string;
  mode?: string;
  cursor?: number;
  limit?: number;
}
export const memoryKinds = [
  "fact",
  "preference",
  "decision",
  "constraint",
  "task",
  "context",
];
export const periods = [
  "all",
  "day",
  "week",
  "month",
  "quarter",
  "half_year",
  "year",
];
export function memoryId(id: unknown): string {
  if (
    typeof id !== "string" ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
  )
    fail(400, "INVALID_INPUT");
  return id;
}
export async function memorySpace(
  db: Database,
  actor: Actor,
  project: string | null = null,
  write = false,
  lock = false,
) {
  const role =
    project !== null
      ? (
          await projectAccess(
            db,
            actor,
            memoryId(project),
            write ? "write" : "read",
            lock,
          )
        ).role
      : "owner";
  const user = project ? null : actor.id;
  const org = actor.organization_id;
  const row =
    (
      await sql<{
        active: boolean;
        config: MemoryConfig;
      }>`SELECT coalesce(flags->>'memory'='true',false) AS active,coalesce(config,'{}') AS config FROM feature_flags f JOIN memberships m USING(organization_id) JOIN users u ON u.id=m.user_id LEFT JOIN memory_settings ms USING(organization_id) WHERE f.organization_id=${org}::uuid AND m.user_id=${actor.id}::uuid AND NOT u.disabled`.execute(
        db,
      )
    ).rows[0] ?? fail(403, "FORBIDDEN");
  const read = async () =>
    (
      await sql<MemorySpace>`SELECT * FROM memory_spaces WHERE organization_id=${org}::uuid AND user_id IS NOT DISTINCT FROM ${user}::uuid AND project_id IS NOT DISTINCT FROM ${project}::uuid ${lock ? sql`FOR UPDATE` : sql``}`.execute(
        db,
      )
    ).rows[0];
  let space = await read();
  if (!space) {
    await sql`INSERT INTO memory_spaces(organization_id,user_id,project_id) VALUES (${org}::uuid,${user}::uuid,${project}::uuid) ON CONFLICT DO NOTHING`.execute(
      db,
    );
    space = await read();
  }
  return { ...space, ...row, actor, role };
}
export function memoryHash(text: string) {
  return digest(
    text.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase(),
  );
}
export async function memoryItem(
  db: Database,
  s: MemorySpace,
  id: string,
  history = false,
) {
  const item =
    (
      await sql<MemoryItem>`SELECT * FROM memory_items WHERE space_id=${s.id}::uuid AND id=${memoryId(id)}::uuid AND (status<>'review' OR ${s.role !== "viewer"})`.execute(
        db,
      )
    ).rows[0] ?? fail(404, "NOT_FOUND");
  const versions = history
    ? (
        await sql<{
          snapshot: MemoryItem;
        }>`SELECT snapshot FROM memory_versions WHERE item_id=${id}::uuid ORDER BY version DESC`.execute(
          db,
        )
      ).rows
        .map((r) => r.snapshot)
        .filter((v) => v.status !== "review" || s.role !== "viewer")
    : undefined;
  return { ...item, versions };
}
export async function memorySource(
  db: Database,
  s: MemorySpace,
  id: string,
  conversation?: string,
) {
  return (
    (
      await sql<{
        id: string;
        conversation_id: string;
        role: string;
        memory_mode: MemoryMode;
        text: string;
        created_at: string;
        parent_id: string | null;
      }>`SELECT m.id,m.conversation_id,m.role,m.memory_mode,left(m.content,4000) AS text,m.created_at,m.parent_id FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE m.id=${memoryId(id)}::uuid AND m.memory_mode<>'off' AND c.organization_id=${s.actor.organization_id}::uuid AND c.project_id IS NOT DISTINCT FROM ${s.project_id}::uuid AND (c.project_id IS NOT NULL OR c.owner_id=${s.actor.id}::uuid) AND (${!conversation} OR c.id=${conversation ?? null}::uuid)`.execute(
        db,
      )
    ).rows[0] ?? fail(404, "NOT_FOUND")
  );
}

export type Change =
  | "save"
  | "update"
  | "forget"
  | "accept"
  | "reject"
  | "confirm";
type Origin = {
  source: "manual" | "agent" | "import" | "extracted";
  operation?: string;
  target_id?: string;
  target_version?: number;
  review?: boolean;
};
function validDate(value?: string) {
  if (!value) return null;
  if (!Number.isFinite(Date.parse(value))) fail(400, "INVALID_INPUT");
  return new Date(value).toISOString();
}
async function archive(db: Database, id: string) {
  await sql`INSERT INTO memory_versions SELECT id,version,to_jsonb(i)-'space_id'-'fingerprint' FROM memory_items i WHERE id=${id}::uuid ON CONFLICT DO NOTHING`.execute(
    db,
  );
}
// Call inside a transaction with the space locked. All writers, including workers, serialize here.
export async function changeMemory(
  db: Database,
  s: MemorySpace,
  action: Change,
  p: MemoryInput,
  origin: Origin = { source: "manual" },
): Promise<{ id: string; version: number; action: string }> {
  if (
    s.role === "viewer" ||
    (!s.active && !["reject", "forget"].includes(action))
  )
    fail(403, "FORBIDDEN");
  const old =
    action === "save" ? undefined : await memoryItem(db, s, memoryId(p.id));
  if (old && old.version !== p.version)
    fail(409, "VERSION_CONFLICT", { version: old.version });
  if (action === "reject" && old?.status !== "review")
    fail(409, "VERSION_CONFLICT");
  if (old && (action === "forget" || action === "reject")) {
    await sql`INSERT INTO memory_exclusions SELECT space_id,fingerprint FROM memory_items WHERE id=${old.id}::uuid OR (target_id=${old.id}::uuid AND status='review') ON CONFLICT DO NOTHING`.execute(
      db,
    );
    await sql`INSERT INTO memory_exclusions SELECT ${s.id}::uuid,encode(sha256(convert_to(lower(regexp_replace(trim(snapshot->>'text'),'[[:space:]]+',' ','g')),'UTF8')),'hex') FROM memory_versions WHERE item_id=${old.id}::uuid ON CONFLICT DO NOTHING`.execute(
      db,
    );
    if (old.message_id)
      await sql`INSERT INTO memory_excluded_sources(space_id,message_id) VALUES(${s.id}::uuid,${old.message_id}::uuid) ON CONFLICT DO NOTHING`.execute(
        db,
      );
    await sql`DELETE FROM memory_items WHERE id=${old.id}::uuid OR (target_id=${old.id}::uuid AND status='review')`.execute(
      db,
    );
    await sql`DELETE FROM memory_jobs WHERE space_id=${s.id}::uuid AND run_id IN (SELECT id FROM chat_runs WHERE user_message_id=${old.message_id}::uuid OR assistant_message_id=${old.message_id}::uuid)`.execute(
      db,
    );
    return { id: old.id, version: old.version, action };
  }
  if (action === "accept" && old?.status !== "review")
    fail(409, "VERSION_CONFLICT");
  const text = (p.text ?? old?.text ?? "").trim(),
    topic = p.topic ?? old?.topic ?? "",
    kind = p.kind ?? old?.kind ?? "fact",
    pinned = p.pinned ?? old?.pinned ?? false;
  if (
    !text ||
    text.length > 4000 ||
    topic.length > 180 ||
    !memoryKinds.includes(kind)
  )
    fail(400, "INVALID_INPUT");
  const hash = memoryHash(text);
  const event = validDate(p.event_at) ?? old?.event_at ?? null;
  const dup = (
    await sql<MemoryItem>`SELECT * FROM memory_items WHERE space_id=${s.id}::uuid AND fingerprint=${hash}`.execute(
      db,
    )
  ).rows[0];
  if (dup && dup.id !== old?.id) {
    if (old) fail(409, "VERSION_CONFLICT");
    return { id: dup.id, version: dup.version, action: "NOOP" };
  }
  if (
    old &&
    action === "update" &&
    text === old.text &&
    topic === old.topic &&
    kind === old.kind &&
    pinned === old.pinned &&
    !p.event_at
  )
    return { id: old.id, version: old.version, action: "NOOP" };
  if (!old) {
    for (const id of [p.message_id, p.evidence_id])
      if (id) await memorySource(db, s, id);
    if (
      (origin.source === "extracted" || origin.source === "import") &&
      (
        await sql`SELECT 1 FROM memory_exclusions WHERE space_id=${s.id}::uuid AND fingerprint=${hash}`.execute(
          db,
        )
      ).rows.length
    )
      return { id: "", version: 0, action: "NOOP" };
    const added = (
      await sql<MemoryItem>`INSERT INTO memory_items(space_id,author_id,text,topic,kind,pinned,status,source_type,message_id,evidence_id,event_at,fingerprint,operation,target_id,target_version)
 VALUES(${s.id}::uuid,${s.actor.id}::uuid,${text},${topic},${kind},${pinned},${origin.review ? "review" : "active"},${origin.source},${p.message_id ?? null}::uuid,${p.evidence_id ?? null}::uuid,${event}::timestamptz,${hash},${origin.operation ?? "ADD"},${origin.target_id ?? null}::uuid,${origin.target_version ?? null}) RETURNING id,version`.execute(
        db,
      )
    ).rows[0];
    return { ...added, action: origin.review ? "review" : "save" };
  }
  if (
    action === "accept" &&
    old.target_id &&
    ["UPDATE", "SUPERSEDE"].includes(old.operation)
  ) {
    const target = await memoryItem(db, s, old.target_id);
    if (target.version !== old.target_version || target.status !== "active")
      fail(409, "VERSION_CONFLICT");
    await archive(db, target.id);
    await sql`UPDATE memory_items SET status='superseded',version=version+1,updated_at=now() WHERE id=${target.id}::uuid`.execute(
      db,
    );
  }
  await archive(db, old.id);
  await sql`UPDATE memory_items SET text=${text},topic=${topic},kind=${kind},pinned=${pinned},event_at=${event}::timestamptz,fingerprint=${hash},version=version+1,updated_at=now(),confirmed_at=CASE WHEN ${action === "confirm" || action === "accept"} THEN now() ELSE confirmed_at END,status=CASE WHEN ${action === "accept"} THEN 'active' ELSE status END WHERE id=${old.id}::uuid`.execute(
    db,
  );
  return { id: old.id, version: old.version + 1, action };
}

function dates(p: MemoryInput, field: ReturnType<typeof sql>) {
  const period = p.period ?? "all",
    zone = p.timezone ?? "UTC";
  const intervals = [
    "0",
    "24 hours",
    "168 hours",
    "1 month",
    "3 months",
    "6 months",
    "12 months",
  ];
  if (!periods.includes(period) || (period !== "all" && (p.from || p.to)))
    fail(400, "INVALID_INPUT");
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
  } catch {
    fail(400, "INVALID_INPUT");
  }
  const from = validDate(p.from),
    to = validDate(p.to);
  if (from && to && from >= to) fail(400, "INVALID_INPUT");
  const span = intervals[periods.indexOf(period)];
  const after =
    period === "all"
      ? sql`TRUE`
      : sql`${field} >= ${period === "day" || period === "week" ? sql`now()-${span}::interval` : sql`((now() AT TIME ZONE ${zone})-${span}::interval) AT TIME ZONE ${zone}`}`;
  return sql`(${after} AND (${!from} OR ${field}>=${from}::timestamptz) AND (${!to} OR ${field}<${to}::timestamptz))`;
}
export async function searchMemory(
  db: Database,
  s: MemorySpace,
  p: MemoryInput,
  chat = false,
  key?: string,
  authorize?: () => Promise<void>,
) {
  const q = p.query?.trim() ?? "",
    limit = Math.min(p.limit ?? 6, 50),
    offset = p.cursor ?? 0;
  if (p.project_id && p.project_id !== s.project_id) fail(403, "FORBIDDEN");
  if (
    (p.status === "review" && s.role === "viewer") ||
    (chat &&
      (p.kind ||
        p.status ||
        p.as_of ||
        p.source_type ||
        (p.time_field && !["source", "created"].includes(p.time_field))))
  )
    fail(400, "INVALID_INPUT");
  if (
    q.length > 500 ||
    limit < 1 ||
    offset < 0 ||
    offset > 1000000 ||
    !Number.isInteger(limit) ||
    !Number.isInteger(offset)
  )
    fail(400, "INVALID_INPUT");
  const match = sql`(plainto_tsquery('simple',${q}) || plainto_tsquery('english',${q}) || plainto_tsquery('russian',${q}))`;
  const vector = chat
    ? sql`memory_document(m.content)`
    : sql`memory_document(i.text || ' ' || i.topic)`;
  const content = chat ? sql`m.content` : sql`i.text || ' ' || i.topic`;
  const lexical = q
    ? sql`(${vector} @@ ${match} OR strpos(lower(${content}),lower(${q}))>0)`
    : sql`TRUE`;
  const rank = q
    ? sql`ts_rank_cd(${vector},${match})+CASE WHEN strpos(lower(${content}),lower(${q}))>0 THEN 1 ELSE 0 END`
    : sql`0.0`;
  const fields = {
    created: "i.created_at",
    updated: "i.updated_at",
    confirmed: "i.confirmed_at",
    event: "i.event_at",
    source: "m.created_at",
  };
  const f = p.time_field ?? "updated";
  if (!Object.hasOwn(fields, f)) fail(400, "INVALID_INPUT");
  const time = dates(
    p,
    chat ? sql`m.created_at` : sql.ref(fields[f as keyof typeof fields]),
  );
  const asOf = validDate(p.as_of);
  const table = asOf
    ? sql`(SELECT DISTINCT ON (id) * FROM (SELECT * FROM memory_items WHERE space_id=${s.id}::uuid UNION ALL SELECT (jsonb_populate_record(null::memory_items,v.snapshot)).* FROM memory_versions v JOIN memory_items a ON a.id=v.item_id WHERE a.space_id=${s.id}::uuid) h WHERE updated_at<=${asOf}::timestamptz ORDER BY id, version DESC)`
    : sql`memory_items`;
  const author = p.author_id ? memoryId(p.author_id) : null,
    conversation = p.conversation_id ? memoryId(p.conversation_id) : null;
  const selected = chat
    ? sql`SELECT m.id,m.conversation_id,m.role,m.created_at,m.parent_id,left(m.content,900) AS text,c.title, r.owner_id AS author_id, ${rank} AS score FROM messages m JOIN conversations c ON c.id=m.conversation_id
 LEFT JOIN LATERAL (SELECT owner_id FROM chat_runs WHERE (user_message_id=m.id OR assistant_message_id=m.id) AND status='completed' LIMIT 1) r ON true
 WHERE m.memory_mode<>'off' AND r.owner_id IS NOT NULL AND c.organization_id=${s.actor.organization_id}::uuid AND c.project_id IS NOT DISTINCT FROM ${s.project_id}::uuid AND (c.project_id IS NOT NULL OR c.owner_id=${s.actor.id}::uuid) AND (${!author} OR r.owner_id=${author}::uuid)`
    : sql`SELECT i.id,i.author_id,i.kind,i.topic,i.pinned,i.version,i.status,i.operation,i.target_id,i.target_version,i.created_at,i.updated_at,i.confirmed_at,i.event_at,i.source_type,i.message_id,i.evidence_id,m.conversation_id,m.created_at AS source_at,i.text,${rank} AS score FROM ${table} i LEFT JOIN messages m ON m.id=i.message_id WHERE ${asOf ? sql`TRUE` : sql`i.space_id=${s.id}::uuid`} AND i.status=${p.status ?? "active"} AND (${!author} OR i.author_id=${author}::uuid) AND (${!p.kind} OR i.kind=${p.kind ?? ""}) AND (${!p.source_type} OR i.source_type=${p.source_type ?? ""})`;
  const base = sql`${selected} AND (${!conversation} OR m.conversation_id=${conversation}::uuid) AND ${time}`;
  const order = chat ? sql`created_at DESC,id` : sql`updated_at DESC,id`;
  const width = key && q ? Math.max(offset + limit + 1, 32) : limit + 1;
  const recent = chat && !q && !conversation;
  const candidates = recent
    ? sql`SELECT * FROM (SELECT DISTINCT ON (conversation_id) * FROM (${base} AND ${lexical}) topics ORDER BY conversation_id,created_at DESC,id) latest`
    : sql`${base} AND ${lexical}`;
  type Hit = MemoryItem & {
    score: number;
    role?: string;
    conversation_id?: string;
  };
  let rows = (
    await sql<Hit>`${candidates} ORDER BY score DESC,${order} LIMIT ${width} OFFSET ${key && q ? 0 : offset}`.execute(
      db,
    )
  ).rows;
  if (key && q && p.purpose) {
    rows = await rankMemory(
      db,
      s,
      key,
      q,
      p.purpose,
      rows,
      authorize,
      chat || asOf || p.status === "review"
        ? undefined
        : async (embedding, generation) => {
            return (
              await sql<Hit>`${base} AND EXISTS(SELECT 1 FROM memory_vectors v WHERE v.item_id=i.id AND v.version=i.version AND v.generation=${generation}::uuid) ORDER BY (SELECT v.embedding <=> ${JSON.stringify(embedding)}::vector FROM memory_vectors v WHERE v.item_id=i.id AND v.version=i.version AND v.generation=${generation}::uuid) LIMIT ${width}`.execute(
                db,
              )
            ).rows;
          },
    );
  }
  if (key && q && offset) rows = rows.slice(offset);
  return {
    items: rows.slice(0, limit).map(({ score, ...r }) => r),
    next: rows.length > limit ? offset + limit : null,
  };
}
export async function memorySummary(db: Database, s: MemorySpace) {
  if (!s.enabled || !s.active) return [];
  const rows = (
    await sql<{
      id: string;
      text: string;
      version: number;
    }>`SELECT id,text,version FROM memory_items WHERE space_id=${s.id}::uuid AND status='active' AND (pinned OR id=ANY(${s.summary}::uuid[])) ORDER BY pinned DESC,updated_at DESC LIMIT 10`.execute(
      db,
    )
  ).rows;
  if (s.personal_preferences && s.project_id && s.role === "owner") {
    const extras = await sql<{
      id: string;
      text: string;
      version: number;
    }>`SELECT i.id,i.text,i.version FROM memory_items i JOIN memory_spaces p ON p.id=i.space_id WHERE p.organization_id=${s.actor.organization_id}::uuid AND p.user_id=${s.actor.id}::uuid AND p.enabled AND i.pinned AND i.kind='preference' AND i.status='active' AND NOT EXISTS(SELECT 1 FROM project_members WHERE project_id=${s.project_id}::uuid) ORDER BY i.updated_at DESC LIMIT 4`.execute(
      db,
    );
    rows.push(...extras.rows);
  }
  let left = 560;
  return rows.filter(
    (r) => r.text.length <= left && (left -= r.text.length) >= 0,
  );
}
export async function runMemory(
  db: Database,
  runId: string,
  write = false,
  lock = false,
) {
  const r = (
    await sql<{
      id: string;
      organization_id: string;
      project_id: string | null;
      memory_mode: MemoryMode;
      provider_id: string;
      base_url: string;
      user_message_id: string;
      conversation_id: string;
    }>`SELECT r.owner_id AS id,c.organization_id,c.project_id,r.memory_mode,r.provider_id,p.base_url,r.user_message_id,c.id AS conversation_id FROM chat_runs r JOIN conversations c ON c.id=r.conversation_id JOIN provider_connections p ON p.id=r.provider_id WHERE r.id=${runId}::uuid AND r.status='running' AND p.enabled`.execute(
      db,
    )
  ).rows[0];
  if (!r || r.memory_mode === "off" || (write && r.memory_mode !== "write"))
    return;
  const s = await memorySpace(
    db,
    { id: r.id, organization_id: r.organization_id },
    r.project_id,
    write,
    lock,
  );
  if (
    !s.active ||
    !s.enabled ||
    (s.config.internalOnly &&
      !s.config.internal?.some(
        (x) => x.id === r.provider_id && x.url === r.base_url,
      ))
  )
    return;
  return { s, r };
}
