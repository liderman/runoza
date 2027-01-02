import { z } from "zod";
const endpoint = z
  .object({ id: z.uuid(), url: z.string().url().max(2048) })
  .strict();
const model = endpoint.extend({
  model: z.string().trim().min(1).max(256),
  promptJson: z.boolean().optional(),
  disableThinking: z.boolean().optional(),
  maxOutput: z.int().min(128).max(8192).optional(),
});
export const memorySettingsSchema = z
  .object({
    extract: model.optional(),
    summary: model.optional(),
    embedding: model.optional(),
    rerank: model.optional(),
    internalOnly: z.boolean().optional(),
    internal: z.array(endpoint).max(100).optional(),
    concurrency: z.int().min(1).max(12).optional(),
    daily: z.int().min(0).max(1000000).optional(),
    perUser: z.int().min(0).max(1000000).optional(),
    embeddingSize: z.int().min(1).max(128).optional(),
    backgroundTimeoutSec: z.int().min(5).max(90).optional(),
    rankTimeoutMs: z.int().min(100).max(30000).optional(),
    queryTimeoutMs: z.int().min(100).max(30000).optional(),
    rankGroup: z.int().min(1).max(32).optional(),
    candidates: z.int().min(1).max(32).optional(),
    batchSize: z.int().min(0).max(100).optional(),
    batchWait: z.int().min(1).max(1440).optional(),
    timezone: z.string().max(100).optional(),
    start: z.int().min(0).max(23).optional(),
    end: z.int().min(0).max(23).optional(),
    days: z.array(z.int().min(0).max(6)).max(7).optional(),
    paused: z.boolean().optional(),
  })
  .strict();
export type MemoryConfig = z.infer<typeof memorySettingsSchema>;
export type MemoryModel = NonNullable<MemoryConfig["extract"]>;
export const memoryInputSchema = z
  .object({
    id: z.uuid().optional(),
    text: z.string().max(4000).optional(),
    kind: z.string().max(24).optional(),
    topic: z.string().max(180).optional(),
    pinned: z.boolean().optional(),
    version: z.int().positive().optional(),
    message_id: z.uuid().optional(),
    evidence_id: z.uuid().optional(),
    event_at: z.string().max(50).optional(),
    status: z.enum(["active", "review", "superseded"]).optional(),
    conversation_id: z.uuid().optional(),
    project_id: z.uuid().optional(),
    author_id: z.uuid().optional(),
    source_type: z.string().max(20).optional(),
    period: z.string().max(20).optional(),
    time_field: z.string().max(20).optional(),
    timezone: z.string().max(100).optional(),
    as_of: z.string().max(50).optional(),
    from: z.string().max(50).optional(),
    to: z.string().max(50).optional(),
    query: z.string().max(500).optional(),
    purpose: z.string().max(500).optional(),
    mode: z.enum(["recent", "search"]).optional(),
    cursor: z.int().min(0).optional(),
    limit: z.int().positive().max(50).optional(),
  })
  .strict();
const portableVersion = z.object({
  version: z.int().min(1),
  text: z.string().min(1).max(4000),
  kind: z.string().max(24),
  topic: z.string().max(180),
  pinned: z.boolean(),
  status: z.enum(["active", "review", "superseded"]),
  created_at: z.iso.datetime({ offset: true }),
  updated_at: z.iso.datetime({ offset: true }),
  event_at: z.iso.datetime({ offset: true }).nullish(),
  confirmed_at: z.iso.datetime({ offset: true }).nullish(),
});
export const portableMemory = portableVersion.extend({
  id: z.uuid(),
  target_id: z.uuid().nullish(),
  target_version: z.int().positive().nullish(),
  operation: z.enum(["ADD", "UPDATE", "SUPERSEDE", "REVIEW"]).optional(),
  versions: z.array(portableVersion).max(500),
});
export type PortableMemory = z.infer<typeof portableMemory>;
export const memoryCommandSchema = z
  .object({
    action: z.enum([
      "list",
      "read",
      "source",
      "save",
      "update",
      "accept",
      "reject",
      "forget",
      "preferences",
      "export",
      "import",
      "preview",
      "clear",
      "history",
    ]),
    input: memoryInputSchema.optional(),
    enabled: z.boolean().optional(),
    collect: z.boolean().optional(),
    preferences: z.boolean().optional(),
    items: z
      .array(z.union([portableMemory, memoryInputSchema]))
      .max(500)
      .optional(),
    confirm: z.boolean().optional(),
  })
  .strict();
