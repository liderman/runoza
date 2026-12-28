import type { FastifyInstance } from "fastify";
import type { AuthContext } from "./auth.ts";
import { sql } from "@runoza/db";
import { rateLimit, fail, requireSystem, audit } from "@runoza/auth";
import { inspectReviewer, permissionSettings } from "@runoza/permissions";
import {
  permissionSettingsJsonSchema,
  defaultReviewTokens,
  maxReviewTokens,
  reasoningLevels,
  reasoningPayload,
  trustCapabilities,
  defaultProjectTrust,
  type TrustTarget,
  type TrustCapability,
  type PermissionSettingsInput,
  object,
  uuid,
} from "@runoza/contracts";
import { assistantSettings } from "@runoza/chat";
export async function registerPermissions(
  app: FastifyInstance,
  ctx: AuthContext,
) {
  const { db } = ctx;
  function validateReviewer(
    models: Awaited<ReturnType<typeof assistantSettings>>["models"],
    provider: string | null | undefined,
    model: string | null | undefined,
    level: string | null | undefined,
    tokens = defaultReviewTokens,
  ) {
    const selected = models.find(
      (m) => m.id === model && m.providerId === provider,
    );
    if (!selected) fail(400, "MODEL_UNAVAILABLE");
    if (level)
      try {
        reasoningPayload(selected.reasoning, level, tokens);
      } catch {
        fail(400, "REASONING_INVALID");
      }
  }
  async function trustTargets(user: { id: string; organization_id: string }) {
    return (
      await sql<TrustTarget>`
 WITH targets AS (
 SELECT 'project:'||p.id AS target,p.name FROM projects p
 LEFT JOIN project_members m ON m.project_id=p.id AND m.user_id=${user.id}::uuid
 WHERE p.organization_id=${user.organization_id}::uuid AND (p.owner_id=${user.id}::uuid OR m.role='editor')
 UNION ALL
 SELECT 'desktop:'||w.id,d.name||' / '||w.name FROM desktop_workspaces w JOIN desktop_devices d ON d.id=w.device_id
 WHERE d.owner_id=${user.id}::uuid AND d.revoked_at IS NULL
 )
 SELECT t.*,coalesce(p.capabilities,CASE WHEN t.target LIKE 'project:%' THEN ${defaultProjectTrust}::text[] ELSE ARRAY[]::text[] END) capabilities,p.version FROM targets t LEFT JOIN permission_trust p ON p.target=t.target AND p.organization_id=${user.organization_id}::uuid AND p.owner_id=${user.id}::uuid ORDER BY t.name`.execute(
        db,
      )
    ).rows;
  }
  app.get("/api/v1/permissions/trust", async (req) => ({
    targets: await trustTargets(await ctx.identity(req)),
  }));
  app.put<{
    Body: {
      target: string;
      capabilities: TrustCapability[];
      version: string | null;
    };
  }>(
    "/api/v1/permissions/trust",
    {
      schema: {
        body: object({
          target: { type: "string", maxLength: 60 },
          capabilities: {
            type: "array",
            items: { enum: [...trustCapabilities] },
            uniqueItems: true,
            maxItems: trustCapabilities.length,
          },
          version: { anyOf: [uuid, { type: "null" }] },
        }),
      },
    },
    async (req) => {
      const user = await ctx.identity(req);
      const { target, capabilities, version } = req.body;
      if (!(await trustTargets(user)).some((t) => t.target === target))
        fail(404, "NOT_FOUND");
      await db.transaction().execute(async (trx) => {
        const changed = version
          ? await sql`UPDATE permission_trust SET capabilities=${capabilities}::text[],version=gen_random_uuid() WHERE organization_id=${user.organization_id}::uuid AND owner_id=${user.id}::uuid AND target=${target} AND version=${version}::uuid RETURNING version`.execute(
              trx,
            )
          : await sql`INSERT INTO permission_trust(organization_id,owner_id,target,capabilities) VALUES (${user.organization_id}::uuid,${user.id}::uuid,${target},${capabilities}::text[]) ON CONFLICT DO NOTHING RETURNING version`.execute(
              trx,
            );
        if (!changed.rows.length) fail(409, "ACTION_CONFLICT");
        await sql`WITH reset AS (UPDATE code_actions a SET status='pending',decided_at=NULL FROM permission_decisions d,chat_runs r,conversations c WHERE a.status='approved' AND a.id=d.action_id AND d.trust_key=${target} AND a.run_id=r.id AND r.owner_id=${user.id}::uuid AND r.conversation_id=c.id AND c.organization_id=${user.organization_id}::uuid RETURNING a.id)
 UPDATE permission_decisions SET decision='human',reason_code='RULE_REVOKED' WHERE action_id IN (SELECT id FROM reset)`.execute(
          trx,
        );
        await audit(trx, user, "permission.trust.changed", target);
      });
      return { ok: true };
    },
  );
  app.get("/api/v1/permissions/options", async (req) => {
    const u = await ctx.identity(req);
    const cfg = await permissionSettings(db, u.organization_id);
    return { arbiterEnabled: cfg.enabled };
  });
  app.get("/api/v1/admin/approval-statistics", async (req) => {
    const u = await ctx.identity(req, true);
    requireSystem(u);
    const stats = (
      await sql`SELECT count(*)::int total,count(*) FILTER(WHERE d.source='rule' AND d.decision='allow')::int rules,count(*) FILTER(WHERE d.source='rule' AND d.decision='deny')::int blocked,count(*) FILTER(WHERE d.source='arbiter' AND d.decision='allow')::int automatic,count(*) FILTER(WHERE d.source='full')::int unrestricted,count(*) FILTER(WHERE d.source='human' AND d.decision='allow')::int approved,count(*) FILTER(WHERE d.source='human' AND d.decision='deny')::int rejected,count(*) FILTER(WHERE d.source='arbiter' AND d.decision<>'allow')::int unresolved,round(avg(d.elapsed_ms) FILTER(WHERE d.review_calls>0))::int latency,coalesce(sum((d.usage->>'totalTokens')::bigint),0)::float8 tokens,coalesce(sum(d.review_calls),0)::int calls,count(*) FILTER(WHERE d.review_calls>1)::int AS "second" FROM permission_decisions d JOIN code_actions a ON a.id=d.action_id JOIN chat_runs r ON r.id=a.run_id JOIN conversations c ON c.id=r.conversation_id WHERE c.organization_id=${u.organization_id} AND d.created_at>now()-interval '7 days'`.execute(
        db,
      )
    ).rows[0];
    const recent = (
      await sql`SELECT a.id,a.tool,d.model,d.created_at,d.decision,coalesce(d.initial_reason,d.reason_code) reason FROM permission_decisions d JOIN code_actions a ON a.id=d.action_id JOIN chat_runs r ON r.id=a.run_id JOIN conversations c ON c.id=r.conversation_id WHERE c.organization_id=${u.organization_id} AND c.owner_id=${u.id} AND r.owner_id=${u.id} AND c.project_id IS NULL AND d.created_at>now()-interval '7 days' AND d.review_calls>0 ORDER BY d.created_at DESC LIMIT 40`.execute(
        db,
      )
    ).rows;
    return { stats, recent };
  });
  app.post<{
    Body: {
      model: string;
      providerId: string;
      actionId?: string;
      reasoning?: string;
      timeoutSeconds?: number;
      maxTokens?: number;
    };
  }>(
    "/api/v1/admin/approval-preview",
    {
      schema: {
        body: object(
          {
            model: { type: "string", minLength: 1, maxLength: 200 },
            providerId: uuid,
            actionId: uuid,
            reasoning: { type: "string", enum: [...reasoningLevels] },
            timeoutSeconds: { type: "integer", minimum: 5, maximum: 120 },
            maxTokens: {
              type: "integer",
              minimum: 256,
              maximum: maxReviewTokens,
            },
          },
          ["model", "providerId"],
        ),
      },
    },
    async (req) => {
      const u = await ctx.identity(req, true);
      requireSystem(u);
      await rateLimit(db, "approval-preview:" + u.id, 12);
      if (!ctx.config.providerEncryptionKey)
        fail(503, "PROVIDERS_NOT_CONFIGURED");
      validateReviewer(
        (await assistantSettings(db, u.organization_id)).models,
        req.body.providerId,
        req.body.model,
        req.body.reasoning,
        req.body.maxTokens,
      );
      await audit(
        db,
        u,
        "permission.preview",
        req.body.actionId ?? req.body.providerId,
      );
      return inspectReviewer(db, u, ctx.config.providerEncryptionKey, req.body);
    },
  );
  app.get("/api/v1/admin/permission-settings", async (req) => {
    const u = await ctx.identity(req, true);
    requireSystem(u);
    return {
      settings: await permissionSettings(db, u.organization_id),
      models: (await assistantSettings(db, u.organization_id)).models,
    };
  });
  app.put<{ Body: PermissionSettingsInput }>(
    "/api/v1/admin/permission-settings",
    { schema: { body: permissionSettingsJsonSchema } },
    async (req) => {
      const u = await ctx.identity(req, true);
      requireSystem(u);
      const b = req.body;
      const { models } = await assistantSettings(db, u.organization_id);
      if (b.enabled || b.reasoning)
        validateReviewer(
          models,
          b.providerId,
          b.model,
          b.reasoning,
          b.outputTokens,
        );
      if (b.secondaryModel || b.secondaryProviderId || b.secondaryReasoning)
        validateReviewer(
          models,
          b.secondaryProviderId,
          b.secondaryModel,
          b.secondaryReasoning,
          b.outputTokens,
        );
      await db.transaction().execute(async (trx) => {
        await sql`INSERT INTO permission_settings(organization_id,enabled,provider_id,model,secondary_provider_id,secondary_model,reasoning,secondary_reasoning,max_calls,timeout_seconds,output_tokens) VALUES (${u.organization_id}::uuid,${b.enabled},${b.providerId}::uuid,${b.model},${b.secondaryProviderId ?? null}::uuid,${b.secondaryModel ?? null},${b.reasoning ?? null},${b.secondaryReasoning ?? null},${b.maxCalls ?? 0},${b.timeoutSeconds ?? 30},${b.outputTokens ?? defaultReviewTokens}) ON CONFLICT(organization_id) DO UPDATE SET enabled=EXCLUDED.enabled,provider_id=EXCLUDED.provider_id,model=EXCLUDED.model,secondary_provider_id=EXCLUDED.secondary_provider_id,secondary_model=EXCLUDED.secondary_model,reasoning=EXCLUDED.reasoning,secondary_reasoning=EXCLUDED.secondary_reasoning,max_calls=EXCLUDED.max_calls,timeout_seconds=EXCLUDED.timeout_seconds,output_tokens=EXCLUDED.output_tokens,version=gen_random_uuid()`.execute(
          trx,
        );
        // A changed policy invalidates approvals that have not begun execution.
        await sql`WITH changed AS (UPDATE code_actions a SET status='pending',decided_at=NULL FROM permission_decisions d,chat_runs r,conversations c WHERE d.action_id=a.id AND d.source='arbiter' AND a.status='approved' AND r.id=a.run_id AND c.id=r.conversation_id AND c.organization_id=${u.organization_id}::uuid RETURNING a.id) UPDATE permission_decisions SET decision='human',reason_code='POLICY_CHANGED' WHERE action_id IN (SELECT id FROM changed)`.execute(
          trx,
        );
        await audit(trx, u, "permission.settings.updated", u.organization_id);
      });
      return { ok: true };
    },
  );
  app.post<{ Body: { clientId: string; close?: boolean } }>(
    "/api/v1/permissions/session",
    {
      schema: {
        body: object({ clientId: uuid, close: { type: "boolean" } }, [
          "clientId",
        ]),
      },
    },
    async (req) => {
      const u = await ctx.identity(req);
      const row =
        await sql`UPDATE permission_grants SET expires_at=CASE WHEN ${!!req.body.close} THEN now() ELSE now()+interval '60 seconds' END WHERE owner_id=${u.id} AND organization_id=${u.organization_id} AND client_id=${req.body.clientId} AND expires_at>now() AND revoked_at IS NULL RETURNING id`.execute(
          db,
        );
      return { active: !!row.rows.length };
    },
  );
  app.get("/api/v1/permissions/grants", async (req) => {
    const u = await ctx.identity(req);
    return {
      grants: (
        await sql`SELECT g.id,g.tool,g.scope,g.matcher,g.blocked,g.lifetime,CASE WHEN isfinite(g.expires_at) THEN g.expires_at END expires_at,g.created_at,c.title AS conversation_title,w.name AS workspace_name,left(a.input,500) AS preview FROM permission_grants g LEFT JOIN conversations c ON c.id=g.conversation_id LEFT JOIN desktop_workspaces w ON 'desktop:'||w.id::text=g.workspace_key LEFT JOIN code_actions a ON a.id=g.action_id WHERE g.owner_id=${u.id}::uuid AND g.organization_id=${u.organization_id}::uuid AND g.revoked_at IS NULL AND g.expires_at>now() AND (g.run_limit IS NULL OR EXISTS (SELECT 1 FROM chat_runs r WHERE r.id=g.run_limit AND r.status='running')) ORDER BY g.created_at DESC LIMIT 200`.execute(
          db,
        )
      ).rows,
    };
  });
  app.delete<{ Params: { id: string } }>(
    "/api/v1/permissions/grants/:id",
    { schema: { params: object({ id: uuid }) } },
    async (req) => {
      const u = await ctx.identity(req);
      await db.transaction().execute(async (trx) => {
        const row = (
          await sql`UPDATE permission_grants SET revoked_at=now() WHERE id=${req.params.id}::uuid AND owner_id=${u.id}::uuid AND organization_id=${u.organization_id}::uuid AND revoked_at IS NULL RETURNING id`.execute(
            trx,
          )
        ).rows[0];
        if (!row) fail(404, "NOT_FOUND");
        await sql`WITH changed AS (UPDATE code_actions a SET status='pending',decided_at=NULL FROM permission_decisions d WHERE d.action_id=a.id AND d.grant_id=${req.params.id}::uuid AND a.status='approved' RETURNING a.id) UPDATE permission_decisions SET decision='human',reason_code='RULE_REVOKED' WHERE action_id IN (SELECT id FROM changed)`.execute(
          trx,
        );
        await audit(trx, u, "permission.grant.revoked", req.params.id);
      });
      return { ok: true };
    },
  );
}
