import type { FastifyInstance } from "fastify";
import { audit, fail, rateLimit, type Identity } from "@runoza/auth";
import { owned } from "@runoza/chat";
import { email, object, uuid } from "@runoza/contracts";
import { sql, type Database } from "@runoza/db";
import { projectAccess } from "@runoza/resources";
import type { AuthContext } from "./auth.ts";

type Member = { email: string; role: "editor" | "viewer" };
type Move = {
  source: string;
  projectId?: string;
  name?: string;
  members: Member[];
};

// The caller owns and holds the project lock, or just created the project.
export async function grantProjectMember(
  db: Database,
  u: Identity,
  project: string,
  member: Member,
) {
  const target = (
    await sql<{
      id: string;
    }>`SELECT u.id FROM users u JOIN memberships m ON m.user_id=u.id
    WHERE lower(u.email)=lower(${member.email}) AND m.organization_id=${u.organization_id}::uuid AND NOT u.disabled
    FOR SHARE OF u,m`.execute(db)
  ).rows[0];
  if (!target) fail(404, "NOT_FOUND");
  if (target.id === u.id) fail(400, "PROJECT_OWNER");
  await sql`INSERT INTO project_members(project_id,user_id,role) VALUES (${project}::uuid,${target.id}::uuid,${member.role})
    ON CONFLICT(project_id,user_id) DO UPDATE SET role=EXCLUDED.role`.execute(
    db,
  );
  await audit(db, u, "project.member_updated", target.id);
}

export function registerConversationMove(
  app: FastifyInstance,
  ctx: AuthContext,
) {
  app.post<{ Params: { id: string }; Body: Move }>(
    "/api/v1/conversations/:id/move",
    {
      schema: {
        params: object({ id: uuid }),
        body: object(
          {
            source: { anyOf: [uuid, { const: "" }] },
            projectId: uuid,
            name: { type: "string", minLength: 1, maxLength: 160 },
            members: {
              type: "array",
              items: object({ email, role: { enum: ["viewer", "editor"] } }),
            },
          },
          ["source", "members"],
        ),
      },
    },
    async (req) => {
      const u = await ctx.identity(req);
      const { source, projectId, name, members } = req.body;
      const target = projectId ?? null;
      const emails = new Set(members.map((m) => m.email.toLowerCase()));
      if (
        (name !== undefined && (!name.trim() || target)) ||
        emails.size !== members.length ||
        (!name && (source === (target ?? "") || (!target && members.length)))
      )
        fail(400, "INVALID_REQUEST");
      await rateLimit(ctx.db, "projects:" + u.id, 30);
      return ctx.db.transaction().execute(async (db) => {
        // Lock both projects in stable order, just like member changes and new runs.
        for (const id of [source, projectId]
          .filter((v): v is string => !!v)
          .sort())
          await projectAccess(db, u, id, "owner", true);
        const chat = await owned(db, u, req.params.id, true);
        if (!chat.canMove) fail(403, "FORBIDDEN");
        if ((chat.project_id ?? "") !== source) fail(409, "MOVE_CHANGED");
        const id = chat.id;
        if (
          chat.desktop_workspace_id ||
          (
            await sql`
        SELECT 1 FROM chat_runs WHERE conversation_id=${id}::uuid AND status IN ('queued','running')
        UNION ALL SELECT 1 FROM conversation_queued_inputs WHERE conversation_id=${id}::uuid AND status IN ('queued','needs_attention')
        UNION ALL SELECT 1 FROM rollback_operations WHERE conversation_id=${id}::uuid AND status IN ('queued','running')
        UNION ALL SELECT 1 FROM terminal_sessions WHERE conversation_id=${id}::uuid AND status='open'
        UNION ALL SELECT 1 FROM workspace_requests WHERE conversation_id=${id}::uuid AND status IN ('queued','running')
        UNION ALL SELECT 1 FROM schedules WHERE enabled AND config->>'conversationId'=${id}
        UNION ALL SELECT 1 FROM schedule_runs WHERE status='pending' AND config->>'conversationId'=${id}
        LIMIT 1`.execute(db)
          ).rows.length
        )
          fail(409, "MOVE_BUSY");
        let destination = target;
        if (name) {
          destination = (
            await sql<{
              id: string;
            }>`INSERT INTO projects(organization_id,owner_id,name) VALUES (${u.organization_id}::uuid,${u.id}::uuid,${name.trim()}) RETURNING id`.execute(
              db,
            )
          ).rows[0].id;
          for (const member of members)
            await grantProjectMember(db, u, destination, member);
        } else if (target) {
          // The confirmation is an audience snapshot, never a request to modify this project's ACL.
          const actual = (
            await sql<Member>`SELECT u.email,m.role FROM project_members m JOIN users u ON u.id=m.user_id WHERE m.project_id=${target}::uuid`.execute(
              db,
            )
          ).rows;
          const expected = new Map(members.map((m) => [m.email, m.role]));
          if (
            actual.length !== expected.size ||
            actual.some((m) => expected.get(m.email) !== m.role)
          )
            fail(409, "MOVE_CHANGED");
        }
        await sql`UPDATE permission_grants SET revoked_at=now() WHERE conversation_id=${id}::uuid AND revoked_at IS NULL`.execute(
          db,
        );
        await sql`UPDATE conversations SET project_id=${destination}::uuid,updated_at=now() WHERE id=${id}::uuid`.execute(
          db,
        );
        await audit(db, u, "conversation.moved", id);
        return { projectId: destination };
      });
    },
  );
}
