import { sql, type Database } from "@runoza/db";
import { permissionPattern } from "@runoza/contracts";
import { ExecutionError, type Executor } from "@runoza/execution";

/** Keep a compact hash receipt for conflict diagnostics and publication
 * provenance. No file snapshots or user content are persisted here. */
export function changeJournal(db: Database, runId: string) {
  return {
    async record(
      actionId: string,
      path: string,
      before: string | null,
      after: string,
    ) {
      await sql`INSERT INTO workspace_changes(action_id,run_id,path,before_hash,after_hash,coverage,status,workspace)
 SELECT ${actionId}::uuid,r.id,${path},${before},${after},'managed_write','completed',jsonb_build_object('conversationId',c.id,'kind',CASE WHEN c.desktop_workspace_id IS NULL THEN 'server' ELSE 'desktop' END,'desktopWorkspaceId',c.desktop_workspace_id)
 FROM chat_runs r JOIN conversations c ON c.id=r.conversation_id WHERE r.id=${runId}::uuid`.execute(
        db,
      );
    },
  };
}

/** At most 20 files / 256 KiB / 10 directories; no secret or internal paths. */
export async function observeWorkspace(
  executor: Executor,
  signal: AbortSignal,
) {
  if (executor.observeWorkspace) {
    try {
      const observed = await executor.observeWorkspace(signal);
      if (
        observed &&
        [...observed.keys()].every((path) =>
          permissionPattern("read_file", path),
        )
      )
        return observed;
    } catch (error) {
      signal.throwIfAborted();
      if (!(error instanceof ExecutionError)) throw error;
    }
  }
  const hashes = new Map<string, string>();
  const paths: string[] = [];
  const dirs = [""];
  let bytes = 0,
    reads = 0,
    visited = 0;
  while (dirs.length && visited++ < 10 && reads < 20) {
    const dir = dirs.shift()!;
    try {
      const entries = await executor.listFiles(dir, signal);
      for (const entry of entries.sort((a, b) =>
        a.name.localeCompare(b.name),
      )) {
        const path = dir ? `${dir}/${entry.name}` : entry.name;
        if (
          !permissionPattern("read_file", path) ||
          ["node_modules", "dist", "build"].includes(entry.name) ||
          entry.name.startsWith(".runoza-")
        )
          continue;
        if (
          entry.kind === "directory" &&
          path.split("/").length < 3 &&
          dirs.length < 10
        )
          dirs.push(path);
        if (entry.kind !== "file" || entry.size > 262144 - bytes || reads >= 20)
          continue;
        reads++;
        if (executor.observeHashes) {
          paths.push(path);
          bytes += entry.size;
          continue;
        }
        try {
          const f = await executor.readFile(path, signal);
          bytes += Buffer.from(f.base64, "base64").length;
          if (bytes > 262144) break;
          hashes.set(path, f.sha256);
        } catch (error) {
          signal.throwIfAborted();
          if (!(error instanceof ExecutionError)) throw error;
        }
      }
    } catch (error) {
      signal.throwIfAborted();
      if (!(error instanceof ExecutionError)) throw error;
    }
  }
  if (executor.observeHashes && paths.length) {
    try {
      const batch = await executor.observeHashes(paths, signal);
      if (batch) return batch;
      for (const path of paths) {
        signal.throwIfAborted();
        const file = await executor.readFile(path, signal);
        hashes.set(path, file.sha256);
      }
    } catch (error) {
      signal.throwIfAborted();
      if (!(error instanceof ExecutionError)) throw error;
    }
  }
  return hashes;
}
