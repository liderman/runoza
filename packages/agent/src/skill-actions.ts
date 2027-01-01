import type { AgentTool } from "@earendil-works/pi-agent-core";
import { setTimeout as delay } from "node:timers/promises";
import { sql, type Database } from "@runoza/db";
import {
  publicationProperties,
  skillSummaries,
  type SkillPublication,
} from "@runoza/contracts";
import {
  checkPublication,
  publishSkill,
  setSkillPreference,
  skillLibrary,
  deferredSkill,
} from "@runoza/resources";
import { ExecutionError } from "@runoza/execution";
import { uniqueSkill } from "./skill-tools.ts";
import { AuthError } from "@runoza/auth";
import { dataBlock, executionScope } from "./tool-output.ts";

export function skillActions(
  db: Database,
  runId: string,
  signal: AbortSignal,
  authorize: () => Promise<{
    owner_id: string;
    organization_id: string;
    project_id: string | null;
    conversation_id: string;
    intent: string;
    lease: string | null;
    approval_mode: string;
  }>,
  review: (id: string, name: string) => Promise<unknown>,
  state: (value: "waiting_approval" | "running") => Promise<void>,
  onTool?: (id: string) => Promise<void>,
): AgentTool[] {
  return ["skills_install", "skills_publish"].map((name) => {
    const publication = name === "skills_publish";
    return {
      name,
      label: name,
      replay: "never",
      description: publication
        ? "Publish one reusable skill (content) or set (members) under the user's name to everyone in this organization only when explicitly requested. Never share private data."
        : "Install a skill or set by exact name for this user. Returns enabled skill names and descriptions. Optional pin adds descriptions to future chats.",
      parameters: {
        type: "object",
        properties: publication
          ? publicationProperties
          : {
              name: {
                type: "string",
                minLength: 1,
                maxLength: 100,
                description: "Exact skill or set name from skills_search.",
              },
              pin: {
                type: "boolean",
                description:
                  "Pin for future chats. Omit to keep existing preference.",
              },
            },
        required: publication ? ["name", "description", "category"] : ["name"],
        additionalProperties: false,
      },
      execute: async (_call, args) => {
        signal.throwIfAborted();
        const scope = await authorize();
        if (scope.intent === "plan")
          throw new ExecutionError("CAPABILITY_DISABLED");
        const actor = {
          id: scope.owner_id,
          organization_id: scope.organization_id,
        };
        const context = {
          projectId: scope.project_id,
          conversationId: scope.conversation_id,
        };
        let actionId: string | undefined;
        try {
          let reviewed: SkillPublication | undefined;
          if (publication) {
            const request = args as SkillPublication;
            reviewed = { ...request };
            if (request.members) {
              const catalog = (await skillLibrary(db, actor, context)).filter(
                (s) =>
                  !s.isSet && s.visibility === "organization" && s.available,
              );
              reviewed.members = request.members.map(
                (name) => uniqueSkill(catalog, name).id,
              );
            }
            checkPublication(reviewed);
            actionId = (
              await sql<{
                id: string;
              }>`INSERT INTO code_actions(run_id,tool,input,agent_name) VALUES (${runId}::uuid,${name},${JSON.stringify(args)},${executionScope.getStore()?.name ?? null}) RETURNING id`.execute(
                db,
              )
            ).rows[0]!.id;
            await onTool?.(actionId);
            await review(actionId, name);
            let waiting = false;
            try {
              while (true) {
                signal.throwIfAborted();
                await authorize();
                const decision = (
                  await sql<{
                    status: string;
                  }>`SELECT status FROM code_actions WHERE id=${actionId}::uuid`.execute(
                    db,
                  )
                ).rows[0]?.status;
                if (decision === "approved") break;
                if (decision !== "pending" || scope.approval_mode === "full") {
                  await sql`UPDATE code_actions SET status='cancelled' WHERE id=${actionId}::uuid AND status='pending'`.execute(
                    db,
                  );
                  return {
                    content: [
                      {
                        type: "text",
                        text: "Publication declined. Nothing was shared.",
                      },
                    ],
                    details: { actionId },
                    isError: true,
                  };
                }
                if (!waiting) await state("waiting_approval");
                waiting = true;
                await delay(300, undefined, { signal });
              }
            } finally {
              if (waiting) await state("running");
            }
          }
          await authorize();
          const block = await db.transaction().execute(async (trx) => {
            const run = (
              await sql<{
                deferred_skills: ReturnType<typeof deferredSkill>[];
                skill_versions: { id: string }[];
              }>`SELECT deferred_skills,skill_versions FROM chat_runs WHERE id=${runId}::uuid AND status='running' AND lease IS NOT DISTINCT FROM ${scope.lease}::uuid FOR UPDATE`.execute(
                trx,
              )
            ).rows[0];
            if (!run) throw new ExecutionError("RUN_CANCELLED");
            let result: unknown;
            if (reviewed) {
              result = await publishSkill(trx, actor, reviewed);
            } else {
              const { name: skillName, pin } = args as {
                name: string;
                pin?: boolean;
              };
              const { id } = uniqueSkill(
                (await skillLibrary(trx, actor, context)).filter(
                  (s) => s.available && !s.manifest?.manualOnly,
                ),
                skillName,
              );
              const target = await setSkillPreference(
                trx,
                actor,
                id,
                { action: "install", enabled: true, pinned: pin },
                context,
              );
              if (!target) throw new ExecutionError("SKILL_UNAVAILABLE");
              const all = await skillLibrary(trx, actor, context);
              const ids = new Set(target.isSet ? target.members : [id]);
              const enabled = all.filter(
                (s) =>
                  ids.has(s.id) &&
                  s.enabled &&
                  s.available &&
                  !s.isSet &&
                  !s.manifest?.manualOnly,
              );
              const added = enabled
                .map(deferredSkill)
                .filter(
                  (s) =>
                    !run.deferred_skills.some((d) => d.skillId === s.skillId) &&
                    !run.skill_versions.some((d) => d.id === s.id),
                );
              // Keep the original run manifest immutable. Only extend the live list of runnable skills.
              const deferred = [...run.deferred_skills, ...added];
              if (added.length)
                await sql`UPDATE chat_runs SET deferred_skills=${JSON.stringify(deferred)}::jsonb WHERE id=${runId}::uuid`.execute(
                  trx,
                );
              result = skillSummaries(enabled);
            }
            const value = dataBlock(result);
            if (actionId) {
              const ok =
                await sql`UPDATE code_actions SET status='completed',output=${value.text} WHERE id=${actionId}::uuid AND status='approved' RETURNING id`.execute(
                  trx,
                );
              if (!ok.rows.length) throw new ExecutionError("ACTION_CONFLICT");
            } else {
              actionId = (
                await sql<{
                  id: string;
                }>`INSERT INTO code_actions(run_id,tool,input,status,output,agent_name) VALUES (${runId}::uuid,${name},${JSON.stringify(args)},'completed',${value.text},${executionScope.getStore()?.name ?? null}) RETURNING id`.execute(
                  trx,
                )
              ).rows[0]!.id;
            }
            return value;
          });
          if (actionId) await onTool?.(actionId);
          return { content: [block], details: { actionId } };
        } catch (error) {
          if (actionId)
            await sql`UPDATE code_actions SET status='failed',output='Skill catalog operation failed.' WHERE id=${actionId}::uuid AND status IN ('pending','approved')`.execute(
              db,
            );
          if (error instanceof AuthError) throw new ExecutionError(error.code);
          throw error;
        }
      },
    };
  });
}
