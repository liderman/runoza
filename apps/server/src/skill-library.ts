import type { FastifyInstance } from "fastify";
import {
  object,
  uuid,
  publicationProperties,
  type SkillPublication,
} from "@runoza/contracts";
import { requireSystem, audit } from "@runoza/auth";
import {
  skillLibrary,
  publishSkill,
  setSkillPreference,
  type LibraryPreference,
  skillDirectories,
  syncSkillLibrary,
} from "@runoza/resources";
import type { AuthContext } from "./auth.ts";

export function registerSkillLibrary(app: FastifyInstance, ctx: AuthContext) {
  const { db } = ctx;
  app.get("/api/v1/skills/library", async (req) => {
    const u = await ctx.identity(req);
    return {
      items: (await skillLibrary(db, u)).filter(
        (x) => x.visibility === "organization",
      ),
    };
  });
  app.post<{ Body: SkillPublication }>(
    "/api/v1/skills/library",
    {
      schema: {
        body: object(publicationProperties, [
          "name",
          "description",
          "category",
        ]),
      },
    },
    async (req) => {
      const u = await ctx.identity(req);
      return db.transaction().execute((trx) => publishSkill(trx, u, req.body));
    },
  );
  app.put<{ Params: { id: string }; Body: LibraryPreference }>(
    "/api/v1/skills/library/:id",
    {
      schema: {
        params: object({ id: uuid }),
        body: object(
          {
            action: { enum: ["like", "install", "defaults"] },
            enabled: { type: ["boolean", "null"] },
            pinned: { type: "boolean" },
          },
          ["action", "enabled"],
        ),
      },
    },
    async (req) => {
      const u = await ctx.identity(req);
      if (req.body.action === "defaults") requireSystem(u);
      await db
        .transaction()
        .execute((trx) => setSkillPreference(trx, u, req.params.id, req.body));
      return { ok: true };
    },
  );
  app.get("/api/v1/admin/skill-directories", async (req) => {
    requireSystem(await ctx.identity(req));
    return { roots: skillDirectories() };
  });
  app.post("/api/v1/admin/skill-directories/refresh", async (req) => {
    const u = await ctx.identity(req);
    requireSystem(u);
    const result = await syncSkillLibrary(db, u.organization_id);
    await audit(db, u, "skill.library.refreshed", u.organization_id);
    return result;
  });
}
