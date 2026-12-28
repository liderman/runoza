import { z } from "zod";
import { reasoningLevels } from "./models.ts";
export const defaultReviewTokens = 16000;
export const maxReviewTokens = 2147483647;
const effort = z.enum(reasoningLevels).nullable().optional();
export const reviewVerdictSchema = z.strictObject({
  decision: z.enum(["allow", "human", "deny"]),
  risk: z.enum(["low", "medium", "high"]),
  authorization: z.enum(["explicit", "implicit", "unclear"]),
  effects: z.strictObject({
    read: z.boolean(),
    write: z.boolean(),
    execute: z.boolean(),
    network: z.boolean(),
    external: z.boolean(),
  }),
  reason_code: z.enum([
    "authorized_low_risk",
    "unclear_scope",
    "external_effect",
    "sensitive_data",
    "destructive_change",
    "policy_violation",
    "other",
  ]),
});
const { $schema: _dialect, ...verdictSchema } = z.toJSONSchema(
  reviewVerdictSchema,
  { target: "draft-07" },
);
export const reviewJsonSchema = verdictSchema;
export const inspectionVerdictSchema = reviewVerdictSchema.extend({
  scope: z.enum(["action", "workspace_inspection"]),
});
const { $schema: _inspectionDialect, ...inspectionSchema } = z.toJSONSchema(
  inspectionVerdictSchema,
  { target: "draft-07" },
);
export const inspectionJsonSchema = inspectionSchema;
export const permissionSettingsSchema = z.strictObject({
  enabled: z.boolean(),
  providerId: z.uuid().nullable(),
  model: z.string().min(1).max(200).nullable(),
  secondaryProviderId: z.uuid().nullable().optional(),
  reasoning: effort,
  secondaryReasoning: effort,
  secondaryModel: z.string().min(1).max(200).nullable().optional(),
  maxCalls: z.int().nonnegative().default(0),
  timeoutSeconds: z.int().min(5).max(120).default(30),
  outputTokens: z
    .int()
    .min(256)
    .max(maxReviewTokens)
    .default(defaultReviewTokens),
});
export const permissionSettingsJsonSchema = z.toJSONSchema(
  permissionSettingsSchema,
  { target: "draft-07" },
);
export type PermissionSettingsInput = z.infer<typeof permissionSettingsSchema>;

export const trustCapabilities = [
  "read",
  "create",
  "edit",
  "inspect",
  "build",
  "install",
] as const;
export type TrustCapability = (typeof trustCapabilities)[number];
export const defaultProjectTrust: TrustCapability[] = ["create", "edit"];
export type TrustTarget = {
  target: string;
  name: string;
  capabilities: TrustCapability[];
  version: string | null;
};
export type ReviewSummary = {
  scope?: "workspace_inspection";
  risk: "low" | "medium" | "high";
  authorization: "explicit" | "implicit" | "unclear";
  reason: string;
  effects: string[];
  stage: number;
};
