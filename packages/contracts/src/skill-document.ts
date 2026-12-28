import { parse } from "yaml";
export function parseSkillDocument(text: string) {
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/.exec(
    text,
  );
  if (!match || new TextEncoder().encode(text).length > 128000)
    throw Error("SKILL_MANIFEST_INVALID");
  const meta = parse(match[1]!, {
    maxAliasCount: 20,
    uniqueKeys: true,
  }) as Record<string, unknown>;
  if (
    !meta ||
    typeof meta !== "object" ||
    Array.isArray(meta) ||
    typeof meta.name !== "string" ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(meta.name) ||
    meta.name.length > 64 ||
    typeof meta.description !== "string" ||
    !match[2]!.trim() ||
    text.includes("\0") ||
    !meta.description.trim() ||
    meta.description.length > 1024
  )
    throw Error("SKILL_MANIFEST_INVALID");
  const metadata: Record<string, string> = Object.create(null);
  if (meta.metadata !== undefined) {
    if (
      !meta.metadata ||
      typeof meta.metadata !== "object" ||
      Array.isArray(meta.metadata)
    )
      throw Error("SKILL_MANIFEST_INVALID");
    for (const [k, v] of Object.entries(meta.metadata)) {
      if (!k.trim() || !["string", "number", "boolean"].includes(typeof v))
        throw Error("SKILL_MANIFEST_INVALID");
      metadata[k] = String(v);
    }
  }
  for (const key of [
    "license",
    "compatibility",
    "author",
    "category",
    "argument-hint",
  ]) {
    if (meta[key] !== undefined && typeof meta[key] !== "string")
      throw Error("SKILL_MANIFEST_INVALID");
  }
  if (typeof meta.compatibility === "string" && meta.compatibility.length > 500)
    throw Error("SKILL_MANIFEST_INVALID");
  for (const key of ["disable-model-invocation", "user-invocable"])
    if (meta[key] !== undefined && typeof meta[key] !== "boolean")
      throw Error("SKILL_MANIFEST_INVALID");
  const value = meta["allowed-tools"];
  const allowedTools =
    value === undefined
      ? []
      : typeof value === "string"
        ? value.split(/[\s,]+/).filter(Boolean)
        : value;
  if (
    !Array.isArray(allowedTools) ||
    allowedTools.length > 128 ||
    allowedTools.some(
      (t) => typeof t !== "string" || !t.trim() || t.length > 256,
    )
  )
    throw Error("SKILL_MANIFEST_INVALID");
  const unsupported = ["hooks", "context", "agent"].filter(
    (key) => meta[key] !== undefined,
  );
  const parsed = {
    name: meta.name,
    description: meta.description,
    content: match[2]!,
    manifest: {
      format: "agent-skills",
      ...(Object.keys(metadata).length ? { metadata } : {}),
      category:
        typeof meta.category === "string"
          ? meta.category.trim().slice(0, 64)
          : (metadata.category?.trim().slice(0, 64) ?? ""),
      author:
        typeof meta.author === "string"
          ? meta.author.trim().slice(0, 100)
          : (metadata.author?.trim().slice(0, 100) ?? ""),
      name: meta.name,
      description: meta.description,
      license: typeof meta.license === "string" ? meta.license : null,
      compatibility:
        typeof meta.compatibility === "string" ? meta.compatibility : null,
      manualOnly: meta["disable-model-invocation"] === true,
      userInvocable: meta["user-invocable"] !== false,
      argumentHint:
        typeof meta["argument-hint"] === "string" ? meta["argument-hint"] : "",
      allowedTools: [...new Set<string>(allowedTools)],
      unsupported,
    },
  };
  const serialized = JSON.stringify(parsed.manifest);
  if (
    serialized.includes("\\u0000") ||
    new TextEncoder().encode(serialized).length > 128000
  )
    throw Error("SKILL_MANIFEST_INVALID");
  return parsed;
}
export type SkillDocument = ReturnType<typeof parseSkillDocument>;
