import { skillCategory } from "@runoza/contracts";
import { sql, type Database } from "@runoza/db";
import { fail, type Identity } from "@runoza/auth";
import { projectAccess } from "./index.ts";
type Actor = Pick<Identity, "id" | "organization_id">;
export interface CatalogExtension {
  kind: "skill" | "mcp";
  id: string;
  commandName?: string;
  owned?: boolean;
  instructionChars?: number;
  cachedToolCount?: number;
  allowedToolCount?: number;
  name: string;
  description: string;
  versionId?: string;
  version?: number;
  visibility?: string;
  projectId?: string | null;
  transport?: "http" | "stdio";
  deviceId?: string | null;
  enabled: boolean;
  pinned: boolean;
  available: boolean;
  reason: string | null;
  manifest?: Record<string, unknown>;
  source: string;
  isSet?: boolean;
  category?: string;
  author?: string;
  liked?: boolean;
  likes?: number;
  members?: string[];
  defaults?: { enabled: boolean; pinned: boolean; inherited: boolean };
  overridden?: boolean;
}
export async function extensionCatalog(
  db: Database,
  u: Actor,
  projectId?: string | null,
  conversationId?: string | null,
  view: "extensions" | "runtime" | "library" | "skills" | "mcp" = "extensions",
) {
  // Avoid reading instruction bodies on the model path or inspecting other tool families.
  const library = view === "library";
  const lengthSql =
    view === "extensions" ? sql`char_length(content)` : sql`NULL::integer`;
  if (projectId) await projectAccess(db, u, projectId);
  const flags =
    (
      await sql<{
        flags: Record<string, boolean>;
      }>`SELECT flags FROM feature_flags WHERE organization_id=${u.organization_id}::uuid`.execute(
        db,
      )
    ).rows[0]?.flags ?? {};
  const skills =
    view === "mcp"
      ? []
      : (
          await sql<{
            id: string;
            owner_id: string | null;
            is_set: boolean;
            category: string;
            author: string;
            origin: string | null;
            likes: number;
            liked: boolean;
            default_enabled: boolean | null;
            default_pinned: boolean;
            members: string[];
            name: string;
            description: string;
            visibility: string;
            project_id: string | null;
            version_id: string;
            version: number;
            manifest: Record<string, unknown>;
            instruction_chars: number;
          }>`SELECT s.id,s.owner_id,s.name,s.description,s.visibility,s.project_id,v.id AS version_id,v.version,v.manifest,v.instruction_chars,
      s.is_set,s.category,COALESCE(u.name,s.author,'') AS author,split_part(s.managed_key,':',1) AS origin,s.default_enabled,s.default_pinned,
      ARRAY(SELECT sm.skill_id FROM skill_members sm JOIN skills child ON child.id=sm.skill_id WHERE sm.set_id=s.id AND child.active AND child.organization_id=s.organization_id AND child.visibility='organization' AND NOT child.is_set ORDER BY child.name,child.id) AS members,
      ${library ? sql`(SELECT count(*)::int FROM skill_likes WHERE skill_id=s.id) AS likes, EXISTS(SELECT 1 FROM skill_likes WHERE skill_id=s.id AND user_id=${u.id}::uuid) AS liked` : sql`0 AS likes,false AS liked`}
      FROM skills s LEFT JOIN users u ON u.id=s.owner_id LEFT JOIN LATERAL (SELECT id,version,manifest,${lengthSql} AS instruction_chars FROM skill_versions WHERE skill_id=s.id ORDER BY version DESC LIMIT 1) v ON true WHERE s.active AND (s.is_set OR v.id IS NOT NULL) AND s.organization_id=${u.organization_id}::uuid AND (s.visibility='organization' OR (s.visibility='personal' AND s.owner_id=${u.id}::uuid) OR (s.visibility='project' AND s.project_id=${projectId ?? null}::uuid)) ORDER BY s.name,s.id`.execute(
            db,
          )
        ).rows;
  const mcp =
    view === "skills" || library
      ? []
      : (
          await sql<{
            id: string;
            name: string;
            transport: "http" | "stdio";
            enabled: boolean;
            device_id: string | null;
            visibility: string;
            cached_tools: number;
            allowed_tools_count: number;
          }>`SELECT m.id,m.name,m.transport,m.enabled,m.device_id,m.visibility,jsonb_array_length(m.allowed_tools)::int AS allowed_tools_count,(SELECT count(*)::int FROM mcp_tool_catalog tc CROSS JOIN LATERAL jsonb_array_elements(tc.catalog) t WHERE tc.connection_id=m.id AND tc.owner_id=${u.id}::uuid AND m.allowed_tools ? (t->>'name')) AS cached_tools FROM mcp_connections m WHERE m.organization_id=${u.organization_id}::uuid AND (visibility='organization' OR (visibility='personal' AND owner_id=${u.id}::uuid) OR (visibility='project' AND project_id=${projectId ?? null}::uuid)) ORDER BY name,id`.execute(
            db,
          )
        ).rows;
  const device =
    conversationId && mcp.some((m) => m.device_id)
      ? (
          await sql<{
            device_id: string;
            online: boolean;
          }>`SELECT w.device_id,(d.revoked_at IS NULL AND d.last_seen>now()-interval '15 seconds') AS online FROM conversations c JOIN desktop_workspaces w ON w.id=c.desktop_workspace_id JOIN desktop_devices d ON d.id=w.device_id WHERE c.id=${conversationId}::uuid AND d.owner_id=${u.id}::uuid`.execute(
            db,
          )
        ).rows[0]
      : undefined;
  const keys = [
    u.organization_id,
    u.id,
    ...(projectId ? [projectId] : []),
    ...(conversationId ? [conversationId + ":" + u.id] : []),
  ];
  const bindings = (
    await sql<{
      kind: string;
      resource_id: string;
      scope: string;
      enabled: boolean;
      pinned: boolean;
      version_id: string | null;
    }>`SELECT kind,resource_id,scope,enabled,pinned,version_id FROM extension_bindings WHERE organization_id=${u.organization_id}::uuid AND scope_key IN (${sql.join(keys)}) ORDER BY CASE scope WHEN 'organization' THEN 0 WHEN 'project' THEN 1 WHEN 'user' THEN 2 ELSE 3 END`.execute(
      db,
    )
  ).rows;
  const byResource = new Map<string, typeof bindings>();
  for (const binding of bindings) {
    const key = binding.kind + ":" + binding.resource_id;
    const list = byResource.get(key) ?? [];
    list.push(binding);
    byResource.set(key, list);
  }
  const parents = new Map<string, typeof skills>();
  for (const set of skills)
    for (const id of set.members) {
      const list = parents.get(id) ?? [];
      list.push(set);
      parents.set(id, list);
    }
  const install = (s: (typeof skills)[number]) => {
    const sets = parents.get(s.id) ?? [];
    let enabled = s.default_enabled ?? (s.owner_id === u.id && !s.is_set);
    let pinned = s.default_pinned;
    if (s.default_enabled === null) {
      enabled ||= sets.some((set) => set.default_enabled === true);
      pinned ||= sets.some((set) => set.default_pinned);
    }
    const defaults = {
      enabled:
        s.default_enabled ?? sets.some((set) => set.default_enabled === true),
      pinned,
      inherited: s.default_enabled === null && !s.is_set,
    };
    const direct = byResource.get("skill:" + s.id) ?? [];
    const setState = new Map(
      sets.map((set) => [
        set.id,
        { enabled: set.default_enabled === true, pinned: set.default_pinned },
      ]),
    );
    const blocked = new Set<string>();
    for (const scope of ["organization", "project", "user", "conversation"]) {
      let changed = false;
      for (const set of sets) {
        const b = byResource
          .get("skill:" + set.id)
          ?.find((b) => b.scope === scope);
        if (!b || blocked.has(set.id)) continue;
        if (scope === "organization" && !b.enabled) blocked.add(set.id);
        setState.set(set.id, b);
        changed = true;
      }
      if (changed) {
        enabled = [...setState.values()].some((b) => b.enabled);
        pinned = [...setState.values()].some((b) => b.enabled && b.pinned);
      }
      const b = direct.find((b) => b.scope === scope);
      if (b) {
        enabled = b.enabled;
        pinned = b.pinned;
      }
    }
    return {
      enabled,
      pinned: enabled && pinned && s.manifest?.manualOnly !== true,
      defaults,
      overridden: direct.some((b) => b.scope === "user"),
    };
  };
  const apply = (item: CatalogExtension, globallyEnabled: boolean) => {
    let blocked = false;
    for (const b of byResource.get(item.kind + ":" + item.id) ?? []) {
      if (b.scope === "organization" && !b.enabled) blocked = true;
      if (item.kind === "mcp") {
        item.enabled = b.enabled;
        item.pinned = b.pinned;
      }
      if (b.version_id) item.versionId = b.version_id;
    }
    item.available = globallyEnabled && !blocked;
    item.reason =
      !globallyEnabled || blocked
        ? "disabled_by_administrator"
        : !item.enabled
          ? "not_enabled"
          : null;
    return item;
  };
  const result = [
    ...skills
      .filter((s) => !s.is_set || library)
      .map((s) =>
        apply(
          {
            kind: "skill",
            id: s.id,
            name: s.name,
            description: s.description,
            versionId: s.version_id,
            version: s.version,
            visibility: s.visibility,
            projectId: s.project_id,
            manifest: s.manifest,
            instructionChars: s.instruction_chars,
            owned: s.owner_id === u.id,
            ...install(s),
            isSet: s.is_set,
            category: skillCategory(s.category),
            author: s.author,
            ...(library
              ? { likes: s.likes, liked: s.liked, members: s.members }
              : {}),
            available: true,
            reason: null,
            source: s.origin ?? s.visibility,
          },
          flags.skills === true,
        ),
      ),
    ...mcp.map((m) =>
      apply(
        {
          kind: "mcp",
          id: m.id,
          name: m.name,
          description: "",
          transport: m.transport,
          deviceId: m.device_id,
          visibility: m.visibility,
          cachedToolCount: m.cached_tools,
          allowedToolCount: m.allowed_tools_count,
          enabled: m.enabled,
          pinned: false,
          available: true,
          reason: null,
          source: m.visibility,
        },
        m.enabled &&
          flags.mcp === true &&
          (m.transport !== "stdio" || flags.code === true),
      ),
    ),
  ];
  const pinned = result.filter(
    (x) =>
      x.kind === "skill" &&
      x.versionId &&
      byResource.get("skill:" + x.id)?.some((b) => b.version_id),
  );
  if (pinned.length) {
    const versions = (
      await sql<{
        id: string;
        skill_id: string;
        version: number;
        manifest: Record<string, unknown>;
        instruction_chars: number;
      }>`SELECT id,skill_id,version,manifest,${lengthSql} AS instruction_chars FROM skill_versions WHERE id IN (${sql.join(pinned.map((x) => sql`${x.versionId}::uuid`))})`.execute(
        db,
      )
    ).rows;
    const selected = new Map(versions.map((v) => [v.id, v]));
    for (const item of pinned) {
      const version = selected.get(item.versionId!);
      if (version && version.skill_id === item.id) {
        item.version = version.version;
        item.manifest = version.manifest;
        item.instructionChars = version.instruction_chars;
        if (typeof version.manifest.name === "string")
          item.name = version.manifest.name;
        if (typeof version.manifest.description === "string")
          item.description = version.manifest.description;
      } else {
        item.available = false;
        item.reason = "version_unavailable";
      }
    }
  }
  for (const item of result) {
    if (item.kind === "mcp" && item.deviceId && item.available) {
      if (!device || device.device_id !== item.deviceId) {
        item.available = false;
        item.reason = "device_workspace_required";
      } else if (!device.online) {
        item.available = false;
        item.reason = "device_offline";
      }
    }
  }
  if (view !== "extensions") return result;
  const commandNames = new Map<string, number>();
  for (const item of result.filter((x) => x.kind === "skill" && !x.isSet)) {
    const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.name)
      ? item.name
      : "skill-" + item.versionId!.slice(0, 8);
    item.commandName = slug;
    commandNames.set(slug, (commandNames.get(slug) ?? 0) + 1);
  }
  for (const item of result)
    if (item.commandName && (commandNames.get(item.commandName) ?? 0) > 1)
      item.commandName =
        item.source + "-" + item.id.slice(0, 8) + ":" + item.commandName;
  return result;
}
