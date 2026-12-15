import {
  reviewJsonSchema as schema,
  modelDetails,
  reasoningPayload,
  type ModelMetadata,
  type ModelOverride,
} from "@runoza/contracts";
export function reviewOutputParameters(
  kind: string,
  supported: string[] = [],
): Record<string, unknown> {
  return {
    response_format: {
      type: "json_schema",
      json_schema: { name: "runoza_action_review", strict: true, schema },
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
) {
  const profile = modelDetails(
    model,
    p.kind,
    p.metadata,
    p.overrides,
  ).reasoning;
  return {
    ...reviewOutputParameters(p.kind, p.metadata.supportedParameters),
    ...(level ? reasoningPayload(profile, level, limit) : {}),
    max_tokens: limit,
  };
}
