import type { FastifyInstance } from "fastify";
import type { AuthContext } from "./auth.ts";
import { sql } from "@runoza/db";
import { fail, requireSystem, audit } from "@runoza/auth";
import { memoryCommandSchema, memorySettingsSchema } from "@runoza/contracts";
import {
  memorySpace,
  memoryHash,
  memorySummary,
  memoryItem,
  memorySource,
  changeMemory,
  searchMemory,
  memorySettings,
  enableVectors,
  memoryId,
  completionBody,
  completionResult,
  vectors,
  memoryRequest,
  memoryWindow,
} from "@runoza/resources";

export function registerMemory(app: FastifyInstance, ctx: AuthContext) {
  const { db } = ctx;
  app.post("/api/v1/memory", { bodyLimit: 3000000 }, async (req, reply) => {
    const u = await ctx.identity(req);
    const parsed = memoryCommandSchema.safeParse(req.body);
    if (!parsed.success) fail(400, "INVALID_INPUT");
    const {
      action,
      input: p = {},
      enabled,
      collect,
      preferences,
      confirm,
      items,
    } = parsed.data;
    reply.header("Cache-Control", "no-store");
    return db.transaction().execute(async (trx) => {
      const write = !["list", "read", "source", "export"].includes(action);
      const s = await memorySpace(trx, u, p.project_id ?? null, write, write);
      if (
        !s.active &&
        !["list", "read", "export", "forget", "clear"].includes(action)
      )
        fail(403, "MEMORY_DISABLED");
      if (
        [
          "history",
          "clear",
          "export",
          "import",
          "preview",
          "preferences",
        ].includes(action) &&
        s.role !== "owner"
      )
        fail(403, "FORBIDDEN");
      if (action === "read") return memoryItem(trx, s, memoryId(p.id), true);
      if (action === "source")
        return memorySource(trx, s, memoryId(p.message_id));
      if (action === "list") {
        const list = await searchMemory(trx, s, p);
        const review =
          s.role === "viewer"
            ? 0
            : (
                await sql<{
                  n: number;
                }>`SELECT count(*)::int AS n FROM memory_items WHERE space_id=${s.id}::uuid AND status='review'`.execute(
                  trx,
                )
              ).rows[0].n;
        return {
          ...list,
          review,
          active: s.active,
          enabled: s.enabled,
          collect: s.collect,
          preferences: s.personal_preferences,
          privateProject:
            s.role === "owner" &&
            !!s.project_id &&
            !(
              await sql`SELECT 1 FROM project_members WHERE project_id=${s.project_id}::uuid LIMIT 1`.execute(
                trx,
              )
            ).rows.length,
          role: s.role,
          extract: Boolean(s.config.extract),
          summary: await memorySummary(trx, s),
        };
      }
      if (action === "preferences") {
        if (!s.project_id && (enabled === false || collect === false)) {
          await sql`DELETE FROM memory_jobs j USING chat_runs r,memory_spaces ms WHERE r.id=j.run_id AND r.owner_id=${u.id}::uuid AND ms.id=j.space_id AND ms.organization_id=${u.organization_id}::uuid`.execute(
            trx,
          );
        }
        if (
          preferences &&
          (!s.project_id ||
            (
              await sql`SELECT 1 FROM project_members WHERE project_id=${s.project_id}::uuid LIMIT 1`.execute(
                trx,
              )
            ).rows.length)
        )
          fail(403, "FORBIDDEN");
        await sql`UPDATE memory_spaces SET personal_preferences=coalesce(${preferences ?? null},personal_preferences),enabled=coalesce(${enabled ?? null},enabled),collect=coalesce(${collect ?? null},collect),epoch=epoch+1,summary='[]' WHERE id=${s.id}::uuid`.execute(
          trx,
        );
        await sql`DELETE FROM memory_jobs WHERE space_id=${s.id}::uuid`.execute(
          trx,
        );
        return { ok: true };
      }
      if (action === "export") {
        const result =
          await sql`SELECT i.id,i.text,i.topic,i.kind,i.pinned,i.version,i.status,i.source_type,i.created_at,i.updated_at,i.event_at,i.confirmed_at,i.target_id,i.target_version,i.operation,i.message_id,i.evidence_id,coalesce((SELECT jsonb_agg(snapshot ORDER BY version) FROM memory_versions v WHERE item_id=i.id),'[]') AS versions FROM memory_items i WHERE space_id=${s.id}::uuid ORDER BY i.created_at`.execute(
            trx,
          );
        return {
          format: "runoza-memory",
          version: 1,
          scope: s.project_id ?? "personal",
          items: result.rows,
        };
      }
      if (action === "preview") {
        const hashes = (items ?? []).map((i) => memoryHash(i.text ?? ""));
        const known = (
          await sql<{
            fingerprint: string;
            kind: string | null;
          }>`SELECT fingerprint,kind FROM memory_items WHERE space_id=${s.id}::uuid AND fingerprint=ANY(${hashes}::text[]) UNION ALL SELECT fingerprint,null FROM memory_exclusions WHERE space_id=${s.id}::uuid AND fingerprint=ANY(${hashes}::text[])`.execute(
            trx,
          )
        ).rows;
        const names = new Map(known.map((x) => [x.fingerprint, x.kind]));
        const counts = {
          added: 0,
          duplicate: 0,
          conflict: 0,
          review: 0,
          skipped: 0,
        };
        for (const [n, i] of (items ?? []).entries()) {
          const hash = hashes[n];
          if (!i.text?.trim() || names.get(hash) === null) {
            counts.skipped++;
            continue;
          }
          if (names.has(hash)) {
            if (i.kind && i.kind !== names.get(hash)) counts.conflict++;
            else counts.duplicate++;
            continue;
          }
          names.set(hash, i.kind ?? "fact");
          if (s.project_id || i.status === "review") counts.review++;
          else counts.added++;
        }
        return counts;
      }
      if (["history", "clear", "import"].includes(action) && !confirm)
        fail(400, "CONFIRM_REQUIRED");
      if (action === "clear") {
        await sql`INSERT INTO memory_exclusions SELECT space_id,fingerprint FROM memory_items WHERE space_id=${s.id}::uuid ON CONFLICT DO NOTHING`.execute(
          trx,
        );
        await sql`INSERT INTO memory_excluded_sources SELECT space_id,message_id FROM memory_items WHERE space_id=${s.id}::uuid AND message_id IS NOT NULL ON CONFLICT DO NOTHING`.execute(
          trx,
        );
        await sql`DELETE FROM memory_items WHERE space_id=${s.id}::uuid`.execute(
          trx,
        );
        await sql`DELETE FROM memory_jobs WHERE space_id=${s.id}::uuid`.execute(
          trx,
        );
        await sql`UPDATE memory_spaces SET epoch=epoch+1,summary='[]' WHERE id=${s.id}::uuid`.execute(
          trx,
        );
        return { ok: true };
      }
      if (action === "import") {
        let added = 0;
        const mapped = new Map<string, string>();
        for (const i of items ?? []) {
          const item = await changeMemory(
            trx,
            s,
            "save",
            {
              text: i.text,
              kind: i.kind,
              topic: i.topic,
              event_at: i.event_at ?? undefined,
              pinned: i.pinned,
            },
            {
              source: "import",
              review: Boolean(s.project_id) || i.status === "review",
            },
          );
          if (item.action === "NOOP") continue;
          added++;
          if (!("versions" in i)) continue;
          if (mapped.has(i.id) || i.versions.length !== i.version - 1)
            fail(400, "INVALID_ARCHIVE");
          mapped.set(i.id, item.id);
          // New identifiers and current access only. Historical links never resolve against this installation.
          const status =
            i.status === "superseded"
              ? "superseded"
              : s.project_id
                ? "review"
                : i.status;
          await sql`UPDATE memory_items SET status=${status},created_at=${i.created_at},updated_at=${i.updated_at},confirmed_at=${i.confirmed_at ?? null},version=${i.version},operation=${i.operation ?? "ADD"} WHERE id=${item.id}::uuid`.execute(
            trx,
          );
          for (const [index, v] of i.versions.entries()) {
            if (v.version !== index + 1) fail(400, "INVALID_ARCHIVE");
            const snapshot = {
              ...v,
              id: item.id,
              author_id: u.id,
              source_type: "import",
              status: s.project_id ? "review" : v.status,
            };
            await sql`INSERT INTO memory_versions(item_id,version,snapshot) VALUES(${item.id}::uuid,${v.version},${JSON.stringify(snapshot)}::jsonb)`.execute(
              trx,
            );
          }
        }
        for (const i of items ?? []) {
          if (
            !("versions" in i) ||
            !i.target_id ||
            !mapped.has(i.id) ||
            !mapped.has(i.target_id) ||
            i.target_id === i.id
          )
            continue;
          await sql`UPDATE memory_items SET target_id=${mapped.get(i.target_id)}::uuid,target_version=${i.target_version ?? null} WHERE id=${mapped.get(i.id)}::uuid`.execute(
            trx,
          );
        }
        return { added, skipped: (items?.length ?? 0) - added };
      }
      if (action === "history") {
        if (s.project_id) {
          const consent = await memorySpace(trx, u);
          if (!consent.enabled || !consent.collect)
            fail(409, "MEMORY_DISABLED");
        }
        if (!s.enabled || !s.collect || !s.config.extract)
          fail(409, "MEMORY_DISABLED");
        const count =
          await sql`INSERT INTO memory_jobs(space_id,run_id,epoch,heavy,due_at) SELECT ${s.id}::uuid,r.id,${s.epoch},true,now() FROM chat_runs r JOIN conversations c ON c.id=r.conversation_id WHERE c.organization_id=${u.organization_id}::uuid AND c.project_id IS NOT DISTINCT FROM ${s.project_id}::uuid AND r.owner_id=${u.id}::uuid AND r.status='completed' AND r.memory_mode='write' AND NOT EXISTS(SELECT 1 FROM memory_excluded_sources x WHERE x.space_id=${s.id}::uuid AND x.message_id=r.user_message_id) AND NOT EXISTS(SELECT 1 FROM schedule_runs WHERE chat_run_id=r.id) ON CONFLICT DO NOTHING`.execute(
            trx,
          );
        return { queued: Number(count.numAffectedRows) };
      }
      return changeMemory(trx, s, action, p);
    });
  });
  app.get("/api/v1/admin/memory", async (req, reply) => {
    const u = await ctx.identity(req, true),
      org = u.organization_id;
    reply.header("Cache-Control", "no-store");
    const settings = await memorySettings(db, org);
    const stats = (
      await sql<{
        vector: boolean;
      }>`SELECT count(*)::int AS queued,count(*) FILTER(WHERE j.expires>now())::int AS running,count(*) FILTER(WHERE j.fault IS NOT NULL)::int AS failed, count(*) FILTER(WHERE j.fault='BATCH_REJECTED')::int AS rejected, count(*) FILTER(WHERE j.fault IN ('BATCH_UNKNOWN','BATCH_UNRESOLVED','BATCH_STALE'))::int AS uncertain, min(due_at) AS oldest, EXISTS(SELECT 1 FROM pg_extension WHERE extname='vector') AND to_regclass('memory_vectors') IS NOT NULL AS vector FROM memory_jobs j JOIN memory_spaces s ON j.space_id=s.id WHERE s.organization_id=${org}::uuid`.execute(
        db,
      )
    ).rows[0];
    const requests = (
      await sql<{
        requests: number;
      }>`SELECT coalesce(sum(requests),0)::int AS requests FROM memory_usage WHERE organization_id=${org}::uuid AND day=(now() AT TIME ZONE ${settings?.config.timezone ?? "UTC"})::date`.execute(
        db,
      )
    ).rows[0].requests;
    const progress =
      settings?.config.embedding && stats.vector
        ? (
            await sql`SELECT count(*)::int AS total,count(v.item_id)::int AS indexed FROM memory_items i JOIN memory_spaces s ON s.id=i.space_id LEFT JOIN memory_vectors v ON v.item_id=i.id AND v.version=i.version AND v.generation=${settings.generation}::uuid WHERE s.organization_id=${org}::uuid AND s.enabled AND i.status='active'`.execute(
              db,
            )
          ).rows[0]
        : null;
    const providers = u.system_admin
      ? (
          await sql`SELECT id,name,base_url AS url,kind,models FROM provider_connections WHERE organization_id=${org}::uuid AND enabled ORDER BY name`.execute(
            db,
          )
        ).rows
      : [];
    return {
      metrics: (
        await sql`SELECT operation,requests,failed,elapsed_ms,input_tokens,output_tokens,cached_tokens,estimated FROM memory_metrics WHERE organization_id=${org}::uuid AND day=(now() AT TIME ZONE 'UTC')::date ORDER BY operation`.execute(
          db,
        )
      ).rows,
      stats: { ...stats, requests },
      progress,
      providers,
      settings: u.system_admin ? settings : undefined,
      ready: Boolean(settings?.ready && stats.vector),
      window: memoryWindow(settings?.config ?? {}),
    };
  });
  app.put<{
    Body: {
      action?: string;
      config?: unknown;
      revision?: number;
      operation?: string;
    };
  }>("/api/v1/admin/memory", async (req) => {
    const u = await ctx.identity(req, true);
    requireSystem(u);
    const org = u.organization_id;
    const { action, revision, operation } = req.body ?? {};
    if (action === "vector") {
      try {
        await db.transaction().execute(enableVectors);
      } catch {
        fail(409, "VECTOR_UNAVAILABLE");
      }
      return { ok: true };
    }
    if (action === "run") {
      await sql`UPDATE memory_settings SET run_until=now()+interval '1 hour',next_retry=NULL WHERE organization_id=${org}::uuid`.execute(
        db,
      );
      await sql`UPDATE memory_jobs SET attempts=0,due_at=now() WHERE space_id IN (SELECT id FROM memory_spaces WHERE organization_id=${org}::uuid) AND expires IS NULL AND batch_id IS NULL`.execute(
        db,
      );
      return { ok: true };
    }
    const parsed = memorySettingsSchema.safeParse(req.body.config);
    if (!parsed.success) fail(400, "INVALID_INPUT");
    const c = parsed.data;
    try {
      memoryWindow(c);
    } catch {
      fail(400, "INVALID_INPUT");
    }
    for (const ref of [
      ...(c.internal ?? []),
      c.extract,
      c.embedding,
      c.summary,
      c.rerank,
    ]) {
      if (!ref) continue;
      const provider = (
        await sql<{
          kind: string;
        }>`SELECT kind FROM provider_connections WHERE organization_id=${org}::uuid AND id=${ref.id}::uuid AND base_url=${ref.url} AND enabled`.execute(
          db,
        )
      ).rows[0];
      if (
        !provider ||
        (provider.kind === "openrouter" &&
          "disableThinking" in ref &&
          ref.disableThinking) ||
        ((c.internalOnly || !("model" in ref)) &&
          (provider.kind === "openrouter" ||
            !c.internal?.some((x) => x.id === ref.id && x.url === ref.url)))
      )
        fail(400, "MEMORY_POLICY");
    }
    if (
      c.batchSize &&
      (c.internalOnly ||
        c.extract?.url.replace(/\/$/, "") !== "https://openrouter.ai/api/v1")
    )
      fail(400, "MEMORY_POLICY");
    if (action === "test") {
      const model =
        operation === "embedding"
          ? c.embedding
          : operation === "summary"
            ? c.summary
            : operation === "rerank"
              ? c.rerank
              : c.extract;
      if (!model) fail(400, "INVALID_INPUT");
      const key = ctx.config.providerEncryptionKey!;
      try {
        if (operation === "embedding")
          return {
            dimensions: vectors(
              (
                await memoryRequest(
                  db,
                  org,
                  key,
                  model,
                  "embeddings",
                  { model: model.model, input: ["Synthetic example"] },
                  15000,
                  c,
                )
              ).data,
              1,
            )[0].length,
          };
        if (
          completionResult(
            await memoryRequest(
              db,
              org,
              key,
              model,
              "chat/completions",
              completionBody(model, 'Return {"ok":true}', { test: true }),
              15000,
              c,
            ),
          ).ok !== true
        )
          fail(400, "INVALID_INPUT");
        return { ok: true };
      } catch {
        fail(502, "MEMORY_PROVIDER");
      }
    }
    if (action !== "save" && action !== "rebuild") fail(400, "INVALID_INPUT");
    return db.transaction().execute(async (trx) => {
      await sql`INSERT INTO memory_settings(organization_id) VALUES(${org}::uuid) ON CONFLICT DO NOTHING`.execute(
        trx,
      );
      const row = (
        await sql<{
          revision: number;
        }>`SELECT revision FROM memory_settings WHERE organization_id=${org}::uuid FOR UPDATE`.execute(
          trx,
        )
      ).rows[0];
      if (row.revision !== (revision ?? 1)) fail(409, "VERSION_CONFLICT");
      const prev = await memorySettings(trx, org);
      const reset =
        action === "rebuild" ||
        prev.config.embedding?.id !== c.embedding?.id ||
        prev.config.embedding?.url !== c.embedding?.url ||
        prev.config.embedding?.model !== c.embedding?.model;
      await sql`UPDATE memory_settings SET config=${JSON.stringify(c)}::jsonb,revision=revision+1,fault=NULL,next_retry=NULL ${reset ? sql`,generation=gen_random_uuid(),ready=false,dimensions=NULL` : sql``} WHERE organization_id=${org}::uuid`.execute(
        trx,
      );
      await sql`UPDATE memory_spaces SET summary='[]' WHERE organization_id=${org}::uuid`.execute(
        trx,
      );
      await audit(trx, u, "memory.settings.updated", org);
      return { ok: true };
    });
  });
}
