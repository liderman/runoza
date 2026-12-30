import type { FastifyInstance } from "fastify";
import { AuthError, fail, secretBox } from "@runoza/auth";
import { email, object, uuid } from "@runoza/contracts";
import { sql } from "@runoza/db";
import {
  deleteSite,
  listSites,
  siteAccess,
  validWebSlug,
  webFileType,
} from "@runoza/resources";
import type { StorageService } from "@runoza/storage";
import type { AuthContext } from "./auth.ts";

const params = object({ id: uuid });
type Key = { Params: { id: string } };
const prefix = "/api/v1/artifacts";
export function registerWebArtifacts(
  app: FastifyInstance,
  { db, config, identity }: AuthContext,
  storage: StorageService,
) {
  const origin = config.publicOrigin;
  app.get(prefix, async (req) => ({
    artifacts: await listSites(db, await identity(req), origin),
  }));
  app.put<
    Key & { Body: { visibility: "private" | "organization" | "public" } }
  >(
    prefix + "/:id/visibility",
    {
      schema: {
        params,
        body: object({
          visibility: {
            type: "string",
            enum: ["private", "organization", "public"],
          },
        }),
      },
    },
    async (req) => {
      await siteAccess(db, await identity(req), req.params.id, req.body);
      return { ok: true };
    },
  );
  app.put<
    Key & { Body: { email: string; role: "viewer" | "editor" | "remove" } }
  >(
    prefix + "/:id/member",
    {
      schema: {
        params,
        body: object({
          email,
          role: { type: "string", enum: ["viewer", "editor", "remove"] },
        }),
      },
    },
    async (req) => {
      await siteAccess(db, await identity(req), req.params.id, req.body);
      return { ok: true };
    },
  );
  app.delete<Key>(prefix + "/:id", { schema: { params } }, async (req) => {
    await deleteSite(db, storage, await identity(req), req.params.id);
    return { ok: true };
  });

  app.get<{ Params: { slug: string } }>("/a/:slug", async (req, reply) => {
    if (!validWebSlug(req.params.slug)) fail(404, "ARTIFACT_MISSING");
    return reply.redirect("/a/" + encodeURIComponent(req.params.slug) + "/");
  });
  app.get<{ Params: { slug: string; "*": string } }>(
    "/a/:slug/*",
    async (req, reply) => {
      const slug = req.params.slug;
      if (!validWebSlug(slug)) fail(404, "ARTIFACT_MISSING");
      const raw = req.params["*"];
      const match = /^~([^/]{1,256})\/(.*)$/.exec(raw);
      const file = match ? match[2]! : raw;
      const path =
        file === "" || file.endsWith("/") ? file + "index.html" : file;
      const type = webFileType(path);
      const site =
        (
          await sql<{
            id: string;
            visibility: string;
            published_revision: number;
          }>`SELECT id,visibility,published_revision FROM web_artifacts WHERE slug=${slug}`.execute(
            db,
          )
        ).rows[0] ?? fail(404, "ARTIFACT_MISSING");
      const root = origin + "/a/" + encodeURIComponent(slug) + "/";
      const scope = "artifact:" + site.id + ":" + site.published_revision;
      let session: string | null = null;
      let base = root;
      // A sandboxed document has an opaque origin. Its relative subrequests
      // cannot rely on SameSite cookies. Scope the asset grant to this live
      // version and revalidate the session and ACL on each request.
      if (site.visibility !== "public") {
        const box = secretBox(config.encryptionKey);
        if (match) {
          try {
            const grant = JSON.parse(box.open(match[1]!, scope));
            if (grant.expires > Date.now()) session = grant.session;
          } catch {
            /* reject malformed or stale grants below */
          }
          if (!session) fail(404, "ARTIFACT_MISSING");
          base += "~" + match[1] + "/";
        } else {
          const actor = await identity(req).catch((err) => {
            if (err instanceof AuthError && err.status === 401)
              fail(404, "ARTIFACT_MISSING");
            throw err;
          });
          session = actor.session_id;
          base +=
            "~" +
            box.seal(
              JSON.stringify({ session, expires: Date.now() + 3600000 }),
              scope,
            ) +
            "/";
        }
      } else if (match) fail(404, "ARTIFACT_MISSING");
      const record =
        (
          await sql<{
            object_key: string;
          }>`SELECT f.object_key FROM web_artifacts a
 JOIN web_artifact_files f ON f.artifact_id=a.id AND f.live AND f.path=${path}
 WHERE a.id=${site.id} AND a.published_revision=${site.published_revision} AND
 (a.visibility='public' OR EXISTS (
 SELECT 1 FROM sessions s JOIN users u ON u.id=s.user_id AND NOT u.disabled
 JOIN memberships m ON m.user_id=u.id AND m.organization_id=a.organization_id
 WHERE s.id=${session}::uuid AND s.expires_at>now() AND
 (a.visibility='organization' OR a.owner_id=u.id OR EXISTS(SELECT 1 FROM web_artifact_members p WHERE p.artifact_id=a.id AND p.user_id=u.id))))`.execute(
            db,
          )
        ).rows[0] ?? fail(404, "ARTIFACT_MISSING");
      const content = await storage.get(record.object_key);
      reply
        .type(type)
        .header(
          "Content-Security-Policy",
          [
            "sandbox allow-scripts",
            "default-src 'none'",
            "script-src 'unsafe-inline' " + root,
            "style-src 'unsafe-inline' " + root,
            "img-src data: blob: " + root,
            "media-src data: blob: " + root,
            "connect-src " + root,
            "font-src data: " + root,
            "base-uri " + root,
            "frame-ancestors 'none'",
            "form-action 'none'",
            "worker-src 'none'",
          ].join("; "),
        )
        .header("Cross-Origin-Opener-Policy", "same-origin")
        .header("X-Content-Type-Options", "nosniff")
        .header("Referrer-Policy", "no-referrer")
        .header(
          "Permissions-Policy",
          "camera=(), microphone=(), geolocation=(), display-capture=()",
        );
      if (match || site.visibility === "public")
        reply.header("Access-Control-Allow-Origin", "*");
      if (
        site.visibility !== "public" &&
        !match &&
        type.startsWith("text/html")
      ) {
        const html = Buffer.concat(await content.body.toArray()).toString(
          "utf8",
        );
        const dir = path
          .split("/")
          .slice(0, -1)
          .map(encodeURIComponent)
          .map((p) => p + "/")
          .join("");
        const tag = '<base href="' + base + dir + '">';
        return reply.send(
          html.replace(/^(\s*<!doctype\s+html\s*>)?/i, (m) => m + tag),
        );
      }
      return reply.send(content.body);
    },
  );
}
