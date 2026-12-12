import { z } from "zod";
export const permissionSettingsSchema = z.strictObject({
  enabled: z.boolean(),
  providerId: z.uuid().nullable(),
  model: z.string().min(1).max(200).nullable(),
  secondaryProviderId: z.uuid().nullable().optional(),
  reviewerJson: z.boolean().optional(),
  secondaryModel: z.string().min(1).max(200).nullable().optional(),
  maxCalls: z.int().nonnegative().default(0),
  timeoutSeconds: z.int().min(5).max(120).default(30),
  outputTokens: z.int().min(256).max(8192).default(1024),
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
export type TrustTarget = {
  target: string;
  name: string;
  capabilities: TrustCapability[];
  version: string | null;
};
export type ReviewSummary = {
  risk: "low" | "medium" | "high";
  authorization: "explicit" | "implicit" | "unclear";
  reason: string;
  effects: string[];
  stage: number;
};
