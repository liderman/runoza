import { sql, type Database } from "@runoza/db";
import {
  skillFiles,
  extensionCatalog,
  skillVersion,
  skillPath,
} from "@runoza/resources";
import { ExecutionError } from "@runoza/execution";
export async function skillResource(
  db: Database,
  runId: string,
  scope: {
    owner_id: string;
    organization_id: string;
    project_id: string | null;
  },
  versionId: string,
  path: string,
) {
  if (
    path === "SKILL.md" ||
    !skillPath(path) ||
    !/^[a-f0-9-]{36}$/i.test(versionId)
  )
    throw new ExecutionError("SKILL_RESOURCE_INVALID");
  const run = (
    await sql<{
      conversation_id: string;
      deferred_skills: { id: string }[];
      skill_versions: { id: string }[];
    }>`SELECT conversation_id,deferred_skills,skill_versions FROM chat_runs WHERE id=${runId}::uuid AND status='running'`.execute(
      db,
    )
  ).rows[0];
  if (
    !run ||
    ![...run.deferred_skills, ...run.skill_versions].some(
      (s) => s.id === versionId,
    )
  )
    throw new ExecutionError("SKILL_UNAVAILABLE");
  const v = await skillVersion(
    db,
    { id: scope.owner_id, organization_id: scope.organization_id },
    versionId,
  );
  const catalog = await extensionCatalog(
    db,
    { id: scope.owner_id, organization_id: scope.organization_id },
    scope.project_id,
    run.conversation_id,
    "skills",
  );
  const entry = catalog.find(
    (s) =>
      s.kind === "skill" && s.id === v.skill_id && s.available && s.enabled,
  );
  if (!entry) throw new ExecutionError("SKILL_UNAVAILABLE");
  const file = (await skillFiles(db, versionId)).find((f) => f.path === path);
  if (!file) throw new ExecutionError("SKILL_RESOURCE_MISSING");
  return {
    ...file,
    name: v.name,
    version: v.version,
    builtin: entry.source === "builtin",
  };
}
