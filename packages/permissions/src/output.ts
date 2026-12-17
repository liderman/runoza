import {
  reviewJsonSchema as schema,
  inspectionJsonSchema,
  modelDetails,
  reasoningPayload,
  type ModelMetadata,
  type ModelOverride,
} from "@runoza/contracts";
export function reviewOutputParameters(
  kind: string,
  supported: string[] = [],
  inspection = false,
): Record<string, unknown> {
  return {
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "runoza_action_review",
        strict: true,
        schema: inspection ? inspectionJsonSchema : schema,
      },
    },
    ...(kind === "openrouter"
      ? { provider: { require_parameters: true } }
      : {}),
    ...(Array.isArray(supported) && supported.includes("temperature")
      ? { temperature: 0 }
      : {}),
  };
}
export function reviewParameters(
  p: { kind: string; metadata: ModelMetadata; overrides: ModelOverride },
  model: string,
  level: string | null | undefined,
  limit: number,
  inspection = false,
) {
  const profile = modelDetails(
    model,
    p.kind,
    p.metadata,
    p.overrides,
  ).reasoning;
  // Local Qwen endpoints often provide only model IDs. Use greedy decoding
  // for the structured reviewer, never overriding explicit capability lists
  // or changing sampling for agent responses or reasoning-enabled reviews.
  const parameters =
    p.metadata.supportedParameters ??
    (p.kind === "compatible" &&
    /(?:^|\/)qwen(?:\d|[-_.]|$)/i.test(model) &&
    (!level || level === "none") &&
    (!profile?.defaultLevel || profile.defaultLevel === "none")
      ? ["temperature"]
      : undefined);
  return {
    ...reviewOutputParameters(p.kind, parameters, inspection),
    ...(level ? reasoningPayload(profile, level, limit) : {}),
    max_tokens: limit,
  };
}
