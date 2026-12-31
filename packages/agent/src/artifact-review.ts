import { createHash } from "node:crypto";
import { widgetFile } from "./widgets.ts";
import { sql, type Database } from "@runoza/db";
import { safeRelativePath } from "@runoza/permissions";
import { webReference } from "@runoza/resources";

function requestedSite(request: string, origin: string, slug: string) {
  // A path in the query string of a different site is not a reference.
  for (const token of request.split(/[\s<>()\[\]"'«»]+/u)) {
    const value = token.replace(/[.,!?。،:;]+$/u, "");
    if (!value.startsWith("/a/") && !value.startsWith(origin + "/a/")) continue;
    try {
      if (webReference(value, origin) === slug) return true;
    } catch {
      /* Ignore unrelated links. */
    }
  }
  return false;
}

// Private publication is still a model decision. Only the built-in executor
// can supply this evidence. Never infer it from an MCP name or model output.
export function privateArtifacts(
  db: Database,
  runId: string,
  scope: {
    owner_id: string;
    organization_id: string;
    desktop_workspace_id?: string | null;
    project_id?: string | null;
    approval_mode: string;
  },
  request: string,
) {
  const versions = new Map<string, { revision: number; uploaded: boolean }>();
  return async (
    name: string,
    args: Record<string, unknown>,
    origin: string,
  ) => {
    if (
      scope.approval_mode !== "arbiter" ||
      scope.desktop_workspace_id ||
      scope.project_id
    )
      return;
    if (name === "artifact_list") return;
    let revision: number | undefined;
    let uploaded = false;
    let existing = false;
    const hashes = new Map<string, string>();
    if (name !== "artifact_create") {
      const key = webReference(args.ref, origin);
      const site = (
        await sql<{
          id: string;
          slug: string | null;
          revision: number;
          published_revision: number | null;
        }>`SELECT id,slug,revision,published_revision FROM web_artifacts a
        WHERE owner_id=${scope.owner_id}::uuid AND organization_id=${scope.organization_id}::uuid
          AND (id::text=${key} OR slug=${key}) AND visibility='private'
          AND NOT EXISTS (SELECT 1 FROM web_artifact_members WHERE artifact_id=a.id)`.execute(
          db,
        )
      ).rows[0];
      if (!site) return;
      const previous = versions.get(site.id);
      if (previous) {
        if (previous.revision !== site.revision) return;
        uploaded = previous.uploaded;
      } else {
        // Never adopt an unrelated draft. A new conversation can start from
        // a published version addressed by the user, not by a tool result.
        if (
          !site.slug ||
          site.revision !== site.published_revision ||
          !requestedSite(request, origin, site.slug)
        )
          return;
        existing = true;
      }
      revision = site.revision;
      if (name === "artifact_visibility") {
        if (args.visibility !== "private" && args.visibility !== "only_me")
          return;
      } else if (name === "artifact_upload") {
        if (
          args.revision !== revision ||
          !Array.isArray(args.files) ||
          !args.files.length ||
          args.files.length > 64 ||
          (args.remove !== undefined &&
            (!Array.isArray(args.remove) || args.remove.length))
        )
          return;
        const paths = args.files.map((f) => f?.source);
        for (const path of paths)
          if (typeof path === "string" && /^widget:[0-9a-f]{12}$/.test(path)) {
            const data = await widgetFile(db, runId, path);
            hashes.set(path, createHash("sha256").update(data).digest("hex"));
          }
        if (!paths.every((path) => hashes.has(path) || safeRelativePath(path)))
          return;
        const changes = await sql<{
          path: string;
          after_hash: string;
          created: boolean;
        }>`SELECT DISTINCT ON (w.path) w.path,w.after_hash,
          bool_or(x.tool='write_file' AND w.before_hash IS NULL) OVER (PARTITION BY w.path) AS created
          FROM workspace_changes w JOIN code_actions x ON x.id=w.action_id
          WHERE w.run_id=${runId}::uuid AND w.path=ANY(${paths}::text[]) AND w.coverage='managed_write'
            AND w.status='completed' AND x.status='completed' AND x.tool IN ('write_file','edit_file')
          ORDER BY w.path,w.created_at DESC`.execute(db);
        for (const row of changes.rows)
          if (row.created && /^[a-f0-9]{64}$/.test(row.after_hash))
            hashes.set(row.path, row.after_hash);
        if (!paths.every((path) => hashes.has(path))) return;
        uploaded = true;
      } else if (name === "artifact_publish") {
        if (!uploaded || args.revision !== revision) return;
        uploaded = false;
      } else if (name !== "artifact_read") return;
    }
    return {
      revision,
      existing,
      hashes,
      record(result: unknown) {
        const site = result as { id: string; revision: number };
        if (name === "artifact_read") {
          if (
            revision !== undefined &&
            site.revision === revision &&
            !versions.has(site.id)
          )
            versions.set(site.id, { revision, uploaded: false });
          return;
        }
        // A visibility call may return a later snapshot after its transaction.
        const next = revision === undefined ? 0 : revision + 1;
        if (site.revision === next)
          versions.set(site.id, { revision: next, uploaded });
      },
    };
  };
}
export type ArtifactReview = Awaited<
  ReturnType<ReturnType<typeof privateArtifacts>>
>;
