import { sql, type Database } from "@runoza/db";
import type { StorageService } from "@runoza/storage";
import { Readable } from "node:stream";
import { fail } from "@runoza/auth";

// Callers first authorize the exact version, including project visibility.
export async function skillFiles(db: Database, versionId: string) {
  return (
    await sql<{
      path: string;
      size: number;
      sha256: string;
    }>`SELECT p.path, coalesce(f.size,octet_length(p.bundled))::int AS size,coalesce(f.sha256,p.bundled_hash) AS sha256
 FROM skill_package_files p LEFT JOIN files f ON f.id=p.file_id WHERE p.version_id=${versionId}::uuid AND (f.status='ready' OR p.file_id IS NULL) ORDER BY p.path`.execute(
      db,
    )
  ).rows;
}
export async function openSkillFile(
  db: Database,
  storage: StorageService | undefined,
  versionId: string,
  path: string,
  signal?: AbortSignal,
) {
  const file = (
    await sql<{
      object_key: string | null;
      bundled: Buffer | null;
    }>`SELECT f.object_key,p.bundled
 FROM skill_package_files p LEFT JOIN files f ON f.id=p.file_id WHERE p.version_id=${versionId}::uuid AND p.path=${path} AND (f.status='ready' OR p.file_id IS NULL)`.execute(
      db,
    )
  ).rows[0];
  if (!file) fail(404, "NOT_FOUND");
  if (file.bundled !== null) return Readable.from([file.bundled]);
  if (!storage || !file.object_key) fail(503, "STORAGE_UNAVAILABLE");
  return (await storage.get(file.object_key, undefined, signal)).body;
}
