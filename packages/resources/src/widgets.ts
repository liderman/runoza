import { randomBytes } from "node:crypto";
import { sql, type Database } from "@runoza/db";
import {
  widgetMarkdown,
  type WidgetDefinition,
  type WidgetRecord,
  type WidgetMeta,
} from "@runoza/contracts";

export function widgetKey() {
  return randomBytes(6).toString("hex");
}
export async function widgetBranch(db: Database, runId: string, key?: string) {
  return (
    await sql<{
      meta: WidgetMeta;
      definition: WidgetDefinition | null;
    }>`WITH RECURSIVE chain(id,parent_id,conversation_id,depth) AS (
 SELECT m.id,m.parent_id,m.conversation_id,0 FROM messages m JOIN chat_runs r ON r.assistant_message_id=m.id AND r.conversation_id=m.conversation_id WHERE r.id=${runId}::uuid
 UNION ALL SELECT m.id,m.parent_id,m.conversation_id,depth+1 FROM messages m JOIN chain p ON m.id=p.parent_id AND m.conversation_id=p.conversation_id WHERE depth<1000)
 SELECT w.meta,CASE WHEN ${key ?? null}::text IS NULL THEN NULL ELSE w.definition END definition
 FROM chain c JOIN inline_widgets w ON c.id=w.message_id WHERE (${key ?? null}::text IS NULL OR w.key=${key ?? null})
 ORDER BY c.depth,w.created_at DESC LIMIT 100`.execute(db)
  ).rows;
}
export async function readWidget(
  db: Database,
  runId: string,
  key: string,
): Promise<WidgetRecord> {
  if (!/^[a-f0-9]{12}$/.test(key)) throw Error("INVALID_WIDGET");
  const row = (await widgetBranch(db, runId, key))[0];
  if (!row?.definition) throw Error("WIDGET_UNAVAILABLE");
  return { ...row.meta, definition: row.definition };
}
export async function saveWidget(
  db: Database,
  runId: string,
  callId: string,
  definition: WidgetDefinition,
  previous?: WidgetRecord,
  lease?: string,
) {
  if (Buffer.byteLength(JSON.stringify(definition)) > 512 * 1024)
    throw Error("WIDGET_TOO_LARGE");
  return db.transaction().execute(async (trx) => {
    const run = (
      await sql<{
        id: string;
      }>`SELECT assistant_message_id id FROM chat_runs WHERE id=${runId}::uuid AND status='running' AND widget_mode<>'text' AND (${lease ?? null}::uuid IS NULL OR lease=${lease ?? null}::uuid) FOR UPDATE`.execute(
        trx,
      )
    ).rows[0];
    if (!run) throw Error("WIDGET_UNAVAILABLE");
    const same = (
      await sql<{
        meta: WidgetMeta;
        call_id: string;
      }>`SELECT meta,call_id FROM inline_widgets WHERE message_id=${run.id}::uuid`.execute(
        trx,
      )
    ).rows;
    const replay = same.find((w) => w.call_id === callId);
    if (replay) return replay.meta;
    if (previous) {
      const latest = (await widgetBranch(trx, runId)).find(
        (w) => w.meta.family === previous.family,
      );
      if (
        !latest ||
        latest.meta.key !== previous.key ||
        latest.meta.created !== previous.created ||
        previous.external
      )
        throw Error("WIDGET_VERSION_CONFLICT");
    }
    const replace = previous?.messageId === run.id;
    if (same.length >= 10 && !replace) throw Error("WIDGET_LIMIT");
    const key = replace ? previous.key : widgetKey();
    const version = replace ? previous.version : (previous?.version ?? 0) + 1;
    const meta: WidgetMeta = {
      key,
      version,
      family: previous?.family ?? key,
      created: new Date().toISOString(),
      title: definition.title,
      summary: definition.summary,
      markdown: widgetMarkdown(definition, version),
      messageId: run.id,
      ...(definition.app ? { external: true } : {}),
    };
    if (replace)
      await sql`UPDATE inline_widgets SET call_id=${callId},definition=${JSON.stringify(definition)}::jsonb,meta=${JSON.stringify(meta)}::jsonb WHERE key=${key} AND message_id=${run.id}::uuid`.execute(
        trx,
      );
    else
      await sql`INSERT INTO inline_widgets(key,family,version,message_id,parent,call_id,definition,meta) VALUES(${key},${meta.family},${version},${run.id}::uuid,${previous?.key ?? null},${callId},${JSON.stringify(definition)}::jsonb,${JSON.stringify(meta)}::jsonb)`.execute(
        trx,
      );
    return meta;
  });
}

export async function forkWidgets(
  db: Database,
  from: string,
  to: string,
  keys: Map<string, string>,
) {
  const rows = (
    await sql<{
      meta: WidgetMeta;
      definition: WidgetDefinition;
      parent: string | null;
    }>`SELECT meta,definition,parent FROM inline_widgets WHERE message_id=${from}::uuid ORDER BY created_at`.execute(
      db,
    )
  ).rows;
  for (const { meta, definition, parent } of rows) {
    const key = widgetKey();
    keys.set(meta.key, key);
    const family = keys.get(meta.family) ?? key;
    const copy = { ...meta, key, family, messageId: to, external: false };
    const spec = definition.app
      ? {
          title: meta.title,
          summary: meta.summary,
          panels: [{ type: "text", text: meta.summary }],
        }
      : definition;
    await sql`INSERT INTO inline_widgets(key,family,version,message_id,parent,call_id,definition,meta) VALUES(${key},${family},${meta.version},${to}::uuid,${parent ? (keys.get(parent) ?? null) : null},${key},${JSON.stringify(spec)}::jsonb,${JSON.stringify(copy)}::jsonb)`.execute(
      db,
    );
  }
}
