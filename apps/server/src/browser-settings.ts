import type { FastifyInstance } from "fastify";
import { assistantSettings } from "@runoza/chat";
import { audit, fail, requireSystem } from "@runoza/auth";
import { object, uuid } from "@runoza/contracts";
import { sql } from "@runoza/db";
import type { AuthContext } from "./auth.ts";

type Selection = { providerId: string; id: string };
type BrowserSettings = {
  captchaBypassEnabled: boolean;
  captchaModel?: Selection | null;
};

export function registerBrowserRoutes(app: FastifyInstance, ctx: AuthContext) {
  const path = "/api/v1/admin/browser-settings";
  async function read() {
    const row = (
      await sql<BrowserSettings>`SELECT captcha_bypass_enabled AS "captchaBypassEnabled" FROM browser_settings WHERE id=1`.execute(
        ctx.db,
      )
    ).rows[0];
    if (!row) throw new Error("Missing browser settings");
    return row;
  }

  app.get("/api/v1/browser-settings", async (req) => {
    await ctx.identity(req);
    return read();
  });
  app.get(path, async (req) => {
    const actor = await ctx.identity(req, true);
    requireSystem(actor);
    const org = actor.organization_id;
    const { models } = await assistantSettings(ctx.db, org);
    const captchaModel =
      (
        await sql<Selection>`SELECT provider_id AS "providerId",model AS id FROM browser_captcha_models WHERE organization_id=${org}::uuid`.execute(
          ctx.db,
        )
      ).rows[0] ?? null;
    return { ...(await read()), captchaModel, models };
  });
  app.put<{ Body: BrowserSettings }>(
    path,
    {
      schema: {
        body: object(
          {
            captchaBypassEnabled: { type: "boolean" },
            captchaModel: {
              anyOf: [
                { type: "null" },
                object(
                  {
                    providerId: uuid,
                    id: { type: "string", minLength: 1, maxLength: 512 },
                  },
                  ["providerId", "id"],
                ),
              ],
            },
          },
          ["captchaBypassEnabled"],
        ),
      },
    },
    async (req) => {
      const actor = await ctx.identity(req, true);
      requireSystem(actor);
      return ctx.db.transaction().execute(async (trx) => {
        const result = (
          await sql<BrowserSettings>`UPDATE browser_settings SET captcha_bypass_enabled=${req.body.captchaBypassEnabled},updated_at=now() WHERE id=1 RETURNING captcha_bypass_enabled AS "captchaBypassEnabled"`.execute(
            trx,
          )
        ).rows[0];
        if (!result) throw new Error("Missing browser settings");
        // An older client can still change the switch without resetting the model.
        const selection = req.body.captchaModel;
        const org = actor.organization_id;
        if (selection === null) {
          await sql`DELETE FROM browser_captcha_models WHERE organization_id=${org}::uuid`.execute(
            trx,
          );
        } else if (selection) {
          const saved =
            await sql`INSERT INTO browser_captcha_models(organization_id,provider_id,model)
            SELECT p.organization_id,p.id,m.id FROM provider_connections p JOIN provider_models m ON m.provider_id=p.id
            WHERE p.organization_id=${org}::uuid AND p.id=${selection.providerId}::uuid AND m.id=${selection.id} AND p.enabled AND m.enabled
            ON CONFLICT(organization_id) DO UPDATE SET provider_id=excluded.provider_id,model=excluded.model RETURNING model`.execute(
              trx,
            );
          if (!saved.rows.length) fail(400, "MODEL_UNAVAILABLE");
        }
        if (selection !== undefined) result.captchaModel = selection;
        await audit(trx, actor, "browser.settings.updated", null);
        return result;
      });
    },
  );
}
