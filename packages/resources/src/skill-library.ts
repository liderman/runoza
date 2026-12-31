import { sql, type Database } from "@runoza/db";
import { fail, type Identity } from "@runoza/auth";
import {
  localizedSkillDescription,
  skillCategory,
  skillCategories,
  uuid,
  type SkillPublication,
} from "@runoza/contracts";
import {
  extensionCatalog,
  type CatalogExtension,
} from "./extension-catalog.ts";

type Actor = Pick<Identity, "id" | "organization_id">;
type Context = { projectId?: string | null; conversationId?: string | null };
export async function skillLibrary(
  db: Database,
  u: Actor,
  scope: Context = {},
) {
  return (
    await extensionCatalog(
      db,
      u,
      scope.projectId,
      scope.conversationId,
      "library",
    )
  ).filter((s) => s.kind === "skill");
}

async function event(db: Database, u: Actor, action: string, target: string) {
  await sql`INSERT INTO audit_events(organization_id,actor_id,event,target_id) VALUES (${u.organization_id},${u.id},${action},${target})`.execute(
    db,
  );
}
export async function assertSkillPublicationAccess(db: Database, u: Actor) {
  if (
    !(
      await sql`SELECT 1 FROM feature_flags f JOIN memberships m ON m.organization_id=f.organization_id JOIN users u ON u.id=m.user_id WHERE u.id=${u.id}::uuid AND NOT u.disabled AND f.organization_id=${u.organization_id}::uuid AND f.flags->>'skills'='true' FOR SHARE`.execute(
        db,
      )
    ).rows.length
  )
    fail(403, "SKILLS_DISABLED");
}
function valid(value: string, n: number) {
  return (
    typeof value === "string" &&
    !!value.trim() &&
    value.length <= n &&
    !value.includes("\0")
  );
}
export function checkPublication(p: SkillPublication) {
  if (
    !valid(p.name, 100) ||
    !valid(p.category, 64) ||
    skillCategory(p.category) !== p.category ||
    !valid(p.description, 4000) ||
    /[\p{Cc}]/u.test(
      p.name + p.description.replace(/[\n\r\t]/g, "") + p.category,
    ) ||
    (p.members === undefined) === (p.content === undefined)
  )
    fail(400, "SKILL_PUBLICATION_INVALID");
  if (p.content !== undefined && !valid(p.content, 32000))
    fail(400, "SKILL_PUBLICATION_INVALID");
  if (
    p.members !== undefined &&
    (!Array.isArray(p.members) ||
      !p.members.length ||
      p.members.length > 256 ||
      new Set(p.members).size !== p.members.length ||
      p.members.some((m) => !new RegExp(uuid.pattern).test(m)))
  )
    fail(400, "SKILL_MEMBERS_INVALID");
}
export async function publishSkill(
  db: Database,
  u: Actor,
  p: SkillPublication,
) {
  checkPublication(p);
  await assertSkillPublicationAccess(db, u);
  if (p.members) {
    const members = (
      await sql`SELECT id FROM skills WHERE active AND NOT is_set AND organization_id=${u.organization_id}::uuid AND visibility='organization' AND id IN (${sql.join(p.members.map((m) => sql`${m}::uuid`))}) FOR SHARE`.execute(
        db,
      )
    ).rows;
    if (members.length !== p.members.length) fail(400, "SKILL_MEMBERS_INVALID");
  }
  const { id } = (
    await sql<{
      id: string;
    }>`INSERT INTO skills(organization_id,owner_id,visibility,is_set,name,description,category)
 VALUES(${u.organization_id}::uuid,${u.id}::uuid,'organization',${!!p.members},${p.name.trim()},${p.description.trim()},${p.category.trim()}) RETURNING id`.execute(
      db,
    )
  ).rows[0]!;
  if (p.members) {
    await sql`INSERT INTO skill_members(set_id,skill_id) VALUES ${sql.join(p.members.map((m) => sql`(${id}::uuid,${m}::uuid)`))}`.execute(
      db,
    );
    await event(db, u, "skill.set.published", id);
    return { id, isSet: true };
  }
  const v = (
    await sql<{
      id: string;
    }>`INSERT INTO skill_versions(skill_id,version,content) VALUES (${id}::uuid,1,${p.content}) RETURNING id`.execute(
      db,
    )
  ).rows[0]!;
  await event(db, u, "skill.published", id);
  return { id, isSet: false, versionId: v.id };
}

export type LibraryPreference = {
  action: "like" | "install" | "defaults";
  enabled: boolean | null;
  pinned?: boolean;
};
export async function setSkillPreference(
  db: Database,
  u: Actor,
  id: string,
  p: LibraryPreference,
  scope: Context = {},
) {
  if (p.action !== "defaults") await assertSkillPublicationAccess(db, u);
  const item = (await skillLibrary(db, u, scope)).find((x) => x.id === id);
  if (!item) fail(404, "NOT_FOUND");
  if (item.visibility !== "organization" && p.action !== "install")
    fail(400, "EXTENSION_SCOPE_INVALID");
  const pinned =
    p.pinned ?? (p.enabled && p.action === "install" ? item.pinned : false);
  if (pinned && (!p.enabled || item.manifest?.manualOnly === true))
    fail(400, "SKILL_MANUAL_ONLY_PIN");
  if (p.action === "like") {
    if (p.enabled)
      await sql`INSERT INTO skill_likes(skill_id,user_id) VALUES (${id}::uuid,${u.id}::uuid) ON CONFLICT DO NOTHING`.execute(
        db,
      );
    else
      await sql`DELETE FROM skill_likes WHERE skill_id=${id}::uuid AND user_id=${u.id}::uuid`.execute(
        db,
      );
    return;
  }
  if (p.action === "defaults") {
    if (
      !(
        await sql`SELECT 1 FROM users u JOIN memberships m ON m.user_id=u.id WHERE u.id=${u.id}::uuid AND m.organization_id=${u.organization_id}::uuid AND NOT u.disabled AND u.system_admin FOR SHARE`.execute(
          db,
        )
      ).rows.length
    )
      fail(403, "FORBIDDEN");
    await sql`UPDATE skills SET default_enabled=${p.enabled},default_pinned=${pinned} WHERE id=${id}::uuid AND organization_id=${u.organization_id}::uuid`.execute(
      db,
    );
  } else {
    if (!item.available && p.enabled) fail(403, "SKILL_UNAVAILABLE");
    if (p.enabled === null)
      await sql`DELETE FROM extension_bindings WHERE organization_id=${u.organization_id}::uuid AND scope='user' AND scope_key=${u.id} AND kind='skill' AND resource_id=${id}::uuid`.execute(
        db,
      );
    else
      await sql`INSERT INTO extension_bindings(organization_id,kind,resource_id,scope,scope_key,enabled,pinned,actor_id)
 VALUES(${u.organization_id}::uuid,'skill',${id}::uuid,'user',${u.id},${p.enabled},${pinned},${u.id}::uuid)
 ON CONFLICT(organization_id,kind,resource_id,scope,scope_key) DO UPDATE SET enabled=excluded.enabled,pinned=excluded.pinned,updated_at=now()`.execute(
        db,
      );
  }
  await event(db, u, "skill." + p.action + ".changed", id);
  return item;
}
export function deferredSkill(x: CatalogExtension) {
  return {
    id: x.versionId!,
    skillId: x.id,
    name: x.name,
    description: x.description,
    version: x.version,
    manifest: x.manifest,
    pinned: x.pinned,
  };
}
export function searchableSkills(
  items: CatalogExtension[],
  query: string,
  offset = 0,
) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const names = new Map(items.map((s) => [s.id, s.name]));
  const sorted = items
    .filter((s) => s.available && s.manifest?.manualOnly !== true)
    .map((s) => {
      // Legacy device skills have display names and a canonical builtin ID.
      // Localized terms only affect ranking. Return the original description.
      const lookup =
        s.source === "builtin" && s.id.startsWith("builtin:")
          ? { ...s, name: s.id.slice("builtin:".length) }
          : s;
      const text = [
        s.name,
        s.description,
        localizedSkillDescription(lookup, "ru"),
        s.category,
        skillCategories[skillCategory(s.category)],
        s.author,
        ...(s.members ?? []).map((id) => names.get(id)),
      ]
        .join(" ")
        .toLowerCase();
      return {
        s,
        score: words.reduce(
          (n, w) =>
            n +
            Number(text.includes(w)) +
            Number(s.name.toLowerCase().includes(w)),
          0,
        ),
      };
    })
    .filter((x) => !words.length || x.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        (b.s.likes ?? 0) - (a.s.likes ?? 0) ||
        a.s.name.localeCompare(b.s.name) ||
        a.s.id.localeCompare(b.s.id),
    );
  return {
    skills: sorted.slice(offset, offset + 20).map(({ s }) => ({
      id: s.id,
      kind: s.isSet ? "set" : "skill",
      name: s.name,
      description: s.description,
      author: s.author,
      category: s.category,
      likes: s.likes,
      source: s.source,
      installed: s.enabled,
      ...(s.isSet
        ? { members: s.members?.length }
        : s.enabled
          ? { versionId: s.versionId, version: s.version }
          : {}),
    })),
    total: sorted.length,
    nextOffset: offset + 20 < sorted.length ? offset + 20 : null,
  };
}
