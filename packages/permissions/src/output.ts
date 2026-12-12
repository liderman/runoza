export function reviewOutputParameters(
  kind: string,
  supported: string[] = [],
): Record<string, unknown> {
  const parameters = Array.isArray(supported) ? supported : [];
  const format = parameters.includes("structured_outputs")
    ? {
        type: "json_schema",
        json_schema: {
          name: "runoza_action_review",
          strict: true,
          schema: {
            type: "object",
            properties: {
              decision: { type: "string", enum: ["allow", "deny", "human"] },
              risk: { type: "string", enum: ["low", "medium", "high"] },
              authorization: {
                type: "string",
                enum: ["explicit", "implicit", "unclear"],
              },
              effects: {
                type: "array",
                items: {
                  type: "string",
                  enum: ["read", "write", "execute", "network", "external"],
                },
              },
              reason: { type: "string" },
            },
            required: [
              "decision",
              "risk",
              "authorization",
              "effects",
              "reason",
            ],
            additionalProperties: false,
          },
        },
      }
    : parameters.includes("response_format")
      ? { type: "json_object" }
      : null;
  return {
    ...(format
      ? {
          response_format: format,
          ...(kind === "openrouter"
            ? { provider: { require_parameters: true } }
            : {}),
        }
      : {}),
    ...(parameters.includes("temperature") ? { temperature: 0 } : {}),
  };
}
