import { providerHeaders } from "./identity.ts";
import type { Connection } from "./index.ts";

type Fields = Record<string, unknown>;
function object(v: unknown): Fields {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Fields) : {};
}
function values(v: unknown) {
  if (!Array.isArray(v)) return;
  const list = v
    .filter(
      (x): x is string => typeof x === "string" && /^[\w.:-]{1,36}$/.test(x),
    )
    .slice(0, 40);
  return list.length ? list : undefined;
}
function integer(v: unknown, limit = 1e8) {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0 && v <= limit
    ? v
    : undefined;
}
function flag(v: unknown) {
  return typeof v === "boolean" ? v : undefined;
}
export function imageMetadata(raw: unknown, extra?: unknown, router = false) {
  const model = object(raw),
    details = object(extra),
    arch = object(model.architecture);
  const native = router && !!extra;
  const input = values(arch.input_modalities) ?? values(model.input_modalities);
  const output =
    values(arch.output_modalities) ?? values(model.output_modalities);
  const info = { ...object(model.model_info), ...(!router ? details : {}) };
  const mode = info.mode ?? model.mode;
  const endpoints = Array.isArray(info.supported_endpoints)
    ? info.supported_endpoints
    : [];
  const route = (name: string) =>
    endpoints.some(
      (p) => typeof p === "string" && p.endsWith("/images/" + name),
    );
  const params = object(
    native ? details.supported_parameters : model.supported_parameters,
  );
  const formats = values(object(params.output_format).values);
  const supported =
    !formats || formats.some((f) => ["png", "jpeg", "webp"].includes(f));
  const refs = object(params.input_references);
  const textOutput = output?.includes("text") ?? false;
  const viaChat =
    !native && output?.includes("image") === true && (router || textOutput);
  const gpt =
    !router &&
    typeof model.id === "string" &&
    /^(?:openai\/)?gpt-image-(?:1|1\.5|1-mini|2)$/.test(model.id);
  const editOnly =
    mode === "image_edit" || mode === "image_editing" || Number(refs.min) > 0;
  const edit =
    flag(info.supports_image_editing) ??
    flag(info.supports_image_edit) ??
    (editOnly ||
      gpt ||
      route("edits") ||
      !!integer(refs.max) ||
      (native
        ? false
        : !!output?.includes("image") && !!input?.includes("image")));
  const generate =
    flag(info.supports_image_generation) ??
    (!editOnly &&
      (native ||
        gpt ||
        mode === "image_generation" ||
        route("generations") ||
        !!output?.includes("image")));
  if (!edit && !generate) return;
  const api = native
    ? ("openrouter" as const)
    : viaChat
      ? ("chat" as const)
      : ("openai" as const);
  return {
    api,
    generate: generate && supported,
    edit: edit && supported,
    chat: textOutput && (viaChat || native),
    textOutput,
    mask:
      api === "openai" &&
      (flag(info.supports_mask) ?? (gpt || params.mask != null)),
    size:
      api !== "chat" &&
      (flag(info.supports_size) ??
        (native
          ? !!params.size
          : mode === "image_generation" || gpt || !!params.size)),
    maxInputs:
      integer(refs.max, 1000) ??
      integer(info.max_input_images, 1000) ??
      (gpt ? 16 : undefined),
    minInputs: integer(refs.min, 1000),
    minEdge: integer(refs.min_edge),
    maxPixels: integer(refs.max_pixels),
    maxEdge: integer(refs.max_edge),
    sizes: values(object(params.size).values),
    resolutions: values(object(params.resolution).values),
    aspectRatios: values(object(params.aspect_ratio).values),
    qualities: values(object(params.quality).values),
    backgrounds: values(object(params.background).values),
    formats,
  };
}

export async function boundedJson(r: Response, max: number): Promise<unknown> {
  if (!r.body || Number(r.headers.get("content-length")) > max) {
    await r.body?.cancel();
    throw Error("Invalid response size");
  }
  const parts: Buffer[] = [];
  let total = 0;
  for await (const part of r.body) {
    total += part.byteLength;
    if (total > max) throw Error("Invalid response size");
    parts.push(Buffer.from(part));
  }
  return JSON.parse(Buffer.concat(parts).toString("utf8"));
}

// LiteLLM's model info may include connection settings. Only normalized
// capability flags leave discovery. A missing optional endpoint is harmless.
export async function extendImageCatalog(
  c: Connection,
  models: unknown[],
  includeExtra = true,
) {
  const router =
    c.kind === "openrouter" || new URL(c.base_url).hostname === "openrouter.ai";
  const more = new Map<string, Fields>();
  if (includeExtra)
    try {
      const response = await fetch(
        c.base_url + (router ? "/images/models" : "/model/info"),
        {
          headers: providerHeaders(c),
          redirect: "error",
          signal: AbortSignal.timeout(6000),
        },
      );
      if (response.ok) {
        const list = object(await boundedJson(response, 6_000_000)).data;
        if (Array.isArray(list))
          for (const item of list.slice(0, 2000)) {
            const row = object(item);
            const id = router ? row.id : row.model_name;
            if (typeof id === "string" && id.length > 0 && id.length <= 200)
              more.set(id, router ? row : object(row.model_info));
          }
      } else await response.body?.cancel();
    } catch {
      /* Older compatible deployments may only expose /models. */
    }
  const entries = new Map<string, Fields>();
  for (const raw of models) {
    const row = object(raw);
    if (typeof row.id === "string" && row.id && row.id.length <= 200)
      entries.set(row.id, row);
  }
  if (router)
    for (const [id, extra] of more)
      if (!entries.has(id)) entries.set(id, extra);
  return [...entries].slice(0, 2000).map(([id, row]) => ({
    row,
    images: imageMetadata(row, more.get(id), router),
  }));
}
