export const imageApis = ["openai", "openrouter", "chat"] as const;
export type ImageApi = (typeof imageApis)[number];
export interface ImageOverride {
  api?: ImageApi;
  generate?: boolean;
  edit?: boolean;
  /** The provider can receive a separate mask through its API. */
  mask?: boolean;
  /** Run setting selected for this editor, independent of API support. */
  useMasks?: boolean;
  size?: boolean;
  maxInputs?: number;
  chat?: boolean;
}
export interface ImageMetadata extends Omit<ImageOverride, "useMasks"> {
  minInputs?: number;
  resolutions?: string[];
  aspectRatios?: string[];
  qualities?: string[];
  backgrounds?: string[];
  formats?: string[];
  textOutput?: boolean;
  minEdge?: number;
  maxPixels?: number;
  maxEdge?: number;
  sizes?: string[];
}
export function imageProfile(
  kind: string,
  metadata: ImageMetadata = {},
  override: ImageOverride = {},
) {
  const api =
    override.api ??
    metadata.api ??
    (kind === "openrouter" ? "openrouter" : "openai");
  const generate = override.generate ?? metadata.generate ?? false;
  const minInputs = Math.max(metadata.minInputs ?? 1, 1);
  const maxInputs = Math.min(
    16,
    override.maxInputs ?? metadata.maxInputs ?? minInputs,
  );
  const edit =
    (override.edit ?? metadata.edit ?? false) && maxInputs >= minInputs;
  return {
    ...metadata,
    api,
    generate,
    edit,
    useMasks: edit && override.useMasks === true,
    minInputs,
    maxInputs,
    mask: edit && api === "openai" && (override.mask ?? metadata.mask ?? false),
    size: api !== "chat" && (override.size ?? metadata.size ?? false),
    chat: override.chat ?? metadata.chat ?? !(generate || edit),
  };
}
export type ImageProfile = ReturnType<typeof imageProfile>;
