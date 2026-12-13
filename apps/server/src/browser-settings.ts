import type { FastifyInstance } from "fastify";
import { audit, requireSystem } from "@runoza/auth";
import { object } from "@runoza/contracts";
import { sql } from "@runoza/db";
import type { AuthContext } from "./auth.ts";

type BrowserSettings = { captchaBypassEnabled: boolean };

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
    requireSystem(await ctx.identity(req, true));
    return read();
  });
  app.put<{ Body: BrowserSettings }>(
    path,
    {
      schema: {
        body: object({ captchaBypassEnabled: { type: "boolean" } }, [
          "captchaBypassEnabled",
        ]),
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
        await audit(trx, actor, "browser.settings.updated", null);
        return result;
      });
    },
  );
}
