import { createHash } from "node:crypto";
import { packageLimits, skillPath, skillCategory } from "@runoza/contracts";
import { constants } from "node:fs";
import { open, readdir, realpath } from "node:fs/promises";
import { delimiter, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sql, type Database } from "@runoza/db";
import { digest } from "@runoza/auth";
import { parseSkillDocument } from "./skill-packages.ts";

type Document = ReturnType<typeof parseSkillDocument>;
type Entry = {
  key: string;
  name: string;
  description: string;
  category: string;
  author: string;
  doc?: Document;
  assets?: { path: string; file: string; sha256: string }[];
  members?: string[];
};
const builtin = fileURLToPath(new URL("./skills", import.meta.url));
export function skillDirectories() {
  return [
    ...new Set(
      (process.env.RUNOZA_SKILL_DIRECTORIES ?? "")
        .split(delimiter)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
}

function setDescription(value: unknown) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 4000 ||
    value.includes("\0")
  )
    throw Error("Invalid set description");
  return value.trim();
}
function label(value: unknown, limit: number) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > limit ||
    /[\0-\x1f]/.test(value)
  )
    throw Error("Invalid label");
  return value.trim();
}

async function readBytes(path: string, limit: number) {
  const file = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > limit || stat.nlink !== 1)
      throw Error("Invalid document");
    const buffer = Buffer.alloc(stat.size + 1);
    const { bytesRead } = await file.read(buffer);
    if (bytesRead !== stat.size) throw Error("File changed during scan");
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

async function document(path: string) {
  return new TextDecoder("utf8", { fatal: true }).decode(
    await readBytes(path, 128000),
  );
}
const resourceDirs = new Set(["scripts", "references", "assets"]);
async function managedAssets(
  dir: string,
  entries: import("node:fs").Dirent[],
  manifestSize: number,
) {
  const result: NonNullable<Entry["assets"]> = [];
  const paths = new Set<string>();
  let remaining = packageLimits.totalBytes - manifestSize;
  async function visit(name: string, relative: string, depth: number) {
    if (depth > 16 || (await realpath(name)) !== name)
      throw Error("Invalid resource directory");
    for (const entry of await readdir(name, { withFileTypes: true })) {
      if (
        entry.name.startsWith(".") ||
        ["node_modules", "__pycache__"].includes(entry.name)
      )
        continue;
      const path = (relative + "/" + entry.name).normalize("NFC");
      const key = path.toLowerCase();
      if (!skillPath(path) || paths.has(key) || entry.name === "SKILL.md")
        throw Error("Invalid resource path");
      paths.add(key);
      const full = join(name, entry.name);
      if (entry.isDirectory()) await visit(full, path, depth + 1);
      else {
        if (!entry.isFile() || result.length >= packageLimits.files - 1)
          throw Error("Invalid resource");
        const bytes = await readBytes(
          full,
          Math.min(remaining, packageLimits.fileBytes),
        );
        remaining -= bytes.length;
        result.push({
          path,
          file: full,
          sha256: createHash("sha256").update(bytes).digest("hex"),
        });
      }
    }
  }
  for (const entry of entries)
    if (resourceDirs.has(entry.name)) {
      if (!entry.isDirectory()) throw Error("Invalid resource directory");
      await visit(join(dir, entry.name), entry.name, 1);
    }
  return result.sort((a, b) => (a.path < b.path ? -1 : 1));
}
export async function scanSkillDirectory(root: string, bundled = false) {
  if (!isAbsolute(root)) throw Error("An absolute directory is required");
  const base = await realpath(resolve(root));
  const prefix = bundled ? "builtin:" : "server:" + digest(base) + ":";
  const entries = new Map<string, Entry>();
  const author = bundled ? "Runóza" : "Server";
  function add(entry: Entry) {
    if (entries.size >= 5000 || entries.has(entry.key))
      throw Error("Catalog full or duplicate name");
    entries.set(entry.key, entry);
  }
  async function visit(dir: string, depth: number) {
    if (depth > 16 || (await realpath(dir)) !== dir)
      throw Error("Invalid catalog directory");
    const files = await readdir(dir, { withFileTypes: true });
    // Package assets may include examples of set manifests. They are data, not separate catalog entries.
    const packageRoot = files.some((f) => f.isFile() && f.name === "SKILL.md");
    for (const f of files) {
      if (packageRoot && resourceDirs.has(f.name)) continue;
      if (
        f.name.startsWith(".") ||
        f.name === "node_modules" ||
        (bundled && f.name === "captcha")
      )
        continue;
      const path = join(dir, f.name);
      if (f.isDirectory()) await visit(path, depth + 1);
      if (!f.isFile()) continue;
      if (f.name === "SKILL.md") {
        const text = await document(path);
        const doc = parseSkillDocument(text);
        const assets = await managedAssets(dir, files, Buffer.byteLength(text));
        if (
          !doc.content.trim() ||
          doc.content.includes("\0") ||
          Object.values(doc.manifest)
            .flat()
            .some((v) => typeof v === "string" && v.includes("\0"))
        )
          throw Error("Invalid skill");
        add({
          key: prefix + doc.name,
          doc,
          assets,
          name: doc.name,
          description: doc.description,
          category: skillCategory(doc.manifest.category),
          author: bundled ? author : doc.manifest.author || author,
        });
      }
      if (f.name === "SKILLSET.json") {
        const raw = JSON.parse(await document(path));
        const name = label(raw.name, 100);
        if (
          !Array.isArray(raw.skills) ||
          !raw.skills.length ||
          raw.skills.length > 256
        )
          throw Error("Missing skills");
        const members = raw.skills.map((s: unknown) => prefix + label(s, 64));
        if (new Set(members).size !== members.length)
          throw Error("Duplicate set member");
        add({
          key: prefix + "set:" + name,
          name,
          description: setDescription(raw.description),
          category: skillCategory(raw.category),
          author: bundled ? author : label(raw.author ?? author, 100),
          members,
        });
      }
    }
  }
  await visit(base, 0);
  for (const entry of entries.values())
    for (const key of entry.members ?? []) {
      const item = entries.get(key);
      if (!item?.doc) throw Error("Unknown set member");
      if (item.category === "General") item.category = entry.category;
    }
  return [...entries.values()];
}

export async function syncSkillLibrary(
  db: Database,
  org: string,
  roots = skillDirectories(),
) {
  const entries = await scanSkillDirectory(builtin, true);
  const server: Entry[] = [];
  const errors: string[] = [];
  const scanned = new Set<string>();
  for (const root of roots) {
    try {
      if (!isAbsolute(root)) throw Error("An absolute directory is required");
      const canonical = await realpath(root);
      if (scanned.has(canonical)) continue;
      scanned.add(canonical);
      server.push(...(await scanSkillDirectory(canonical)));
    } catch {
      errors.push(root);
    }
  }
  // Preserve the last successful server snapshot if any configured root fails.
  if (!errors.length) entries.push(...server);
  const apply = async (trx: Database) => {
    await sql`SELECT id FROM organizations WHERE id=${org}::uuid FOR UPDATE`.execute(
      trx,
    );
    const previous = (
      await sql<{
        id: string;
        managed_key: string;
        active: boolean;
      }>`SELECT id,managed_key,active FROM skills WHERE organization_id=${org}::uuid AND managed_key IS NOT NULL`.execute(
        trx,
      )
    ).rows;
    const ids = new Map<string, string>();
    for (const e of entries) {
      const bundled = e.key.startsWith("builtin:");
      const isSet = !!e.members;
      const defaultOn = bundled && isSet;
      const { id } = (
        await sql<{
          id: string;
        }>`INSERT INTO skills(organization_id,visibility,managed_key,is_set,name,description,category,author,default_enabled,default_pinned)
 VALUES(${org}::uuid,'organization',${e.key},${isSet},${e.name},${e.description},${e.category},${e.author},${defaultOn ? true : null},${defaultOn})
 ON CONFLICT(organization_id,managed_key) DO UPDATE SET active=true,name=excluded.name,description=excluded.description,author=excluded.author,category=excluded.category
 RETURNING id`.execute(trx)
      ).rows[0]!;
      ids.set(e.key, id);
      if (e.doc) {
        const { content } = e.doc;
        const assets = e.assets ?? [];
        const manifest = assets.length
          ? {
              ...e.doc.manifest,
              resourceDigest: digest(
                JSON.stringify(assets.map((f) => [f.path, f.sha256])),
              ),
            }
          : e.doc.manifest;
        const version = (
          await sql<{
            id: string;
          }>`INSERT INTO skill_versions(skill_id,version,content,manifest)
 SELECT ${id}::uuid,coalesce(v.version,0)+1,${content},${JSON.stringify(manifest)}::jsonb
 FROM (SELECT 1) seed LEFT JOIN LATERAL (SELECT version,content,manifest FROM skill_versions WHERE skill_id=${id}::uuid ORDER BY version DESC LIMIT 1) v ON true
 WHERE v.content IS DISTINCT FROM ${content} OR v.manifest IS DISTINCT FROM ${JSON.stringify(manifest)}::jsonb RETURNING id`.execute(
            trx,
          )
        ).rows[0];
        // Keep only hashes between scans. Read bytes for a changed version one file at a time.
        if (version)
          for (const asset of assets) {
            if ((await realpath(asset.file)) !== asset.file)
              throw Error("Resource path changed");
            const bytes = await readBytes(asset.file, packageLimits.fileBytes);
            if (
              createHash("sha256").update(bytes).digest("hex") !== asset.sha256
            )
              throw Error("Resource changed during scan");
            await sql`INSERT INTO skill_package_files(version_id,path,bundled) VALUES (${version.id}::uuid,${asset.path},${bytes}::bytea)`.execute(
              trx,
            );
          }
      }
    }
    for (const e of entries)
      if (e.members) {
        const id = ids.get(e.key)!;
        await sql`DELETE FROM skill_members WHERE set_id=${id}::uuid`.execute(
          trx,
        );
        await sql`INSERT INTO skill_members(set_id,skill_id) VALUES ${sql.join(e.members.map((k) => sql`(${id}::uuid,${ids.get(k)!}::uuid)`))}`.execute(
          trx,
        );
      }
    for (const old of previous)
      if (
        old.active &&
        !ids.has(old.managed_key) &&
        (!errors.length || old.managed_key.startsWith("builtin:"))
      )
        await sql`UPDATE skills SET active=false WHERE id=${old.id}::uuid`.execute(
          trx,
        );
  };
  if (db.isTransaction) await apply(db);
  else await db.transaction().execute(apply);
  return { errors, count: entries.length };
}
export async function syncOrganizations(db: Database) {
  for (const { id } of (
    await sql<{ id: string }>`SELECT id FROM organizations`.execute(db)
  ).rows) {
    const result = await syncSkillLibrary(db, id);
    if (result.errors.length)
      console.warn(
        "Runóza could not refresh one or more server skill directories.",
      );
  }
}
