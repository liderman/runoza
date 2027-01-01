import { encode } from "@toon-format/toon";
import { parseSkillDocument, scriptCopyExample } from "@runoza/contracts";
import { dataBlock, executionScope } from "./tool-output.ts";
import { readFile } from "node:fs/promises";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { sql, type Database } from "@runoza/db";
import {
  extensionCatalog,
  skillVersion,
  skillPath,
  skillFiles,
  openSkillFile,
  searchableSkills,
  type CatalogExtension,
} from "@runoza/resources";
import { ExecutionError } from "@runoza/execution";
import type { StorageService } from "@runoza/storage";
import { COMPUTER_SKILL_ID, computerSkillText } from "./device-scope.ts";
import { BROWSER_SKILL_ID } from "./prompt.ts";

const computerSkill = {
  id: COMPUTER_SKILL_ID,
  name: "runoza-computer",
  read: computerSkillText,
  version: 1,
};
const browserSkill = {
  id: BROWSER_SKILL_ID,
  name: "runoza-browser",
  read: () =>
    readFile(new URL("./skills/browser/SKILL.md", import.meta.url), "utf8"),
  version: 1,
};
export function uniqueSkill<T extends { name: string }>(
  items: T[],
  name: string,
) {
  const matches = items.filter((s) => s.name === name);
  if (matches.length > 1) throw new ExecutionError("SKILL_AMBIGUOUS");
  if (!matches[0]) throw new ExecutionError("SKILL_UNAVAILABLE");
  return matches[0];
}
export type SkillResolver = (
  name: string,
  expectedVersionId?: string,
) => Promise<{
  versionId: string;
  name: string;
  instructions: string;
  manifest?: Record<string, unknown>;
  files: { path: string }[];
}>;
/** Resolve names only inside the live scope and keep the run's version snapshot. */
export function createSkillTools(
  db: Database,
  storage: StorageService,
  runId: string,
  signal: AbortSignal,
  extensionTools: boolean,
  authorize: () => Promise<{
    owner_id: string;
    organization_id: string;
    project_id: string | null;
    flags: Record<string, boolean>;
    browser_enabled: boolean;
    mode: string;
    intent: string;
  }>,
  onTool?: (id: string) => Promise<void>,
  devices?: { browser: boolean; computer?: unknown },
  managedDevices = false,
) {
  type Deferred = {
    id: string;
    skillId: string;
    name: string;
    description: string;
    version: number;
    manifest?: Record<string, unknown>;
  };
  const names = [
    "skills_search",
    ...(extensionTools ? ["skills_resource"] : []),
  ];
  const canReadBrowser = (scope: Awaited<ReturnType<typeof authorize>>) =>
    scope.flags.code &&
    scope.browser_enabled &&
    scope.mode === "code" &&
    scope.intent === "execute";
  async function access(view: "library" | "skills") {
    signal.throwIfAborted();
    const scope = await authorize();
    const run = (
      await sql<{
        conversation_id: string;
        deferred_skills: Deferred[];
        skill_versions: { id: string }[];
      }>`SELECT conversation_id,deferred_skills,skill_versions FROM chat_runs WHERE id=${runId}::uuid AND status='running'`.execute(
        db,
      )
    ).rows[0];
    if (!run) throw new ExecutionError("RUN_CANCELLED");
    const builtin =
      canReadBrowser(scope) && (!managedDevices || scope.flags.skills === true);
    const bundled =
      !managedDevices && builtin
        ? [
            ...(devices?.browser !== false ? [browserSkill] : []),
            ...(devices?.computer ? [computerSkill] : []),
          ]
        : [];
    if (!scope.flags.skills && !builtin)
      throw new ExecutionError("CAPABILITY_DISABLED");
    const useExtensions = scope.flags.skills;
    const actor = {
      id: scope.owner_id,
      organization_id: scope.organization_id,
    };
    const catalog = useExtensions
      ? await extensionCatalog(
          db,
          actor,
          scope.project_id,
          run.conversation_id,
          view,
        )
      : [];
    const manual =
      useExtensions && run.skill_versions.length
        ? (
            await sql<Deferred>`SELECT v.id,s.id AS "skillId",COALESCE(v.manifest->>'name',s.name) AS name,s.description,v.version,v.manifest FROM skill_versions v JOIN skills s ON s.id=v.skill_id WHERE v.id IN (${sql.join(run.skill_versions.map((x) => sql`${x.id}::uuid`))})`.execute(
              db,
            )
          ).rows
        : [];
    const enabledIds = new Set(
      catalog.filter((c) => c.enabled && c.available).map((c) => c.id),
    );
    const available = [...run.deferred_skills, ...manual].filter((s) =>
      enabledIds.has(s.skillId),
    );
    const check = async () => {
      const live = await authorize();
      if (
        (builtin && !canReadBrowser(live)) ||
        (useExtensions && !live.flags.skills)
      )
        throw new ExecutionError("CAPABILITY_DISABLED");
    };
    return {
      scope,
      available,
      catalog,
      bundled,
      check,
      actor,
    };
  }
  const load: SkillResolver = async (name, expectedVersionId) => {
    const { available, bundled, actor, check } = await access("skills");
    const selected = uniqueSkill<Deferred | typeof browserSkill>(
      [...available.filter((s) => !s.manifest?.manualOnly), ...bundled],
      name,
    );
    if (expectedVersionId && selected.id !== expectedVersionId)
      throw new ExecutionError("SKILL_CHANGED");
    if ("read" in selected) {
      const instructions = await selected.read();
      await check();
      return { name, versionId: selected.id, instructions, files: [] };
    }
    const v = await skillVersion(db, actor, selected.id);
    if (v.manifest?.manualOnly) throw new ExecutionError("SKILL_UNAVAILABLE");
    const files = await skillFiles(db, v.id);
    await check();
    return {
      name,
      versionId: v.id,
      instructions: v.content,
      manifest: v.manifest,
      files,
    };
  };
  const tools: AgentTool[] = names.map((name) => ({
    name,
    label: name,
    description:
      name === "skills_search"
        ? "Find skills and sets by task, name, category or author. Returns up to 20 names and descriptions in TOON. Empty query lists by likes. If full, increase offset by 20."
        : "Read UTF-8 text from a skill package by relative path. Continue with nextOffset. Binary files return metadata. In Code, skills_copy can copy a file without executing it.",
    parameters: {
      type: "object",
      properties:
        name === "skills_search"
          ? {
              query: { type: "string", maxLength: 1000 },
              offset: { type: "integer", minimum: 0 },
            }
          : {
              versionId: { type: "string" },
              path: { type: "string", maxLength: 512 },
              offset: {
                type: "integer",
                minimum: 0,
                description: "Character offset returned as nextOffset.",
              },
              limit: {
                type: "integer",
                minimum: 1,
                maximum: 20000,
                description: "Maximum characters per page. Defaults to 12000.",
              },
            },
      required: name === "skills_search" ? ["query"] : ["versionId", "path"],
      additionalProperties: false,
    },
    replay: "never",
    execute: async (_callId, args) => {
      const a = args as {
        query?: string;
        offset?: number;
        versionId?: string;
        path?: string;
        limit?: number;
      };
      const { scope, available, bundled, catalog, actor, check } = await access(
        name === "skills_search" ? "library" : "skills",
      );
      let result: unknown;
      if (name === "skills_search") {
        const current = new Map(available.map((s) => [s.skillId, s]));
        const items: CatalogExtension[] = catalog
          .filter((c) => c.kind === "skill")
          .map((c) => {
            const v = current.get(c.id);
            return v ? { ...c, name: v.name, description: v.description } : c;
          });
        for (const { read, ...s } of bundled)
          items.push({
            ...s,
            description: parseSkillDocument(await read()).description,
            kind: "skill",
            versionId: s.id,
            enabled: true,
            pinned: false,
            available: true,
            reason: null,
            source: "builtin",
          });
        result = searchableSkills(items, a.query ?? "", a.offset);
      } else {
        const selected = available.find((s) => s.id === a.versionId);
        if (!selected) throw new ExecutionError("SKILL_UNAVAILABLE");
        const v = await skillVersion(db, actor, selected.id);
        const files = await skillFiles(db, v.id);
        const copy =
          scope.flags.code &&
          scope.mode === "code" &&
          scope.intent === "execute"
            ? scriptCopyExample(v.id, files)
            : undefined;
        const copyExample = copy ? { skills_copy: copy } : undefined;
        if (!a.path || a.path === "SKILL.md" || !skillPath(a.path))
          throw new ExecutionError("SKILL_RESOURCE_INVALID");
        const f = files.find((f) => f.path === a.path);
        if (!f) throw new ExecutionError("SKILL_RESOURCE_MISSING");
        result = {
          path: f.path,
          size: Number(f.size),
          sha256: f.sha256,
          copyExample: copy?.path === f.path ? copyExample : undefined,
          downloadPath:
            "/skills/versions/" +
            v.id +
            "/resource?path=" +
            encodeURIComponent(f.path),
        };
        const stream = await openSkillFile(db, storage, v.id, f.path, signal);
        const decoder = new TextDecoder("utf-8", { fatal: true });
        const offset = a.offset ?? 0,
          limit = a.limit ?? 12000;
        let total = 0,
          text = "",
          binary = false;
        function append(decoded: string) {
          if (decoded.includes("\0")) {
            binary = true;
            return;
          }
          const start = Math.max(0, offset - total);
          const left = limit + 1 - text.length;
          if (left > 0 && start < decoded.length)
            text += decoded.slice(start, start + left);
          total += decoded.length;
        }
        try {
          for await (const chunk of stream) {
            signal.throwIfAborted();
            try {
              append(decoder.decode(chunk, { stream: true }));
            } catch {
              binary = true;
            }
            if (binary) break;
          }
          if (!binary)
            try {
              append(decoder.decode());
            } catch {
              binary = true;
            }
        } finally {
          stream.destroy();
        }
        if (binary) result = { ...(result as object), binary: true };
        else {
          let end = Math.min(text.length, limit);
          if (end < text.length && /[\uD800-\uDBFF]/.test(text.charAt(end - 1)))
            end++;
          result = {
            ...(result as object),
            content: text.slice(0, end),
            offset,
            nextOffset: offset + end < total ? offset + end : null,
          };
        }
      }
      await check();
      const block = dataBlock(
        result,
        name === "skills_search" ? encode(result) : undefined,
      );
      const action = (
        await sql<{
          id: string;
        }>`INSERT INTO code_actions(run_id,tool,input,status,output,agent_name) VALUES (${runId}::uuid,${name},${JSON.stringify(args)},'completed',${block.text},${executionScope.getStore()?.name ?? null}) RETURNING id`.execute(
          db,
        )
      ).rows[0]!;
      await onTool?.(action.id);
      return {
        content: [block],
        details: { actionId: action.id },
      };
    },
  }));
  return { tools, load };
}
