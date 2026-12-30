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
  const output = reviewOutputParameters(p.kind, parameters, inspection);
  // A compatible chat endpoint need not implement constrained decoding.
  // Some accept response_format yet never finish the reasoning channel.
  if (
    p.kind === "compatible" &&
    !p.metadata.supportedParameters?.some(
      (name) => name === "structured_outputs" || name === "response_format",
    )
  )
    delete output.response_format;
  return {
    ...output,
    ...(level ? reasoningPayload(profile, level, limit) : {}),
    max_tokens: limit,
  };
}

// The same closed schema is enforced by parseReview in both transports.
// Keep diagnostics and live reviews on exactly the same wire contract.
export function reviewPrompt(
  prompt: string,
  parameters: Record<string, unknown>,
  inspection = false,
) {
  if (parameters.response_format) return prompt;
  return (
    prompt +
    "\nAssess the action briefly. Output one bare JSON object, without markdown fences, comments or explanations. Use exactly the required keys and enum values from this schema:\n" +
    JSON.stringify(inspection ? inspectionJsonSchema : schema) +
    "\nStart with { and end with }. Include decision, risk, authorization, effects (read, write, execute, network, external), reason_code" +
    (inspection ? " and scope." : ".")
  );
}
