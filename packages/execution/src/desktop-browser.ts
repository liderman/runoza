import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { sql, type Database } from "@runoza/db";
import { ExecutionError } from "./index.ts";

// Each dispatch rechecks the run, current worker lease, device and chat write access.
export async function desktopBrowserScope(db: Database, runId: string) {
  return (
    await sql<{
      conversation_id: string;
      browser_device_id: string;
      browser_grant_id: string;
      lease: string | null;
      autonomous: boolean;
    }>`SELECT r.conversation_id,r.browser_device_id,r.browser_grant_id,r.lease,r.approval_mode='full' AS autonomous
      FROM chat_runs r JOIN conversations c ON c.id=r.conversation_id
      JOIN desktop_devices d ON d.id=r.browser_device_id AND d.owner_id=r.owner_id
      JOIN users u ON u.id=r.owner_id
      JOIN memberships m ON m.user_id=u.id AND m.organization_id=c.organization_id
      JOIN feature_flags f ON f.organization_id=c.organization_id
      WHERE r.id=${runId}::uuid AND r.status='running' AND r.mode='code'
      AND r.intent='execute' AND NOT u.disabled AND d.revoked_at IS NULL
      AND d.last_seen>now()-interval '15 seconds'
      AND f.flags->>'code'='true' AND f.flags->>'chat'='true'
      AND ((c.project_id IS NULL AND c.owner_id=u.id) OR EXISTS(
        SELECT 1 FROM projects p LEFT JOIN project_members pm ON pm.project_id=p.id AND pm.user_id=u.id
        WHERE p.id=c.project_id AND (p.owner_id=u.id OR pm.role='editor')
      ))`.execute(db)
  ).rows[0];
}

export async function desktopBrowserAction(
  db: Database,
  runId: string,
  lease: string | null,
  tool: string,
  args: unknown,
  signal: AbortSignal,
  expectedOrigin?: string,
  computerGrant?: string,
  expectedTabUrl?: string,
) {
  const check = async () => {
    signal.throwIfAborted();
    const scope = await desktopBrowserScope(db, runId);
    if (!scope || scope.lease !== lease)
      throw new ExecutionError("BROWSER_DEVICE_UNAVAILABLE");
    return scope;
  };
  const scope = await check();
  const id = randomUUID();
  const payload = JSON.stringify({
    ...(expectedTabUrl
      ? { tool: "browser_scoped", operation: tool, expectedTabUrl }
      : expectedOrigin
        ? { tool: "browser_scoped", operation: tool, expectedOrigin }
        : { tool }),
    args,
    grantId: scope.browser_grant_id,
    ...(computerGrant ? { computerGrant } : {}),
    ...(scope.autonomous ? { nonInteractive: true } : {}),
    lease,
  });
  const accessRequest = [
    "computer_request_access",
    "computer_view",
    "computer_screenshot",
  ].includes(tool);
  await sql`INSERT INTO desktop_jobs(id,device_id,browser_run_id,conversation_id,operation,payload,expires_at)
    VALUES (${id}::uuid,${scope.browser_device_id}::uuid,${runId}::uuid,${scope.conversation_id}::uuid,'browser.action',${payload}::jsonb, now()+make_interval(secs => ${accessRequest ? 190 : 70}))`.execute(
    db,
  );
  const deadline = Date.now() + (accessRequest ? 180_000 : 30_000);
  try {
    while (Date.now() < deadline) {
      await check();
      const job = (
        await sql<{
          status: string;
          result: unknown;
          error_code: string | null;
        }>`
          SELECT status,result,error_code FROM desktop_jobs WHERE id=${id}::uuid`.execute(
          db,
        )
      ).rows[0];
      if (job?.status === "completed") return job.result;
      if (!job || !["queued", "dispatched"].includes(job.status))
        throw new ExecutionError(job?.error_code ?? "EXECUTION_UNKNOWN");
      await delay(250, undefined, { signal });
    }
    throw new ExecutionError("EXECUTION_TIMEOUT");
  } finally {
    await sql`UPDATE desktop_jobs SET result=NULL,payload='{}',
      status=CASE WHEN status IN ('queued','dispatched') THEN 'cancelled' ELSE status END
      WHERE id=${id}::uuid`.execute(db);
  }
}
