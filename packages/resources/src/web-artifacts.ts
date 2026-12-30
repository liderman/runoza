import { randomBytes, randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { fail, type Identity } from "@runoza/auth";
import { sql, type Database } from "@runoza/db";
import type { StorageService } from "@runoza/storage";

type Actor = Pick<Identity, "id" | "organization_id">;
type Visibility = "private" | "organization" | "public";
type Role = "owner" | "viewer" | "editor";
interface Site {
  id: string;
  name: string;
  description: string;
  slug: string | null;
  visibility: Visibility;
  revision: number;
  published_revision: number | null;
  role: Role;
  author: string;
  created_at: Date;
  updated_at: Date;
  published_at: Date | null;
  members: { email: string; role: Exclude<Role, "owner"> }[];
}
const types: Record<string, string> = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  json: "application/json",
  txt: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  avif: "image/avif",
  webp: "image/webp",
  gif: "image/gif",
  ico: "image/x-icon",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  mp4: "video/mp4",
  webm: "video/webm",
};
export function webFileType(path: string) {
  const ext =
    typeof path === "string"
      ? (path.split("/").at(-1)?.split(".").slice(1).pop()?.toLowerCase() ?? "")
      : "";
  if (
    typeof path !== "string" ||
    path.length > 300 ||
    !path.includes(".") ||
    !Object.hasOwn(types, ext) ||
    path
      .split("/")
      .some(
        (part) =>
          !/^[-_\p{L}\p{N}][\p{L}\p{N}\p{M}._ -]*$/u.test(part) ||
          /[. ]$/.test(part),
      )
  )
    fail(400, "ARTIFACT_PATH");
  return types[ext]!;
}
function field(value: unknown, max: number, empty = false) {
  if (
    typeof value !== "string" ||
    (!empty && !value.trim()) ||
    value.length > max ||
    value.includes("\0")
  )
    fail(400, "ARTIFACT_INPUT");
  return value.trim();
}
export function webReference(value: unknown, origin: string) {
  const ref = field(value, 512);
  if (/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(ref)) return ref;
  const path = ref.startsWith(origin + "/") ? ref.slice(origin.length) : ref;
  const match = /^\/a\/([^/]+)\/?$/.exec(path);
  if (match) {
    try {
      const slug = decodeURIComponent(match[1]!);
      if (validWebSlug(slug)) return slug;
    } catch {
      /* malformed URL */
    }
  }
  return fail(400, "ARTIFACT_REFERENCE");
}
export function validWebSlug(slug: string) {
  return /^[\p{L}\p{N}-]+-[a-f0-9]{20}$/u.test(slug);
}
function webSlug(title: string) {
  const clean = title
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-/, "");
  let name = "";
  for (const char of clean) {
    if (encodeURIComponent(name + char).length > 72) break;
    name += char;
  }
  return (
    (name.replace(/-$/, "") || "app") + "-" + randomBytes(10).toString("hex")
  );
}
function describe(s: Site, origin: string) {
  return {
    id: s.id,
    name: s.name,
    description: s.description,
    author: s.author,
    role: s.role,
    visibility: s.visibility,
    url: s.slug ? origin + "/a/" + encodeURIComponent(s.slug) + "/" : null,
    invitations: s.members.length,
    createdAt: s.created_at,
    updatedAt: s.updated_at,
    publishedAt: s.published_at,
    revision: s.revision,
    hasDraft: s.role !== "viewer" && s.revision !== s.published_revision,
  };
}
async function sites(db: Database, u: Actor, key?: string) {
  return (
    await sql<Site>`SELECT a.*,author.name AS author,
 CASE WHEN a.owner_id=${u.id}::uuid THEN 'owner' ELSE coalesce(m.role,'viewer') END AS role,
 CASE WHEN a.owner_id=${u.id}::uuid THEN (SELECT coalesce(json_agg(json_build_object('email',p.email,'role',x.role) ORDER BY p.email),'[]'::json)
 FROM web_artifact_members x JOIN users p ON p.id=x.user_id WHERE x.artifact_id=a.id) ELSE '[]'::json END AS members
 FROM web_artifacts a JOIN users author ON author.id=a.owner_id
 JOIN memberships org ON org.organization_id=a.organization_id AND org.user_id=${u.id}::uuid
 JOIN users actor ON actor.id=org.user_id AND NOT actor.disabled
 LEFT JOIN web_artifact_members m ON m.artifact_id=a.id AND m.user_id=org.user_id
 WHERE a.organization_id=${u.organization_id}::uuid AND (a.owner_id=org.user_id OR m.role='editor' OR
 (a.slug IS NOT NULL AND (m.role='viewer' OR a.visibility IN ('organization','public'))))
 ${key ? sql`AND (a.id::text=${key} OR a.slug=${key})` : sql``}
 ORDER BY a.updated_at DESC, a.id`.execute(db)
  ).rows;
}
async function site(
  db: Database,
  u: Actor,
  key: string,
  permission: Role,
  lock = false,
) {
  // Serialize mutations before checking membership, including concurrent revocation.
  if (lock)
    await sql`SELECT id FROM web_artifacts WHERE organization_id=${u.organization_id}::uuid AND (id::text=${key} OR slug=${key}) FOR UPDATE`.execute(
      db,
    );
  const s = (await sites(db, u, key))[0] ?? fail(404, "ARTIFACT_MISSING");
  if (
    (permission === "owner" && s.role !== "owner") ||
    (permission === "editor" && s.role === "viewer")
  )
    fail(403, "ARTIFACT_FORBIDDEN");
  return s;
}
export async function listSites(db: Database, u: Actor, origin: string) {
  return (await sites(db, u)).map((s) => ({
    ...describe(s, origin),
    members: s.members,
  }));
}
export async function createSite(
  db: Database,
  u: Actor,
  origin: string,
  name: unknown,
  description: unknown,
) {
  const result = await db.transaction().execute(async (tx) => {
    await sql`SELECT id FROM organizations WHERE id=${u.organization_id} FOR UPDATE`.execute(
      tx,
    );
    if (
      (
        await sql`SELECT 1 FROM web_artifacts WHERE organization_id=${u.organization_id} HAVING count(*)>=1000`.execute(
          tx,
        )
      ).rows.length
    )
      fail(413, "ARTIFACT_LIMIT");
    return sql<{
      id: string;
    }>`INSERT INTO web_artifacts(organization_id,owner_id,name,description)
 SELECT m.organization_id,m.user_id,${field(name, 100)},${field(description ?? "", 2000, true)} FROM memberships m JOIN users p ON p.id=m.user_id
 WHERE m.organization_id=${u.organization_id}::uuid AND m.user_id=${u.id}::uuid AND NOT p.disabled RETURNING id`.execute(
      tx,
    );
  });
  return describe(
    await site(
      db,
      u,
      result.rows[0]?.id ?? fail(403, "ARTIFACT_FORBIDDEN"),
      "owner",
    ),
    origin,
  );
}
export async function siteAccess(
  db: Database,
  u: Actor,
  key: string,
  change:
    | { visibility: Visibility | "only_me" }
    | { email: string; role: "viewer" | "editor" | "remove" },
  expectedRevision?: number,
) {
  await db.transaction().execute(async (tx) => {
    const s = await site(tx, u, key, "owner", true);
    if (expectedRevision !== undefined && s.revision !== expectedRevision)
      fail(409, "ARTIFACT_CHANGED");
    if ("visibility" in change) {
      if (
        !["private", "organization", "public", "only_me"].includes(
          change.visibility,
        )
      )
        fail(400, "ARTIFACT_INPUT");
      if (change.visibility === "only_me")
        await sql`DELETE FROM web_artifact_members WHERE artifact_id=${s.id}`.execute(
          tx,
        );
      await sql`UPDATE web_artifacts SET visibility=${change.visibility === "only_me" ? "private" : change.visibility} WHERE id=${s.id}`.execute(
        tx,
      );
    } else {
      const email = field(change.email, 320).toLowerCase();
      if (change.role === "remove")
        await sql`DELETE FROM web_artifact_members WHERE artifact_id=${s.id} AND user_id=(SELECT id FROM users WHERE email=${email})`.execute(
          tx,
        );
      else {
        const target =
          await sql`INSERT INTO web_artifact_members (artifact_id,user_id,role)
 SELECT ${s.id},p.id,${change.role} FROM users p JOIN memberships m ON m.user_id=p.id
 WHERE p.email=${email} AND NOT p.disabled AND p.id<>${u.id} AND m.organization_id=${u.organization_id}
 ON CONFLICT(artifact_id,user_id) DO UPDATE SET role=excluded.role RETURNING user_id`.execute(
            tx,
          );
        if (!target.rows.length) fail(404, "ARTIFACT_USER");
      }
    }
    await sql`UPDATE web_artifacts SET updated_at=now(), revision=revision+1,
 published_revision=CASE WHEN published_revision=revision THEN revision+1 ELSE published_revision END WHERE id=${s.id}`.execute(
      tx,
    );
  });
}
// Object keys are immutable. The daily orphan sweep retries failed deletions.
async function discard(
  storage: StorageService,
  keys: { object_key: string }[],
) {
  for (let i = 0; i < keys.length; i += 8)
    await Promise.allSettled(
      keys.slice(i, i + 8).map((k) => storage.remove(k.object_key)),
    );
}
export async function deleteSite(
  db: Database,
  storage: StorageService,
  u: Actor,
  key: string,
) {
  const keys = await db.transaction().execute(async (tx) => {
    const s = await site(tx, u, key, "owner", true);
    const files = await sql<{
      object_key: string;
    }>`SELECT object_key FROM web_artifact_files WHERE artifact_id=${s.id}`.execute(
      tx,
    );
    await sql`DELETE FROM web_artifacts WHERE id=${s.id}`.execute(tx);
    return files.rows;
  });
  await discard(storage, keys);
}
async function commitFiles(
  db: Database,
  storage: StorageService,
  u: Actor,
  origin: string,
  key: string,
  revision: number,
  mutate: (tx: Database, s: Site) => Promise<void>,
) {
  const result = await db.transaction().execute(async (tx) => {
    const s = await site(tx, u, key, "editor", true);
    if (revision !== s.revision) fail(409, "ARTIFACT_CHANGED");
    await mutate(tx, s);
    const unused = await sql<{
      object_key: string;
    }>`DELETE FROM web_artifact_files WHERE artifact_id=${s.id} AND NOT draft AND NOT live RETURNING object_key`.execute(
      tx,
    );
    await sql`UPDATE web_artifacts SET revision=revision+1,updated_at=now() WHERE id=${s.id}`.execute(
      tx,
    );
    return {
      info: describe(await site(tx, u, s.id, "editor"), origin),
      unused: unused.rows,
    };
  });
  await discard(storage, result.unused);
  return result.info;
}
export async function uploadSite(
  db: Database,
  storage: StorageService,
  u: Actor,
  origin: string,
  key: string,
  revision: number,
  files: { source: string; path: string }[],
  remove: string[],
  read: (source: string) => Promise<Buffer>,
  check: () => Promise<void>,
  signal: AbortSignal,
) {
  const s = await site(db, u, key, "editor");
  if (s.revision !== revision) fail(409, "ARTIFACT_CHANGED");
  if (
    !Array.isArray(files) ||
    !Array.isArray(remove) ||
    files.length + remove.length > 64 ||
    !(files.length + remove.length)
  )
    fail(400, "ARTIFACT_BATCH");
  const paths = [
    ...files.map((f) => field(f?.path, 300)),
    ...remove.map((p) => field(p, 300)),
  ];
  paths.forEach(webFileType);
  if (new Set(paths).size !== paths.length) fail(400, "ARTIFACT_DUPLICATE");
  const staged: { path: string; size: number; object_key: string }[] = [];
  let total = 0;
  try {
    for (const [i, f] of files.entries()) {
      await check();
      const bytes = await read(field(f.source, 1024));
      total += bytes.length;
      if (total > 64 * 1024 * 1024) fail(413, "ARTIFACT_LIMIT");
      const object_key = "files/artifacts/" + randomUUID();
      staged.push({ path: paths[i]!, size: bytes.length, object_key });
      await storage.put(
        object_key,
        Readable.from([bytes]),
        bytes.length,
        async () => {},
        check,
        signal,
      );
    }
    await check();
    signal.throwIfAborted();
    return await commitFiles(
      db,
      storage,
      u,
      origin,
      key,
      revision,
      async (tx, current) => {
        await sql`SELECT id FROM organizations WHERE id=${u.organization_id} FOR UPDATE`.execute(
          tx,
        );
        await sql`UPDATE web_artifact_files SET draft=false WHERE artifact_id=${current.id} AND draft AND path IN (${sql.join(paths)})`.execute(
          tx,
        );
        if (staged.length)
          await sql`INSERT INTO web_artifact_files(artifact_id,path,size,object_key) VALUES ${sql.join(staged.map((f) => sql`(${current.id},${f.path},${f.size},${f.object_key})`))}`.execute(
            tx,
          );
        const excess =
          await sql`SELECT 1 FROM web_artifact_files WHERE artifact_id=${current.id} AND draft HAVING count(*)>256 OR sum(size)>67108864`.execute(
            tx,
          );
        if (excess.rows.length) fail(413, "ARTIFACT_LIMIT");
        const full =
          await sql`SELECT 1 FROM web_artifact_files f JOIN web_artifacts a ON a.id=f.artifact_id WHERE a.organization_id=${u.organization_id} AND (draft OR live) HAVING sum(size)>1073741824`.execute(
            tx,
          );
        if (full.rows.length) fail(413, "ARTIFACT_LIMIT");
      },
    );
  } catch (error) {
    // Leave cleanup to the sweep if the transaction outcome is uncertain.
    if (staged.length) {
      const unused = await sql<{
        object_key: string;
      }>`SELECT k AS object_key FROM unnest(${staged.map((f) => f.object_key)}::text[]) k WHERE NOT EXISTS(SELECT 1 FROM web_artifact_files WHERE object_key=k)`
        .execute(db)
        .catch(() => null);
      if (unused) await discard(storage, unused.rows);
    }
    throw error;
  }
}
export async function publishSite(
  db: Database,
  storage: StorageService,
  u: Actor,
  origin: string,
  key: string,
  revision: number,
  name?: unknown,
  description?: unknown,
) {
  return commitFiles(db, storage, u, origin, key, revision, async (tx, s) => {
    const title = field(name ?? s.name, 100);
    const slug = s.slug ?? webSlug(title);
    const index =
      await sql`SELECT 1 FROM web_artifact_files WHERE artifact_id=${s.id} AND path='index.html' AND draft AND size>0`.execute(
        tx,
      );
    if (!index.rows.length) fail(400, "ARTIFACT_INDEX_REQUIRED");
    await sql`UPDATE web_artifact_files SET live=false WHERE artifact_id=${s.id} AND live`.execute(
      tx,
    );
    await sql`UPDATE web_artifact_files SET live=true WHERE artifact_id=${s.id} AND draft`.execute(
      tx,
    );
    await sql`UPDATE web_artifacts SET slug=${slug},name=${title},description=${field(description ?? s.description, 2000, true)},published_revision=revision+1,published_at=now() WHERE id=${s.id}`.execute(
      tx,
    );
  });
}
export async function readSite(
  db: Database,
  storage: StorageService,
  u: Actor,
  origin: string,
  key: string,
  path?: string,
) {
  const { s, files } = await db.transaction().execute(async (tx) => {
    const s = await site(tx, u, key, "viewer", true);
    const files = await sql<{
      path: string;
      size: number;
      object_key: string;
    }>`SELECT path,size,object_key FROM web_artifact_files WHERE artifact_id=${s.id} AND ${s.role === "viewer" ? sql`live` : sql`draft`} ORDER BY path`.execute(
      tx,
    );
    return { s, files: files.rows };
  });
  const info = describe(s, origin);
  if (!path)
    return { ...info, files: files.map(({ path, size }) => ({ path, size })) };
  const type = webFileType(path);
  const file = files.find((f) => f.path === path) ?? fail(404, "ARTIFACT_FILE");
  if (file.size > 65536 || !/^(text\/|application\/json|image\/svg)/.test(type))
    fail(400, "ARTIFACT_TEXT_ONLY");
  const { body } = await storage.get(file.object_key);
  return {
    ...info,
    path,
    text: await body
      .toArray()
      .then((parts) => Buffer.concat(parts).toString("utf8")),
  };
}
