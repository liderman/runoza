import { services, serviceFor } from "./services.ts";
import snapshot from "./models-dev.snapshot.json" with { type: "json" };
type ReferenceModel = {
  name: string;
  description?: string;
  canonicalId?: string;
  modalities?: { input?: string[]; output?: string[] };
  contextLength?: number;
  maxOutputTokens?: number;
  cost?: {
    input?: number;
    output?: number;
    cache_read?: number;
    cache_write?: number;
  };
  efforts?: string[];
  tools: boolean;
  reasoning?: boolean;
};
type ReferenceProvider = {
  name: string;
  api?: string;
  compatible: boolean;
  models: Record<string, ReferenceModel>;
};
const providers: Record<string, ReferenceProvider> = snapshot.providers;
const endpoint = (value: string) => {
  try {
    return new URL(value).href.replace(/\/$/, "");
  } catch {
    return "";
  }
};
export const catalogSnapshot = {
  source: snapshot.source,
  capturedAt: snapshot.capturedAt,
  sha256: snapshot.sha256,
};
export function referenceProviderId(baseUrl: string) {
  const url = endpoint(baseUrl);
  if (!url) return undefined;
  return (
    serviceFor(url)?.id ??
    Object.keys(providers).find((key) => providers[key]?.api === url)
  );
}
type CatalogEntry = { providerId: string; id: string; model: ReferenceModel };
const modelsByCanonicalId = new Map<string, CatalogEntry>();
const canonicalIdByAlias = new Map<string, string | null>();
for (const [providerId, provider] of Object.entries(providers)) {
  for (const [id, model] of Object.entries(provider.models)) {
    const canonicalId = model.canonicalId?.toLowerCase();
    const slug = canonicalId?.split("/").at(-1);
    const alias = id.toLowerCase();
    // Exclude routes that change the model slug, such as :tee or fine-tunes.
    if (!canonicalId || !slug || alias.split("/").at(-1) !== slug) continue;
    for (const key of [canonicalId, alias, slug]) {
      const previous = canonicalIdByAlias.get(key);
      canonicalIdByAlias.set(
        key,
        previous === undefined || previous === canonicalId ? canonicalId : null,
      );
    }
    // Prefer the model publisher's record over a hosting provider's record.
    if (
      !modelsByCanonicalId.has(canonicalId) ||
      providerId === canonicalId.split("/")[0]
    )
      modelsByCanonicalId.set(canonicalId, { providerId, id, model });
  }
}

export function referenceModel(baseUrl: string, id: string) {
  const providerId = referenceProviderId(baseUrl);
  const providerModels = providerId ? providers[providerId]?.models : undefined;
  const exact =
    providerId && providerModels && Object.hasOwn(providerModels, id)
      ? { providerId, id, model: providerModels[id]! }
      : undefined;
  const canonicalId = providerId
    ? undefined
    : canonicalIdByAlias.get(id.toLowerCase());
  const entry =
    exact ?? (canonicalId ? modelsByCanonicalId.get(canonicalId) : undefined);
  if (!entry) return undefined;
  const { model } = entry;
  return {
    ...model,
    providerId: entry.providerId,
    match: exact ? ("provider" as const) : ("model" as const),
    cost: exact ? model.cost : undefined,
    modelBrand:
      model.canonicalId?.split("/")[0] ??
      (entry.providerId === "openrouter"
        ? entry.id.split("/")[0]
        : entry.providerId),
    capturedAt: snapshot.capturedAt,
    source: snapshot.source,
  };
}
export function withCatalogReference<Metadata extends object>(
  baseUrl: string,
  id: string,
  metadata: Metadata,
) {
  const ref = referenceModel(baseUrl, id);
  return {
    ...metadata,
    reference: ref && {
      source: ref.source,
      capturedAt: ref.capturedAt,
      providerId: ref.providerId,
      modelBrand: ref.modelBrand,
      description: ref.description,
      match: ref.match,
      contextLength: ref.match === "model" ? ref.contextLength : undefined,
      maxOutputTokens: ref.match === "model" ? ref.maxOutputTokens : undefined,
      modalities: ref.modalities,
      cost: ref.cost,
      tools: ref.tools,
    },
  };
}
export function providerPresets() {
  const ids = new Set<string>(services.map((p) => p.id));
  const known = services
    .map((p) => ({
      ...p,
      kind:
        p.id === "openrouter"
          ? ("openrouter" as const)
          : ("compatible" as const),
      protocol: "openai-completions" as const,
      certification: p.id === "openrouter" ? "tested" : "compatible-preset",
    }))
    .sort(
      (a, b) =>
        Number(b.id === "openrouter") - Number(a.id === "openrouter") ||
        a.name.localeCompare(b.name),
    );
  const extra = Object.entries(providers)
    .filter(
      ([id, p]) =>
        !ids.has(id) &&
        p.compatible &&
        p.api &&
        !/\$|\{|%7b/i.test(p.api) &&
        !serviceFor(p.api),
    )
    .map(([id, p]) => ({
      id,
      name: p.name,
      baseUrl: p.api!,
      kind: "compatible" as const,
      protocol: "openai-completions" as const,
      certification: "compatible-preset",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return [...known, ...extra];
}
