import type { FastifyInstance } from "fastify";
import type { AuthContext } from "./auth.ts";
import { randomUUID } from "node:crypto";
import { sql } from "@runoza/db";
import { audit, fail, requireSystem, secretBox, rateLimit } from "@runoza/auth";
import { object, uuid, type SearchProviderView } from "@runoza/contracts";
import { searchDrivers, SearchError } from "@runoza/providers";

type Input = Omit<SearchProviderView, "id"> & { apiKey?: string };
type Stored = SearchProviderView & { secret_ciphertext: string };
export function registerSearch(app: FastifyInstance, ctx: AuthContext) {
  const { db, config } = ctx;
  const path = "/api/v1/admin/search-providers";
  const admin = async (req: Parameters<typeof ctx.identity>[0]) => {
    const user = await ctx.identity(req, true);
    requireSystem(user);
    return user;
  };
  const box = () => {
    if (!config.providerEncryptionKey) fail(503, "PROVIDERS_NOT_CONFIGURED");
    return secretBox(config.providerEncryptionKey);
  };
  const params = object({ id: uuid });
  const kinds = Array.from(searchDrivers, ([id, driver]) => ({
    id,
    name: driver.name,
  }));
  const keySchema = {
    type: "string",
    minLength: 1,
    maxLength: 1024,
    pattern: "^[!-~]+$",
  };
  const body = object(
    {
      name: {
        type: "string",
        maxLength: 60,
        minLength: 1,
        pattern: "^[^\\x00-\\x1f]+$",
      },
      kind: { type: "string", enum: kinds.map((k) => k.id) },
      enabled: { type: "boolean" },
      preferred: { type: "boolean" },
      apiKey: keySchema,
    },
    ["name", "kind", "enabled", "preferred"],
  );
  app.get(path, async (req) => {
    const u = await admin(req);
    return {
      kinds,
      providers: (
        await sql<SearchProviderView>`SELECT id,kind,name,enabled,preferred FROM search_providers WHERE organization_id=${u.organization_id} ORDER BY preferred DESC,created_at,id`.execute(
          db,
        )
      ).rows,
    };
  });
  for (const method of ["POST", "PUT"] as const)
    app.route<{ Body: Input; Params: { id: string } }>({
      url: path + (method === "PUT" ? "/:id" : ""),
      method,
      schema: { body, ...(method === "PUT" ? { params } : {}) },
      handler: async (req) => {
        const u = await admin(req),
          org = u.organization_id;
        const { enabled, kind, apiKey } = req.body,
          name = req.body.name.trim();
        if (!name || (!enabled && req.body.preferred))
          fail(400, "INVALID_REQUEST");
        const id = method === "POST" ? randomUUID() : req.params.id;
        await db.transaction().execute(async (trx) => {
          await sql`SELECT id FROM organizations WHERE id=${org} FOR UPDATE`.execute(
            trx,
          );
          const all = (
            await sql<Stored>`SELECT * FROM search_providers WHERE organization_id=${org}`.execute(
              trx,
            )
          ).rows;
          const old = all.find((p) => p.id === id);
          if (method === "PUT" && !old) fail(404, "NOT_FOUND");
          if (old && old.kind !== kind) fail(400, "INVALID_REQUEST");
          if (!old && !apiKey) fail(400, "PROVIDER_KEY_REQUIRED");
          if (
            all.some(
              (p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase(),
            )
          )
            fail(409, "SEARCH_NAME_TAKEN");
          const secret = apiKey
            ? box().seal(apiKey, "search:" + id)
            : old!.secret_ciphertext;
          if (req.body.preferred)
            await sql`UPDATE search_providers SET preferred=false WHERE organization_id=${org} AND preferred`.execute(
              trx,
            );
          if (old)
            await sql`UPDATE search_providers SET name=${name},secret_ciphertext=${secret},enabled=${enabled},preferred=${req.body.preferred} WHERE organization_id=${org} AND id=${id}`.execute(
              trx,
            );
          else
            await sql`INSERT INTO search_providers(id,organization_id,kind,name,secret_ciphertext,enabled,preferred) VALUES (${id},${org},${kind},${name},${secret},${enabled},${req.body.preferred})`.execute(
              trx,
            );
          await ensureDefault(trx, org);
          await audit(trx, u, old ? "search.updated" : "search.created", id);
        });
        return { id };
      },
    });
  app.delete<{ Params: { id: string } }>(
    path + "/:id",
    { schema: { params } },
    async (req) => {
      const u = await admin(req);
      await db.transaction().execute(async (trx) => {
        await sql`SELECT id FROM organizations WHERE id=${u.organization_id} FOR UPDATE`.execute(
          trx,
        );
        if (
          !(
            await sql`DELETE FROM search_providers WHERE id=${req.params.id} AND organization_id=${u.organization_id} RETURNING id`.execute(
              trx,
            )
          ).rows.length
        )
          fail(404, "NOT_FOUND");
        await ensureDefault(trx, u.organization_id);
        await audit(trx, u, "search.deleted", req.params.id);
      });
      return { ok: true };
    },
  );
  app.post<{ Body: { id?: string; kind: string; apiKey?: string } }>(
    path + "/test",
    {
      schema: {
        body: object(
          {
            id: uuid,
            kind: { type: "string", enum: kinds.map((k) => k.id) },
            apiKey: keySchema,
          },
          ["kind"],
        ),
      },
    },
    async (req) => {
      const u = await admin(req);
      await rateLimit(db, "search-test:" + u.id, 10, 60);
      const { id, kind, apiKey } = req.body;
      const old = id
        ? (
            await sql<Stored>`SELECT * FROM search_providers WHERE id=${id} AND organization_id=${u.organization_id}`.execute(
              db,
            )
          ).rows[0]
        : undefined;
      if (id && old?.kind !== kind) fail(404, "NOT_FOUND");
      if (!apiKey && !old) fail(400, "PROVIDER_KEY_REQUIRED");
      try {
        const key =
          apiKey ?? box().open(old!.secret_ciphertext, "search:" + id);
        const hits = await searchDrivers
          .get(kind)!
          .search(key, "Open source software", 1, AbortSignal.timeout(20000));
        return { ok: true, count: hits.length };
      } catch (e) {
        fail(502, e instanceof SearchError ? e.message : "SEARCH_UNAVAILABLE");
      }
    },
  );
}

async function ensureDefault(db: AuthContext["db"], org: string) {
  await sql`UPDATE search_providers SET preferred=true WHERE id=(SELECT id FROM search_providers WHERE organization_id=${org} AND enabled ORDER BY created_at,id LIMIT 1) AND NOT EXISTS (SELECT 1 FROM search_providers WHERE organization_id=${org} AND preferred)`.execute(
    db,
  );
}
