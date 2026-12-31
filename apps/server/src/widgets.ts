import type { FastifyInstance, FastifyRequest } from "fastify";
import type { AuthContext } from "./auth.ts";
import { sql, type Database } from "@runoza/db";
import { owned, chatEnabled } from "@runoza/chat";
import { fail, rateLimit } from "@runoza/auth";
import {
  widgetViewsSchema,
  resolveSelection,
  object,
  uuid,
  type WidgetMeta,
  type WidgetDefinition,
  type WidgetSelection,
} from "@runoza/contracts";
import { registerWidgetFrame } from "./widget-frame.ts";

type Params = { id: string; key: string };
const params = object(
  { id: uuid, key: { type: "string", pattern: "^[0-9a-f]{12}$" } },
  ["id", "key"],
);
export function registerWidgets(app: FastifyInstance, ctx: AuthContext) {
  registerWidgetFrame(app);
  const path = "/api/v1/conversations/:id/widgets/:key";
  async function access(
    db: Database,
    req: FastifyRequest<{ Params: Params }>,
    write = false,
  ) {
    const u = await ctx.identity(req);
    await chatEnabled(db, u.organization_id);
    const { id, key } = req.params;
    const conversation = await owned(db, u, id, write);
    const row = (
      await sql<{
        meta: WidgetMeta;
        definition: WidgetDefinition;
        owner_id: string;
        available: boolean;
      }>`SELECT w.meta,w.definition,r.owner_id,EXISTS(SELECT 1 FROM mcp_connections c JOIN feature_flags f ON f.organization_id=c.organization_id WHERE c.organization_id=${u.organization_id}::uuid AND c.id::text=w.definition#>>'{app,connection}' AND c.enabled AND f.flags->>'mcp'='true' AND c.allowed_tools ? (w.definition#>>'{app,tool}') AND (c.visibility='organization' OR (c.visibility='personal' AND c.owner_id=${u.id}::uuid) OR (c.visibility='project' AND c.project_id=${conversation.project_id ?? null}::uuid))) available
 FROM inline_widgets w JOIN messages m ON m.id=w.message_id LEFT JOIN chat_runs r ON r.assistant_message_id=m.id
 WHERE w.key=${key} AND m.conversation_id=${id}::uuid`.execute(db)
    ).rows[0];
    if (
      !row ||
      (row.meta.external && (!row.available || row.owner_id !== u.id))
    )
      fail(404, "NOT_FOUND");
    return {
      user: u.id,
      key,
      record: { ...row.meta, definition: row.definition },
    };
  }
  app.get<{ Params: Params }>(
    path,
    { schema: { params } },
    async (req, reply) => {
      const { key, user, record } = await access(ctx.db, req);
      const state = (
        await sql<{
          state: unknown;
        }>`SELECT state FROM widget_states WHERE widget=${key} AND account=${user}::uuid`.execute(
          ctx.db,
        )
      ).rows[0]?.state;
      const comments = (
        await sql`SELECT c.id,c.body,c.selection,c.resolved,c.parent,c.created_at created,u.name author FROM widget_comments c JOIN users u ON u.id=c.author WHERE c.widget=${key} ORDER BY c.created_at LIMIT 500`.execute(
          ctx.db,
        )
      ).rows;
      reply.header("Cache-Control", "private, no-store");
      return { record, state: state ?? {}, comments };
    },
  );
  app.post<{ Params: Params; Body: { state: Record<string, unknown> } }>(
    path + "/state",
    {
      bodyLimit: 32768,
      schema: {
        params,
        body: object(
          { state: { type: "object", additionalProperties: true } },
          ["state"],
        ),
      },
    },
    async (req) => {
      const { key, user } = await access(ctx.db, req);
      if (!widgetViewsSchema.safeParse(req.body.state).success)
        fail(400, "INVALID_REQUEST");
      await sql`INSERT INTO widget_states(widget,account,state) VALUES (${key},${user}::uuid,${JSON.stringify(req.body.state)}::jsonb) ON CONFLICT(widget,account) DO UPDATE SET state=excluded.state`.execute(
        ctx.db,
      );
      return { ok: true };
    },
  );
  app.post<{
    Params: Params;
    Body: {
      parent?: string;
      body?: string;
      selection?: WidgetSelection;
      resolved?: boolean;
    };
  }>(
    path + "/comments",
    {
      bodyLimit: 20000,
      schema: {
        params,
        body: object(
          {
            parent: uuid,
            body: { type: "string", maxLength: 3000 },
            selection: { type: "object", additionalProperties: true },
            resolved: { type: "boolean" },
          },
          [],
        ),
      },
    },
    async (req) =>
      ctx.db.transaction().execute(async (db) => {
        const { key, user, record } = await access(db, req, true);
        await rateLimit(db, "widget-comments:" + user, 60);
        const { parent, body, selection, resolved } = req.body;
        const root = parent
          ? (
              await sql<{
                selection: WidgetSelection;
              }>`SELECT selection FROM widget_comments WHERE id=${parent}::uuid AND widget=${key} AND parent IS NULL FOR UPDATE`.execute(
                db,
              )
            ).rows[0]
          : null;
        if (parent && !root) fail(404, "NOT_FOUND");
        if (resolved !== undefined && root) {
          await sql`UPDATE widget_comments SET resolved=${resolved} WHERE id=${parent}::uuid AND widget=${key}`.execute(
            db,
          );
        } else {
          if (!body?.trim() || (!root && !selection))
            fail(400, "INVALID_REQUEST");
          const target = root?.selection ?? selection!;
          try {
            resolveSelection(record, target);
          } catch {
            fail(400, "INVALID_REQUEST");
          }
          const count = (
            await sql<{
              n: number;
            }>`SELECT count(*)::int n FROM widget_comments WHERE widget=${key}`.execute(
              db,
            )
          ).rows[0].n;
          if (count >= 500) fail(400, "INVALID_REQUEST");
          await sql`INSERT INTO widget_comments(widget,author,parent,body,selection) VALUES (${key},${user}::uuid,${parent ?? null}::uuid,${body.trim()},${JSON.stringify(target)}::jsonb)`.execute(
            db,
          );
        }
        return { ok: true };
      }),
  );
}
