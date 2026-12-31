import { languagePatterns } from "./locales/patterns.ts";
import { evaluateOperation, type ShellScope } from "./operation.ts";
import { analyzeShell } from "./command-effects.ts";
export { analyzeShell };
export { inspectReviewer } from "./diagnostics.ts";
export {
  searchQueryAllowed,
  excludesShell,
  unscopedShellPath,
} from "./risk.ts";
export { simpleInspection, concurrentInspection } from "./shell.ts";
import {
  hardBoundary,
  copiesPrivateValue,
  isPrivateObservation,
  injectionSignal,
  trustedOperations,
  observationOrigin,
} from "./risk.ts";
import {
  toolAllowedInIntent,
  defaultProjectTrust,
  type TrustCapability,
  type ReviewSummary,
} from "@runoza/contracts";
import { assessComputer, type ComputerStep } from "./computer.ts";
import { reviewParameters, reviewPrompt } from "./output.ts";
import {
  permissionPattern,
  groupPermission,
  type PermissionPattern,
  defaultReviewTokens,
  type ReasoningProfile,
} from "@runoza/contracts";
import { sql, type Database } from "@runoza/db";
import { digest, secretBox, fail, type Identity } from "@runoza/auth";
import { generate, singleGeneration } from "@runoza/providers";
import { inSpan } from "@runoza/telemetry";
import {
  eligibleForArbiter,
  eligibleForFullAccess,
  parseReview,
  arbiterPrompt,
  inspectionScopePrompt,
  computerReviewPrompt,
  reviewBrowserTarget,
  reviewTab,
  requestedArtifact,
} from "./policy.ts";
export {
  eligibleForArbiter,
  parseArbiterDecision,
  safeRelativePath,
  unrequestedAttachment,
} from "./policy.ts";
export type GrantScope = "once" | "conversation" | "workspace";
export async function permissionSettings(db: Database, org: string) {
  return (
    (
      await sql<{
        enabled: boolean;
        provider_id: string | null;
        model: string | null;
        reasoning: string | null;
        secondary_reasoning: string | null;
        secondary_provider_id: string | null;
        secondary_model: string | null;
        max_calls: number;
        timeout_seconds: number;
        output_tokens: number;
        version: string;
      }>`SELECT enabled,provider_id,model,secondary_provider_id,secondary_model,reasoning,secondary_reasoning,max_calls::double precision AS max_calls,timeout_seconds,output_tokens,version FROM permission_settings WHERE organization_id=${org}::uuid`.execute(
        db,
      )
    ).rows[0] ?? {
      enabled: false,
      provider_id: null,
      model: null,
      reasoning: null,
      secondary_reasoning: null,
      secondary_provider_id: null,
      secondary_model: null,
      max_calls: 0,
      timeout_seconds: 30,
      output_tokens: defaultReviewTokens,
      version: "",
    }
  );
}
type Action = {
  id: string;
  run_id: string;
  tool: string;
  input: string;
  owner_id: string;
  conversation_id: string;
  organization_id: string;
  desktop_workspace_id: string | null;
  project_id: string | null;
  browser_scope: boolean;
  client_id: string | null;
  approval_mode: string;
  intent: string;
  user_message_id: string;
};
const scopeKey = (a: Action) =>
  a.desktop_workspace_id
    ? "desktop:" + a.desktop_workspace_id
    : "server:" + a.conversation_id;
const hash = (a: Action) => digest(JSON.stringify([a.tool, a.input]));
async function actionFor(db: Database, id: string) {
  const action = (
    await sql<Action>`SELECT a.id,a.run_id,a.tool,a.input,r.owner_id,r.conversation_id,r.approval_mode,r.intent,COALESCE((SELECT parent_id FROM messages WHERE id=r.assistant_message_id),r.user_message_id) AS user_message_id,c.project_id,r.coding_config->>'browserScope'='true' AS browser_scope,r.coding_config->>'approvalClient' AS client_id,c.organization_id,c.desktop_workspace_id FROM code_actions a JOIN chat_runs r ON r.id=a.run_id JOIN conversations c ON c.id=r.conversation_id JOIN users u ON u.id=r.owner_id JOIN memberships m ON m.user_id=u.id AND m.organization_id=c.organization_id JOIN feature_flags f ON f.organization_id=c.organization_id WHERE a.id=${id}::uuid AND a.status='pending' AND r.status='running' AND NOT u.disabled
      AND (left(a.tool,9)<>'computer_' OR (
        r.browser_device_id IS NOT NULL AND r.coding_config->'computer'->>'grant' IS NOT NULL
        AND (CASE WHEN a.tool='computer_request_access' THEN r.coding_config->'computer'->>'canRequest'='true'
          WHEN r.coding_config->'computer'->>'canRequest'='true' AND r.coding_config->'computer'->>'control' IS DISTINCT FROM 'true' THEN false
          ELSE (a.tool IN ('computer_snapshot','computer_read','computer_screenshot','computer_windows','computer_select','computer_find','computer_wait') OR
             CASE WHEN a.tool='computer_view' THEN (r.coding_config->'computer'->>'visual'='true' OR (
               r.approval_mode<>'full' AND r.coding_config->'computer'->>'canRequestVisual'='true' AND r.coding_config->'computer'->>'control'='true')) ELSE r.coding_config->'computer'->>'control'='true' END) END)
        AND EXISTS(SELECT 1 FROM desktop_devices d WHERE d.id=r.browser_device_id AND d.owner_id=r.owner_id AND d.revoked_at IS NULL)
      )) AND (c.desktop_workspace_id IS NULL OR EXISTS(SELECT 1 FROM desktop_workspaces w JOIN desktop_devices d ON d.id=w.device_id WHERE w.id=c.desktop_workspace_id AND d.owner_id=u.id AND d.revoked_at IS NULL)) AND f.flags->>'chat'='true' AND (CASE WHEN a.tool IN ('mcp_list','mcp_call') THEN f.flags->>'mcp'='true' WHEN a.tool='skills_publish' THEN f.flags->>'skills'='true' ELSE f.flags->>'code'='true' AND r.mode='code' END) AND ((c.project_id IS NULL AND c.owner_id=u.id) OR EXISTS(SELECT 1 FROM projects p LEFT JOIN project_members pm ON pm.project_id=p.id AND pm.user_id=u.id WHERE p.id=c.project_id AND (p.owner_id=u.id OR pm.role='editor')))`.execute(
      db,
    )
  ).rows[0];
  return action && toolAllowedInIntent(action.intent, action.tool)
    ? action
    : undefined;
}
function suggestionKey(a: Action) {
  const group = groupPermission(a.tool, a.input);
  const pattern = permissionPattern(a.tool, a.input);
  const key =
    group?.kind === "site" || group?.kind === "mcp" || group?.kind === "folder"
      ? group
      : pattern?.kind === "command"
        ? pattern
        : hash(a);
  return digest(
    JSON.stringify([
      a.organization_id,
      a.owner_id,
      a.conversation_id,
      scopeKey(a),
      a.tool,
      key,
    ]),
  );
}
export async function suggestionFor(db: Database, id: string) {
  const a = await actionFor(db, id);
  if (
    !a ||
    a.tool.startsWith("computer_") ||
    hardBoundary(
      a.tool,
      a.input,
      a.tool === "execute" ? await analyzeShell(a.input) : undefined,
    ) ||
    (a.tool.startsWith("browser_") && !groupPermission(a.tool, a.input))
  )
    return;
  const key = suggestionKey(a);
  return (
    await sql<{
      count: number;
      muted: boolean;
    }>`SELECT count(*)::int AS count,EXISTS(SELECT 1 FROM permission_muted WHERE owner_id=${a.owner_id} AND scope_key=${key}) AS muted FROM permission_decisions WHERE suggestion_key=${key} AND created_at>now()-interval '30 days' AND source='human' AND decision='allow'`.execute(
      db,
    )
  ).rows[0];
}
export async function rememberDecision(
  db: Database,
  user: Identity,
  actionId: string,
  scope: GrantScope,
  allow = true,
  match: "exact" | "related" | "group" | "browse" | "controls" = "exact",
  options: {
    duration?: "run" | "session" | "month" | "always";
    clientId?: string;
    block?: boolean;
    mute?: boolean;
    navigation?: boolean;
  } = {},
) {
  const a = await actionFor(db, actionId);
  if (!a || a.owner_id !== user.id) fail(409, "ACTION_CONFLICT");
  if (
    allow &&
    (
      await sql`SELECT id FROM permission_grants WHERE blocked AND owner_id=${a.owner_id} AND organization_id=${a.organization_id} AND workspace_key=${scopeKey(a)} AND (scope='workspace' OR conversation_id=${a.conversation_id}) AND action_hash=${hash(a)} AND revoked_at IS NULL AND expires_at>now() LIMIT 1`.execute(
        db,
      )
    ).rows.length
  )
    fail(409, "ACTION_CONFLICT");
  if (options.navigation) {
    if (
      !allow ||
      scope !== "once" ||
      match !== "exact" ||
      options.block ||
      options.duration ||
      options.mute ||
      a.approval_mode !== "ask"
    )
      fail(400, "PERMISSION_SCOPE_INVALID");
    const assessment = await computerEvidence(db, a);
    if (!assessment?.routine || !assessment.navigation)
      fail(400, "PERMISSION_SCOPE_INVALID");
    const bound = await navigationKey(db, a, assessment.navigation);
    if (!bound) fail(409, "ACTION_CONFLICT");
    await sql`INSERT INTO permission_decisions(action_id,action_hash,source,decision,reason_code,trust_key)
    VALUES (${a.id},${hash(a)},'human','allow','WINDOW_NAVIGATION',${bound}) ON CONFLICT(action_id) DO UPDATE SET source='human',decision='allow',reason_code='WINDOW_NAVIGATION',trust_key=excluded.trust_key`.execute(
      db,
    );
    return;
  }
  const blocked = !!options.block;
  const duration = blocked ? "always" : (options.duration ?? "month");
  if (
    (scope !== "once" && a.tool.startsWith("computer_")) ||
    (allow &&
      scope !== "once" &&
      !!hardBoundary(
        a.tool,
        a.input,
        a.tool === "execute" ? await analyzeShell(a.input) : undefined,
      )) ||
    (blocked && (allow || scope === "once" || match !== "exact")) ||
    (!allow && !blocked && scope !== "once") ||
    (scope !== "once" && duration === "session" && !options.clientId) ||
    (scope !== "once" &&
      a.tool.startsWith("browser_") &&
      (scope !== "conversation" ||
        (!blocked && match === "exact") ||
        groupPermission(a.tool, a.input)?.kind !== "site"))
  )
    fail(400, "PERMISSION_SCOPE_INVALID");
  if (scope === "workspace" && !a.desktop_workspace_id)
    fail(400, "PERMISSION_SCOPE_INVALID");
  let matcher: PermissionPattern | null =
    match === "group" || match === "browse" || match === "controls"
      ? groupPermission(a.tool, a.input)
      : match === "related"
        ? permissionPattern(a.tool, a.input)
        : null;
  if (match === "browse" || match === "controls") {
    if (
      !a.browser_scope ||
      scope !== "conversation" ||
      matcher?.kind !== "site"
    )
      fail(400, "PERMISSION_SCOPE_INVALID");
    matcher = {
      kind: "browse",
      origin: matcher.origin,
      controls: match === "controls",
    };
  }
  if (
    match !== "exact" &&
    (!matcher ||
      scope === "once" ||
      !allow ||
      (matcher.kind === "site" && scope !== "conversation"))
  )
    fail(400, "PERMISSION_SCOPE_INVALID");
  const suggestion = suggestionKey(a);
  if (options.mute)
    await sql`INSERT INTO permission_muted(owner_id,scope_key) VALUES(${a.owner_id},${suggestion}) ON CONFLICT DO NOTHING`.execute(
      db,
    );
  if (scope !== "once") {
    if (duration === "session")
      await sql`UPDATE chat_runs SET coding_config=coalesce(coding_config,'{}')||jsonb_build_object('approvalClient',${options.clientId}::text) WHERE id=${a.run_id}`.execute(
        db,
      );
    await sql`INSERT INTO permission_grants(organization_id,owner_id,conversation_id,workspace_key,action_hash,tool,action_id,scope,matcher,blocked,lifetime,run_limit,client_id,expires_at) VALUES (${a.organization_id}::uuid,${user.id}::uuid,${scope === "conversation" ? a.conversation_id : null}::uuid,${scopeKey(a)},${hash(a)},${a.tool},${a.id}::uuid,${scope},${matcher ? JSON.stringify(matcher) : null}::jsonb,${blocked},${duration},${duration === "run" ? a.run_id : null}::uuid,${duration === "session" ? options.clientId : null}::uuid,CASE ${duration}::text WHEN 'session' THEN now()+interval '60 seconds' WHEN 'month' THEN now()+interval '30 days' ELSE 'infinity'::timestamptz END)`.execute(
      db,
    );
  }
  // Keep the original escalation reason when the final decision is manual.
  await sql`INSERT INTO audit_events(organization_id,actor_id,event,target_id) SELECT ${a.organization_id}::uuid,${user.id}::uuid,'permission.review.'||reason_code,${a.id} FROM permission_decisions WHERE action_id=${a.id}::uuid AND source='arbiter'`.execute(
    db,
  );
  await sql`INSERT INTO permission_decisions(action_id,action_hash,source,decision,reason_code,suggestion_key) VALUES (${a.id}::uuid,${hash(a)},'human',${allow ? "allow" : "deny"},${allow ? "USER_APPROVED" : "USER_DENIED"},${suggestion}) ON CONFLICT(action_id) DO UPDATE SET suggestion_key=excluded.suggestion_key,initial_reason=permission_decisions.reason_code, source='human',decision=EXCLUDED.decision,reason_code=EXCLUDED.reason_code,grant_id=NULL,trust_key=NULL,bound_origin=NULL`.execute(
    db,
  );
}
async function computerEvidence(db: Database, a: Action) {
  if (!a.tool.startsWith("computer_")) return;
  const chat =
    a.approval_mode === "arbiter" &&
    [
      "computer_key",
      "computer_press",
      "computer_click",
      "computer_fill",
      "computer_type",
    ].includes(a.tool);
  const steps = (
    await sql<ComputerStep>`SELECT tool,input,CASE WHEN status='completed'
    AND created_at>now()-interval '120 seconds' THEN output END AS output
    FROM code_actions WHERE run_id=${a.run_id}::uuid AND id<>${a.id}::uuid
    AND left(tool,9)='computer_' ORDER BY created_at DESC,id DESC LIMIT ${chat ? 10 : 1}`.execute(
      db,
    )
  ).rows;
  const output = steps[0]?.output;
  const base = assessComputer(a.tool, a.input, output);
  if (!chat || base?.routine || !output) return base;
  const turns = (
    await sql<{ content: string }>`WITH RECURSIVE thread AS (
    SELECT parent_id,role,content,0 depth FROM messages WHERE id=${a.user_message_id}::uuid AND conversation_id=${a.conversation_id}::uuid
    UNION ALL SELECT m.parent_id,m.role,m.content,t.depth+1 FROM messages m JOIN thread t ON m.id=t.parent_id
    WHERE m.conversation_id=${a.conversation_id}::uuid AND t.depth<4)
    SELECT left(content,8000) AS content FROM thread WHERE role='user' ORDER BY depth LIMIT 2`.execute(
      db,
    )
  ).rows;
  let request = turns[0]?.content ?? "";
  if (languagePatterns.resume.test(request.trimStart()) && turns[1])
    request += "\n" + turns[1].content;
  return assessComputer(a.tool, a.input, output, { steps, request });
}
// A window choice UUID lives only in the native helper. Bind it to the
// existing grant as well, so switching clients, chats or sessions invalidates consent.
async function navigationKey(db: Database, a: Action, window: string) {
  const run = (
    await sql<{
      grant: string;
      device: string;
    }>`SELECT coding_config->'computer'->>'grant' AS grant,browser_device_id AS device FROM chat_runs WHERE id=${a.run_id}::uuid AND status='running'`.execute(
      db,
    )
  ).rows[0];
  return run?.grant && run.device
    ? digest(
        JSON.stringify([
          "window",
          run.device,
          run.grant,
          a.owner_id,
          a.organization_id,
          a.conversation_id,
          window,
        ]),
      )
    : null;
}
export async function offersNavigation(db: Database, id: string) {
  const a = await actionFor(db, id);
  if (!a || a.approval_mode !== "ask") return false;
  const e = await computerEvidence(db, a);
  return !!(e?.routine && e.navigation);
}
async function routineAllowed(
  db: Database,
  a: Action,
  e: Awaited<ReturnType<typeof computerEvidence>>,
) {
  if (!e?.routine) return false;
  if (!e.navigation || a.approval_mode !== "ask") return true;
  const key = await navigationKey(db, a, e.navigation);
  return (
    !!key &&
    !!(
      await sql`SELECT 1 FROM permission_decisions d JOIN code_actions c ON d.action_id=c.id JOIN chat_runs r ON r.id=c.run_id WHERE d.source='human' AND d.decision='allow' AND d.reason_code='WINDOW_NAVIGATION' AND d.trust_key=${key} AND r.conversation_id=${a.conversation_id} AND r.owner_id=${a.owner_id} LIMIT 1`.execute(
        db,
      )
    ).rows.length
  );
}
// A page interaction consumes the snapshot. Only passive screenshots and tab
// inventories preserve it. Check the latest action before filtering by status.
export async function latestBrowserObservation(
  db: Database,
  runId: string,
  pendingId?: string,
) {
  const row = (
    await sql<{
      output: string | null;
    }>`SELECT CASE WHEN status='completed' AND tool IN ('browser_snapshot','browser_wait') THEN output END AS output
      FROM code_actions WHERE run_id=${runId}::uuid AND id IS DISTINCT FROM ${pendingId ?? null}::uuid
      AND left(tool,8)='browser_' AND tool NOT IN ('browser_screenshot','browser_tab_list')
      ORDER BY created_at DESC,id DESC LIMIT 1`.execute(db)
  ).rows[0];
  return row?.output ?? null;
}
async function reviewEvidence(db: Database, a: Action) {
  if (a.tool === "browser_tab_select") {
    const { rows } = await sql<{
      output: string | null;
    }>`SELECT CASE WHEN status='completed' THEN output END AS output
      FROM code_actions WHERE run_id=${a.run_id}::uuid AND id<>${a.id}::uuid
      AND tool IN ('browser_tab_list','browser_tab_open','browser_tab_select','browser_tab_close')
      ORDER BY created_at DESC,id DESC LIMIT 2`.execute(db);
    return {
      browserTab: reviewTab(a.input, rows[0]?.output ?? null, rows[1]?.output),
    };
  }
  if (["browser_click", "browser_fill", "browser_press"].includes(a.tool)) {
    return {
      browserTarget: reviewBrowserTarget(
        a.tool,
        a.input,
        await latestBrowserObservation(db, a.run_id, a.id),
      ),
    };
  }
  if (
    a.tool === "publish_file" &&
    !a.desktop_workspace_id &&
    eligibleForFullAccess(a.tool, a.input)
  ) {
    // Only newly created, journaled private-chat outputs can be attached.
    const artifact = (
      await sql<{
        after_hash: string;
      }>`SELECT w.after_hash FROM workspace_changes w JOIN code_actions x ON x.id=w.action_id JOIN conversations c ON c.id=${a.conversation_id}::uuid WHERE w.run_id=${a.run_id}::uuid AND w.path=${a.input} AND x.status='completed' AND x.tool IN ('write_file','edit_file') AND w.status='completed' AND c.project_id IS NULL AND EXISTS (SELECT 1 FROM workspace_changes first_write JOIN code_actions original ON first_write.action_id=original.id WHERE first_write.run_id=w.run_id AND first_write.path=w.path AND original.tool='write_file' AND original.status='completed' AND first_write.status='completed' AND first_write.before_hash IS NULL AND first_write.coverage='managed_write') ORDER BY w.created_at DESC LIMIT 1`.execute(
        db,
      )
    ).rows[0];
    if (!artifact) return {};
    const message = (
      await sql<{
        content: string;
      }>`SELECT content FROM messages WHERE id=${a.user_message_id}::uuid AND conversation_id=${a.conversation_id}::uuid AND role='user'`.execute(
        db,
      )
    ).rows[0];
    if (
      message &&
      requestedArtifact(message.content, a.input) &&
      /^[a-f0-9]{64}$/.test(artifact.after_hash)
    )
      return { artifactHash: artifact.after_hash };
  }
  return {};
}
// Full access may use existing permissions only. A missing grant or failed
// permission lookup must never become an interactive request.
export async function closeUnresolvedAction(db: Database, actionId: string) {
  await sql`UPDATE code_actions a SET status='denied',output='ACCESS_UNAVAILABLE. Cannot authorize this action with the current permissions.',decided_at=now()
    FROM chat_runs r WHERE a.id=${actionId}::uuid AND a.status='pending' AND a.run_id=r.id AND r.approval_mode='full' AND r.status='running'`.execute(
    db,
  );
}
// Called once, before the agent starts polling for a human decision.
export async function attemptAutomaticApproval(
  db: Database,
  actionId: string,
  key: string,
  signal: AbortSignal,
  scratch?: ShellScope,
  artifact?: { input: string; operation: string },
) {
  const a = await actionFor(db, actionId);
  if (!a) {
    await closeUnresolvedAction(db, actionId);
    return;
  }
  const denied =
    await sql`WITH deny AS (SELECT id FROM permission_grants WHERE blocked AND owner_id=${a.owner_id} AND organization_id=${a.organization_id} AND workspace_key=${scopeKey(a)} AND (scope='workspace' OR conversation_id=${a.conversation_id}) AND action_hash=${hash(a)} AND revoked_at IS NULL AND expires_at>now() LIMIT 1 FOR UPDATE), changed AS (UPDATE code_actions SET status='denied',decided_at=now() WHERE id=${a.id} AND status='pending' AND EXISTS(SELECT 1 FROM deny) RETURNING id)
 INSERT INTO permission_decisions(action_id,action_hash,source,decision,reason_code,grant_id) SELECT changed.id,${hash(a)},'rule','deny','EXPLICIT_BLOCK',deny.id FROM changed,deny RETURNING action_id`.execute(
      db,
    );
  if (denied.rows.length) return;
  const autonomous = a.approval_mode === "full";
  const localConsent = a.tool === "computer_request_access";
  const sharedRead = [
    "computer_snapshot",
    "computer_read",
    "computer_windows",
    "computer_select",
    "computer_find",
    "computer_wait",
    "computer_view",
  ].includes(a.tool);
  const computer =
    sharedRead || localConsent ? undefined : await computerEvidence(db, a);
  const sharedRule =
    sharedRead || localConsent || (await routineAllowed(db, a, computer));
  if (
    a.tool === "computer_screenshot" ||
    (autonomous && localConsent) ||
    (computer?.routine && !sharedRule) ||
    ((autonomous || sharedRule) &&
      (signal.aborted || !eligibleForFullAccess(a.tool, a.input)))
  ) {
    if (autonomous) await closeUnresolvedAction(db, actionId);
    return;
  }
  if (autonomous || sharedRule) {
    const resolved = await db.transaction().execute(async (trx) => {
      await sql`SELECT id FROM chat_runs WHERE id=${a.run_id}::uuid FOR UPDATE`.execute(
        trx,
      );
      const live = await actionFor(trx, actionId);
      if (
        signal.aborted ||
        !live ||
        (!sharedRule && live.approval_mode !== "full") ||
        (computer?.routine &&
          !(await routineAllowed(
            trx,
            live,
            await computerEvidence(trx, live),
          ))) ||
        live.input !== a.input ||
        live.tool !== a.tool ||
        scopeKey(live) !== scopeKey(a)
      )
        return;
      const changed = (
        await sql`UPDATE code_actions SET status='approved',decided_at=now() WHERE id=${a.id}::uuid AND status='pending' AND input=${a.input} AND tool=${a.tool} RETURNING id`.execute(
          trx,
        )
      ).rows.length;
      if (changed) {
        await sql`INSERT INTO permission_decisions(action_id,action_hash,source,decision,reason_code) VALUES (${a.id}::uuid,${hash(a)},${sharedRule ? "rule" : "full"},'allow',${localConsent ? "LOCAL_CONSENT_REQUEST" : sharedRule ? "SHARED_WINDOW" : "FULL_ACCESS_RUN"}) ON CONFLICT DO NOTHING`.execute(
          trx,
        );
        await sql`INSERT INTO audit_events(organization_id,actor_id,event,target_id) VALUES (${a.organization_id}::uuid,${a.owner_id}::uuid,${sharedRule ? "permission.rule.approved" : "permission.full.approved"},${a.id})`.execute(
          trx,
        );
      }
      return changed;
    });
    if (autonomous && !resolved) await closeUnresolvedAction(db, actionId);
    return;
  }
  // Keep the action pending, with an explicit human-review reason. Missing
  // or sensitive controls must never reach remembered grants or a model.
  const unresolvedControl = a.tool.startsWith("computer_") && !computer;
  const evidence = {
    ...(await reviewEvidence(db, a)),
    computerTarget: computer && !computer.routine ? computer.target : undefined,
  };
  const group = groupPermission(a.tool, a.input);
  const operations = trustedOperations(a.tool, a.input);
  const trustKey = a.desktop_workspace_id
    ? scopeKey(a)
    : a.project_id
      ? "project:" + a.project_id
      : null;
  const task =
    (
      await sql<{
        content: string;
      }>`SELECT content FROM messages WHERE id=${a.user_message_id}::uuid AND conversation_id=${a.conversation_id}::uuid AND role='user'`.execute(
        db,
      )
    ).rows[0]?.content ?? "";
  const privateArtifact =
    a.approval_mode === "arbiter" &&
    !a.project_id &&
    !a.desktop_workspace_id &&
    a.tool === "mcp_call" &&
    artifact?.input === a.input
      ? {
          operation: artifact.operation,
          audience: "owner only",
          storage: "Runóza internal",
          shared: false,
        }
      : undefined;
  const policy = await evaluateOperation({
    privateArtifact: privateArtifact?.operation,
    tool: a.tool,
    input: a.input,
    operations,
    task,
    scratch,
    unresolvedControl,
    control: evidence.computerTarget?.label,
  });
  let { boundary } = policy;
  const { projectInspection, requireReview } = policy;
  const recent = (
    await sql<{
      tool: string;
      output: string;
      page: string | null;
      mcp: { connectionId: string; configurationHash: string } | null;
    }>`SELECT tool,left(output,18000) AS output,
      CASE WHEN tool='mcp_call' AND input IS JSON OBJECT THEN json_build_object(
        'connectionId',input::json->>'connectionId','configurationHash',input::json->>'configurationHash'
      ) END AS mcp, CASE WHEN tool IN ('browser_snapshot','browser_wait','browser_navigate','browser_tab_open') AND output IS JSON OBJECT THEN json_build_object('url',output::json->>'url')::text END AS page FROM code_actions WHERE run_id=${a.run_id}::uuid AND id<>${a.id}::uuid AND status='completed' AND output IS NOT NULL ORDER BY created_at DESC LIMIT 12`.execute(
      db,
    )
  ).rows;
  const newSignals = recent
    .filter((row) => injectionSignal(row.output))
    .map((row) => row.tool);
  // Store source categories, never the contents of tool results.
  const external =
    [
      "browser_fill",
      "browser_select_option",
      "browser_hover",
      "browser_press",
      "browser_navigate",
      "browser_tab_open",
      "browser_click",
      "publish_file",
      "transcribe_audio",
      "mcp_call",
    ].includes(a.tool) ||
    (a.tool === "execute" &&
      /\b(?:curl|wget|scp|ssh|rsync|fetch|requests|http)\b/i.test(a.input));
  const sources = recent
    .filter(
      (row) =>
        isPrivateObservation(row.tool) ||
        row.tool === "browser_snapshot" ||
        row.tool === "browser_wait",
    )
    .map((row) => "source:" + row.tool);
  const signals =
    (
      await sql<{
        approval_signals: string[];
      }>`UPDATE chat_runs SET approval_signals=ARRAY(SELECT DISTINCT unnest(approval_signals||${[...newSignals, ...sources]}::text[])) WHERE id=${a.run_id} RETURNING approval_signals`.execute(
        db,
      )
    ).rows[0]?.approval_signals ?? [];
  const suspicious = signals.filter((x) => !x.startsWith("source:"));
  const provenance = signals.filter((x) => x.startsWith("source:"));
  const privateSource = provenance.some((source) =>
    isPrivateObservation(source.slice("source:".length)),
  );
  const transfer =
    external &&
    privateSource &&
    (a.tool === "browser_fill" ||
      a.tool === "mcp_call" ||
      a.tool === "execute" ||
      ((a.tool === "browser_navigate" || a.tool === "browser_tab_open") &&
        a.input.includes("?")));
  if (
    transfer &&
    /(?:-----BEGIN [A-Z ]*PRIVATE KEY|bearer\s+[a-z0-9._-]{8,}|(?:api[_-]?key|password|access_token)\s*[:=])/i.test(
      a.input,
    )
  )
    boundary = "PRIVATE_TRANSFER";
  if (transfer && !boundary && !privateArtifact) {
    const request =
      (
        await sql<{
          content: string;
        }>`SELECT content FROM messages WHERE id=${a.user_message_id} AND role='user' AND conversation_id=${a.conversation_id}`.execute(
          db,
        )
      ).rows[0]?.content ?? "";
    if (copiesPrivateValue(a.tool, a.input, request, recent))
      boundary = "PRIVATE_TRANSFER";
  }
  const passive = [
    "browser_snapshot",
    "browser_wait",
    "browser_scroll",
  ].includes(a.tool);
  const escalated =
    suspicious.length > 0 &&
    !passive &&
    !["read_file", "workspace_list", "workspace_search"].includes(a.tool);
  const patterns: PermissionPattern[] = [];
  const literal = permissionPattern(a.tool, a.input);
  if (literal) patterns.push(literal);
  if (group) patterns.push(group);
  if (group?.kind === "folder" && group.access === "read")
    patterns.push({ kind: "folder", access: "edit" });
  const boundOrigin = a.browser_scope
    ? observationOrigin(
        recent.find((row) =>
          [
            "browser_snapshot",
            "browser_wait",
            "browser_navigate",
            "browser_tab_open",
          ].includes(row.tool),
        )?.page ?? null,
      )
    : null;
  const target = evidence.browserTarget;
  const origin = group?.kind === "site" ? group.origin : boundOrigin;
  if (origin && a.browser_scope) {
    if (
      group?.kind === "site" ||
      (passive && eligibleForArbiter(a.tool, a.input))
    ) {
      patterns.push(
        { kind: "browse", origin, controls: false },
        { kind: "browse", origin, controls: true },
      );
    } else if (
      target &&
      new URL(target.url).origin === origin &&
      (target.operation === "navigate" || target.operation === "view")
    ) {
      patterns.push({ kind: "browse", origin, controls: true });
    }
  }
  // A pinned MCP method + parameter fingerprint already fixes the payload apart from bounded pagination.
  if (
    !requireReview &&
    !privateArtifact &&
    !escalated &&
    !boundary &&
    (!transfer || group?.kind === "mcp")
  ) {
    const matched = await db.transaction().execute(async (trx) => {
      await sql`SELECT id FROM chat_runs WHERE id=${a.run_id}::uuid FOR UPDATE`.execute(
        trx,
      );
      const live = await actionFor(trx, a.id);
      if (
        !live ||
        signal.aborted ||
        live.tool !== a.tool ||
        live.input !== a.input ||
        scopeKey(live) !== scopeKey(a) ||
        a.project_id !== live.project_id
      )
        return false;
      const trust =
        operations && trustKey
          ? (
              await sql<{
                capabilities: TrustCapability[];
              }>`SELECT capabilities FROM permission_trust WHERE organization_id=${a.organization_id}::uuid AND owner_id=${a.owner_id}::uuid AND target=${trustKey} FOR UPDATE`.execute(
                trx,
              )
            ).rows[0]
          : undefined;
      // An explicit choice (including an empty list) overrides project defaults.
      // Only managed file writes get implicit trust, never shell commands.
      const capabilities =
        trust?.capabilities ??
        (live.project_id &&
        (live.tool === "write_file" || live.tool === "edit_file")
          ? defaultProjectTrust
          : []);
      const trusted = operations?.every((op) => capabilities.includes(op));
      const grant = trusted
        ? undefined
        : (
            await sql<{ id: string; matcher: PermissionPattern | null }>`
        SELECT id,matcher FROM permission_grants WHERE organization_id=${a.organization_id}::uuid AND owner_id=${a.owner_id}::uuid AND workspace_key=${scopeKey(a)}
        AND NOT blocked AND (run_limit IS NULL OR run_limit=${a.run_id}::uuid) AND (client_id IS NULL OR client_id=${a.client_id}::uuid)
 AND ((matcher IS NULL AND left(tool,8)<>'browser_' AND action_hash=${hash(a)}) OR matcher IN (SELECT value FROM jsonb_array_elements(${JSON.stringify(patterns)}::jsonb)))
        AND (scope='workspace' OR conversation_id=${a.conversation_id}::uuid) AND revoked_at IS NULL AND expires_at>now() ORDER BY created_at DESC LIMIT 1 FOR UPDATE`.execute(
              trx,
            )
          ).rows[0];
      // Reuse a positive workspace inspection decision only within this run
      // and the same user input. Each action still has its own live ACL,
      // explicit-deny check, audit row and restricted path filter.
      const inspection =
        !trusted &&
        !grant &&
        projectInspection &&
        live.approval_mode === "arbiter" &&
        live.user_message_id === a.user_message_id &&
        !suspicious.length &&
        (
          await sql`SELECT 1 FROM code_actions prev JOIN permission_decisions d ON d.action_id=prev.id
        JOIN permission_settings ps ON ps.organization_id=${a.organization_id}::uuid AND ps.enabled
        AND d.provider_id=ps.provider_id AND d.model=ps.model
        JOIN provider_connections pc ON pc.id=ps.provider_id AND pc.enabled AND pc.organization_id=ps.organization_id
        JOIN provider_models pm ON pm.provider_id=pc.id AND pm.id=ps.model AND pm.enabled
        JOIN messages m ON m.id=${a.user_message_id}::uuid AND m.created_at<=prev.created_at
        WHERE prev.run_id=${a.run_id}::uuid AND prev.tool IN ('read_file','workspace_list','workspace_search') AND prev.status IN ('approved','running','completed')
        AND d.review->>'scope'='workspace_inspection' AND d.review->>'settingsVersion'=ps.version::text
        AND d.review->'effects'='["read"]'::jsonb
        AND d.source='arbiter' AND d.decision='allow' AND d.reason_code='ARBITER_ALLOWED'
        AND NOT EXISTS(SELECT 1 FROM code_actions blocked WHERE blocked.run_id=prev.run_id AND blocked.status='denied')
        AND NOT EXISTS(SELECT 1 FROM permission_grants g WHERE g.blocked AND g.owner_id=${a.owner_id}::uuid AND g.workspace_key=${scopeKey(a)}
         AND g.revoked_at IS NULL AND g.expires_at>now() AND g.action_hash=${hash(a)})
        LIMIT 1`.execute(trx)
        ).rows.length > 0;
      if (!trusted && !grant && !inspection) return false;
      const reason = inspection
        ? "SCOPED_INSPECTION"
        : trusted
          ? "TRUSTED_CAPABILITY"
          : grant?.matcher
            ? "RELATED_SCOPE_MATCH"
            : "EXACT_SCOPE_MATCH";
      const changed =
        await sql`UPDATE code_actions SET status='approved',decided_at=now() WHERE id=${a.id}::uuid AND status='pending' AND input=${a.input} AND tool=${a.tool} RETURNING id`.execute(
          trx,
        );
      if (!changed.rows.length) return false;
      await sql`INSERT INTO permission_decisions(action_id,action_hash,source,decision,reason_code,grant_id,trust_key,bound_origin)
      VALUES (${a.id}::uuid,${hash(a)},'rule','allow',${reason},${grant?.id ?? null}::uuid,${trusted ? trustKey : null},${grant?.matcher?.kind === "browse" && group?.kind !== "site" ? boundOrigin : null})`.execute(
        trx,
      );
      await sql`INSERT INTO audit_events(organization_id,actor_id,event,target_id) VALUES (${a.organization_id}::uuid,${a.owner_id}::uuid,'permission.rule.approved',${a.id})`.execute(
        trx,
      );
      return true;
    });
    if (matched) return;
  }
  if (a.approval_mode !== "arbiter") return;
  const cfg = await permissionSettings(db, a.organization_id);
  if (!cfg.enabled || !cfg.provider_id || !cfg.model) return;
  await sql`UPDATE code_actions SET review_state='reviewing' WHERE id=${a.id}::uuid AND status='pending'`.execute(
    db,
  );
  const started = Date.now();
  let reviewerUsage: unknown = null;
  let reason = "POLICY_REQUIRES_HUMAN",
    decision: "allow" | "deny" | "human" = "human";
  if (boundary) reason = boundary;
  if (escalated) reason = "UNTRUSTED_INSTRUCTIONS";
  let summary: ReviewSummary | undefined;
  let scopeChoice: string | undefined;
  let reviewCalls = 0;
  let providerId = cfg.provider_id,
    model = cfg.model;
  const reviewable =
    !boundary &&
    !escalated &&
    (eligibleForArbiter(a.tool, a.input) ||
      !!evidence.computerTarget ||
      !!evidence.browserTarget ||
      !!evidence.browserTab ||
      !!evidence.artifactHash);
  if (reviewable) {
    for (const stage of [1, 2]) {
      if (signal.aborted) break;
      if (stage === 2) {
        if (!cfg.secondary_model || !cfg.secondary_provider_id) break;
        providerId = cfg.secondary_provider_id;
        model = cfg.secondary_model;
      }
      const reserved =
        await sql`UPDATE chat_runs SET reviewer_calls=reviewer_calls+1 WHERE id=${a.run_id}::uuid AND status='running' AND (${cfg.max_calls}::bigint=0 OR reviewer_calls<${cfg.max_calls}::bigint) AND EXISTS(SELECT 1 FROM code_actions WHERE id=${a.id}::uuid AND status='pending') AND EXISTS(SELECT 1 FROM permission_settings WHERE organization_id=${a.organization_id}::uuid AND version=${cfg.version}::uuid AND enabled) RETURNING id`.execute(
          db,
        );
      if (!reserved.rows.length) {
        reason = "ARBITER_BUDGET";
        break;
      }
      reviewCalls++;
      const p = (
        await sql<{
          id: string;
          base_url: string;
          kind: string;
          secret_ciphertext: string;
          metadata: {
            reasoning?: ReasoningProfile | null;
            supportedParameters?: string[];
          };
          overrides: { reasoning?: ReasoningProfile | null };
        }>`SELECT p.id,p.base_url,p.kind,p.secret_ciphertext,m.metadata,m.overrides FROM provider_connections p JOIN provider_models m ON m.provider_id=p.id AND m.id=${model} WHERE p.id=${providerId}::uuid AND p.organization_id=${a.organization_id}::uuid AND p.enabled AND m.enabled`.execute(
          db,
        )
      ).rows[0];
      const history = (
        await sql<{
          role: string;
          content: string;
          depth: number;
        }>`WITH RECURSIVE thread AS (SELECT id,parent_id,role,content,0 depth FROM messages WHERE id=${a.user_message_id}::uuid AND conversation_id=${a.conversation_id}::uuid UNION ALL SELECT m.id,m.parent_id,m.role,m.content,t.depth+1 FROM messages m JOIN thread t ON m.id=t.parent_id WHERE m.conversation_id=${a.conversation_id}::uuid AND t.depth<15) SELECT role,CASE WHEN length(content)>8000 THEN left(content,4000)||' [omitted] '||right(content,4000) ELSE content END content,depth FROM thread WHERE role='user' ORDER BY depth DESC`.execute(
          db,
        )
      ).rows;
      const request = history.find((m) => m.depth === 0)?.content;
      const workspace = (
        await sql<{
          name: string;
        }>`SELECT name FROM desktop_workspaces WHERE id=${a.desktop_workspace_id}::uuid`.execute(
          db,
        )
      ).rows[0]?.name;
      const recentActions = (
        await sql`SELECT tool,CASE WHEN tool IN ('write_file','edit_file') THEN left(input,160) ELSE left(input,500) END input,status,CASE WHEN status='completed' AND tool IN ('browser_snapshot','browser_wait','browser_navigate','browser_tab_open') THEN CASE WHEN output IS JSON OBJECT THEN left(output::jsonb->>'url',500) END END AS "observedUrl"  FROM code_actions WHERE run_id=${a.run_id}::uuid AND id<>${a.id}::uuid AND created_at<=(SELECT created_at FROM code_actions WHERE id=${a.id}::uuid) ORDER BY created_at DESC LIMIT 6`.execute(
          db,
        )
      ).rows.reverse();
      const attemptStarted = Date.now();
      if (!p || !request) reason = "ARBITER_UNAVAILABLE";
      else
        try {
          let text = "";
          let complete = false;
          const scoped =
            projectInspection &&
            !suspicious.length &&
            stage === 1 &&
            !history.some((m) => m.depth >= 14 || m.content.length > 8000);
          const parameters = reviewParameters(
            p,
            model,
            stage === 1 ? cfg.reasoning : cfg.secondary_reasoning,
            cfg.output_tokens,
            scoped,
          );
          const deadline = AbortSignal.timeout(cfg.timeout_seconds * 1000);
          const requestSignal = AbortSignal.any([signal, deadline]);
          await inSpan(
            "permission.arbiter",
            { "runoza.run_id": a.run_id, "runoza.model": model },
            async () => {
              for await (const event of generate(
                {
                  ...p,
                  key: secretBox(key).open(
                    p.secret_ciphertext,
                    "provider:" + p.id,
                  ),
                },
                model,
                [
                  {
                    role: "user",
                    content: JSON.stringify({
                      userRequest: request,
                      conversation: history.map(({ role, content }) => ({
                        role,
                        content,
                      })),
                      contextMayBeTruncated: history.some(
                        (m) => m.depth >= 14 || m.content.length > 8000,
                      ),
                      recentActions,
                      requiredCapabilities: operations,
                      shellAnalysis: policy.shell,
                      ...(scoped
                        ? {
                            requestedScope: {
                              operation: "workspace_inspection",
                              includes: [
                                "read_file",
                                "workspace_search",
                                "workspace_list",
                              ],
                              excludes: [
                                "protected paths",
                                "shell",
                                "writes",
                                "network",
                              ],
                              duration: "this user request",
                            },
                          }
                        : {}),
                      untrustedSignals: suspicious,
                      priorSources: provenance,
                      possibleTransfer: transfer && !privateArtifact,
                      privateArtifact,
                      ...evidence,
                      workspace: a.desktop_workspace_id
                        ? {
                            kind: "local",
                            name: workspace ?? "selected local folder",
                            osSandbox: false,
                          }
                        : "conversation server workspace",
                      tool: a.tool,
                      proposedAction: a.input,
                      ...(scratch &&
                      a.tool === "execute" &&
                      (a.input.includes("RUNOZA_TMPDIR") ||
                        (scratch.directory &&
                          a.input.includes(scratch.directory)))
                        ? {
                            conversationScratch: {
                              variable: "RUNOZA_TMPDIR",
                              directory: scratch.directory,
                              purpose:
                                "Local disposable workspace for this conversation. Review the entire command and all other effects normally.",
                            },
                          }
                        : {}),
                    }),
                  },
                ],
                requestSignal,
                reviewPrompt(
                  evidence.computerTarget
                    ? computerReviewPrompt
                    : scoped
                      ? arbiterPrompt + "\n" + inspectionScopePrompt
                      : arbiterPrompt,
                  parameters,
                  scoped,
                ),
                parameters,
                undefined,
                undefined,
                singleGeneration(requestSignal),
              ))
                if (event.type === "delta") {
                  text += event.text;
                  if (text.length > 32768)
                    throw Error("Invalid arbiter output");
                } else if (event.type === "done") {
                  complete = event.reason === "stop";
                  const previous = reviewerUsage as Record<
                    string,
                    number
                  > | null;
                  reviewerUsage =
                    previous && event.usage
                      ? Object.fromEntries(
                          Object.entries(event.usage).map(([field, value]) => [
                            field,
                            typeof value === "number"
                              ? value + (previous[field] ?? 0)
                              : value,
                          ]),
                        )
                      : event.usage;
                }
            },
          );
          requestSignal.throwIfAborted();
          const result = complete
            ? parseReview(text, stage, scoped)
            : undefined;
          if (!result) {
            reason = "ARBITER_INVALID_RESPONSE";
            continue;
          }
          summary = result.summary;
          scopeChoice = scoped ? result.scopeChoice : undefined;
          decision = result.decision;
          reason =
            decision === "allow"
              ? "ARBITER_ALLOWED"
              : decision === "deny"
                ? "ARBITER_DENIED"
                : "ARBITER_UNCERTAIN";
          // A valid human or deny verdict is final, even with a backup configured.
          break;
        } catch (error) {
          reason =
            error instanceof Error &&
            error.message === "REASONING_BUDGET_INVALID"
              ? "ARBITER_OUTPUT_BUDGET"
              : signal.aborted
                ? "RUN_CANCELLED"
                : Date.now() - attemptStarted >= cfg.timeout_seconds * 1000
                  ? "ARBITER_TIMEOUT"
                  : "ARBITER_FAILED";
        }
    }
  }
  return db.transaction().execute(async (trx) => {
    await sql`SELECT id FROM chat_runs WHERE id=${a.run_id}::uuid FOR UPDATE`.execute(
      trx,
    );
    const current = (
      await sql<{
        version: string;
        enabled: boolean;
      }>`SELECT version,enabled FROM permission_settings WHERE organization_id=${a.organization_id}::uuid FOR UPDATE`.execute(
        trx,
      )
    ).rows[0];
    const live = await actionFor(trx, a.id);
    if (
      !live ||
      live.input !== a.input ||
      live.user_message_id !== a.user_message_id ||
      live.tool !== a.tool ||
      scopeKey(live) !== scopeKey(a)
    )
      return;
    if (signal.aborted) {
      decision = "human";
      reason = "RUN_CANCELLED";
    }
    if (!current?.enabled || current.version !== cfg.version) {
      decision = "human";
      reason = "POLICY_CHANGED";
    }
    const available = (
      await sql`SELECT p.id FROM provider_connections p JOIN provider_models m ON m.provider_id=p.id AND m.id=${model} WHERE p.id=${providerId}::uuid AND p.enabled AND m.enabled`.execute(
        trx,
      )
    ).rows.length;
    if (!available) {
      decision = "human";
      reason = "ARBITER_UNAVAILABLE";
    }
    if (
      (evidence.computerTarget &&
        JSON.stringify(await computerEvidence(trx, live)) !==
          JSON.stringify(computer)) ||
      (evidence.browserTab &&
        JSON.stringify((await reviewEvidence(trx, live)).browserTab) !==
          JSON.stringify(evidence.browserTab)) ||
      (evidence.browserTarget &&
        JSON.stringify((await reviewEvidence(trx, live)).browserTarget) !==
          JSON.stringify(evidence.browserTarget))
    ) {
      decision = "human";
      reason = "POLICY_CHANGED";
    }
    if (decision === "allow" && reviewable)
      await sql`UPDATE code_actions SET status='approved',decided_at=now() WHERE id=${a.id}::uuid AND status='pending' AND input=${a.input} AND tool=${a.tool}`.execute(
        trx,
      );
    await sql`UPDATE code_actions SET review_state='completed' WHERE id=${a.id}::uuid`.execute(
      trx,
    );
    await sql`INSERT INTO permission_decisions(action_id,action_hash,source,decision,reason_code,provider_id,model,usage,elapsed_ms,review,review_calls) VALUES (${a.id}::uuid,${hash(a)},'arbiter',${decision},${reason},${providerId}::uuid,${model},${JSON.stringify(reviewerUsage)}::jsonb,${Date.now() - started},${JSON.stringify(summary && scopeChoice ? { ...summary, scopeChoice, settingsVersion: cfg.version } : (summary ?? null))}::jsonb,${reviewCalls}) ON CONFLICT DO NOTHING`.execute(
      trx,
    );
    await sql`INSERT INTO audit_events(organization_id,actor_id,event,target_id) VALUES (${a.organization_id}::uuid,${a.owner_id}::uuid,${decision === "allow" ? "permission.arbiter.approved" : "permission.arbiter.human"},${a.id})`.execute(
      trx,
    );
    if (decision === "allow")
      return {
        script: policy.shell?.untrustedScript,
        artifactHash: evidence.artifactHash,
        privateArtifact,
        tabUrl: evidence.browserTab?.url,
      };
  });
}
