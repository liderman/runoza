import { catalogRows, catalogRequest } from "./discovery.ts";
import { manualCatalog } from "./services.ts";
export { manualCatalog };
import { providerHeaders } from "./identity.ts";
import { extendImageCatalog, boundedJson } from "./image-catalog.ts";
import { addMessageTimes } from "./message-times.ts";
export { addMessageTimes };
import {
  managedStream,
  singleGeneration,
  generationError,
  MODEL_REQUEST_TIMEOUT_MS,
  type GenerationControl,
} from "./recovery.ts";
export * from "./recovery.ts";
export * from "./images.ts";
export * from "./compaction.ts";
export {
  contextLimits,
  contextBudget,
  countContextTokens,
  requestMeter,
  messageTokens,
} from "./context-budget.ts";
import { requestMeter } from "./context-budget.ts";
import { startSpan, failure } from "@runoza/telemetry";
import { referenceModel } from "./catalog.ts";
export {
  referenceModel,
  referenceProviderId,
  withCatalogReference,
  providerPresets,
  catalogSnapshot,
} from "./catalog.ts";
import {
  normalizeContext,
  type Model,
  type Message,
} from "@earendil-works/pi-ai";
// Pi exposes SDK errors as text. Only classify known connection failures;
// never send raw provider messages (which can contain request data) to clients.
export function providerFailureCode(message = "") {
  const recoveryCode = generationError(message);
  if (recoveryCode !== "PROVIDER_UNAVAILABLE") return recoveryCode;
  if (message.includes("CONTEXT_LIMIT")) return "CONTEXT_LIMIT";
  return /connection error|connection timed out|request timed out|connect timeout|ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN|UND_ERR_CONNECT_TIMEOUT/i.test(
    message,
  )
    ? "PROVIDER_CONNECTION_FAILED"
    : "PROVIDER_UNAVAILABLE";
}
export class ProviderError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
export interface Connection {
  base_url: string;
  kind: string;
  key: string;
}
type DiscoveredModel = {
  id: string;
  name?: string;
  description?: string;
  context_length?: number;
  supported_parameters?: string[];
  top_provider?: { max_completion_tokens?: number | null };
  max_output_tokens?: number;
  max_completion_tokens?: number;
  reasoning?: {
    supported_efforts?: string[] | null;
    default_effort?: string;
    default_enabled?: boolean;
    mandatory?: boolean;
  };
};
export function validateEndpoint(base: string, kind: string) {
  const u = new URL(base);
  if (
    !["http:", "https:"].includes(u.protocol) ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    /\{|\}|%7b|%7d/i.test(base) ||
    /\/chat\/completions\/?$/.test(u.pathname)
  )
    throw new ProviderError("PROVIDER_URL_INVALID");
  if (
    kind === "openrouter" &&
    u.href.replace(/\/$/, "") !== "https://openrouter.ai/api/v1"
  )
    throw new ProviderError("PROVIDER_URL_INVALID");
  // Private endpoints are intentional and configurable only by system administrators.
  if (
    u.hostname === "169.254.169.254" ||
    u.hostname === "metadata.google.internal"
  )
    throw new ProviderError("PROVIDER_URL_INVALID");
  return u.href.replace(/\/$/, "");
}
export async function discoverCatalog(c: Connection) {
  try {
    if (manualCatalog(c.base_url)) throw new ProviderError("PROVIDER_MANUAL");
    const { url, headers, service } = catalogRequest(c);
    const r = await fetch(url, {
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) {
      await r.body?.cancel();
      throw new ProviderError(
        r.status === 401 || r.status === 403
          ? "PROVIDER_AUTH"
          : r.status === 451
            ? "PROVIDER_REGION"
            : r.status === 429
              ? "PROVIDER_TRANSIENT"
              : "PROVIDER_UNAVAILABLE",
      );
    }
    const rows = catalogRows(c.base_url, await boundedJson(r, 8_000_000));
    if (!rows) throw new ProviderError("PROVIDER_INVALID");
    const models = await extendImageCatalog(
      c,
      rows,
      !service || service.id === "openrouter",
    );
    if (rows.length && !models.length)
      throw new ProviderError("PROVIDER_INVALID");
    return models.map(({ row, images }) => {
      const m = row as DiscoveredModel;
      const reference = referenceModel(c.base_url, m.id);
      return {
        id: m.id,
        images,
        name:
          typeof m.name === "string" && m.name.trim() && m.name !== m.id
            ? m.name.slice(0, 300)
            : (reference?.name ?? m.id),
        description:
          typeof m.description === "string"
            ? m.description.trim().slice(0, 1000) || undefined
            : undefined,
        reference,
        contextLength: m.context_length,
        supportedParameters: Array.isArray(m.supported_parameters)
          ? m.supported_parameters
              .filter((x) => typeof x === "string")
              .slice(0, 100)
          : undefined,
        maxOutputTokens:
          m.top_provider?.max_completion_tokens ??
          m.max_output_tokens ??
          m.max_completion_tokens,
        reasoning: m.reasoning,
      };
    });
  } catch (e) {
    throw e instanceof ProviderError
      ? e
      : new ProviderError("PROVIDER_UNAVAILABLE");
  }
}
export async function discoverModels(c: Connection) {
  return (await discoverCatalog(c)).map((m) => m.id);
}
async function* generateInternal(
  c: Connection,
  modelId: string,
  history: {
    role: "user" | "assistant";
    content: string;
    created_at?: string | Date;
  }[],
  signal: AbortSignal,
  systemPrompt?: string,
  reasoning: Record<string, unknown> = {},
  contextLimit?: number | null,
  contextMessages?: Message[],
  generation?: GenerationControl,
  onEstimate?: (
    estimate: ReturnType<ReturnType<typeof requestMeter>>["estimate"],
  ) => Promise<void>,
) {
  const model: Model<"openai-completions"> = {
    id: modelId,
    name: modelId,
    api: "openai-completions",
    provider: c.kind === "openrouter" ? "openrouter" : "runoza-compatible",
    baseUrl: c.base_url,
    reasoning: false,
    input: contextMessages?.some(
      (message) =>
        message.role === "user" &&
        Array.isArray(message.content) &&
        message.content.some((part) => part.type === "image"),
    )
      ? ["text", "image"]
      : ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: contextLimit ?? 131072,
    maxTokens:
      typeof reasoning.max_tokens === "number" ? reasoning.max_tokens : 0,
    compat: { supportsStore: false, maxTokensField: "max_tokens" },
  };
  const usage = {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    totalTokens: 0,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
  };
  const messages: Message[] =
    contextMessages ??
    history.map((m) =>
      m.role === "user"
        ? {
            role: "user",
            content: m.content,
            timestamp: m.created_at
              ? new Date(m.created_at).getTime()
              : Date.now(),
          }
        : {
            role: "assistant",
            content: [{ type: "text", text: m.content }],
            api: model.api,
            provider: model.provider,
            model: model.id,
            usage,
            stopReason: "stop",
            timestamp: m.created_at
              ? new Date(m.created_at).getTime()
              : Date.now(),
          },
    );
  const meter = requestMeter(
    modelId,
    contextLimit,
    Number(reasoning.max_tokens) || undefined,
  );
  let done = false;
  for await (const e of managedStream(
    model,
    normalizeContext({ messages, systemPrompt }),
    {
      onPayload: async (payload) => {
        const body = { ...(payload as Record<string, unknown>), ...reasoning };
        if (contextMessages) addMessageTimes(body, messages);
        // pi supplies its own fallback even when no catalog limit is known.
        if (reasoning.max_tokens === undefined) delete body.max_tokens;
        delete body.max_completion_tokens;
        if (contextLimit || onEstimate) {
          const { fits, estimate } = meter(body);
          if (contextLimit && !fits) throw new ProviderError("CONTEXT_LIMIT");
          await onEstimate?.(estimate);
        }
        return body;
      },
      apiKey: c.key || "local-no-key",
      maxTokens:
        typeof reasoning.max_tokens === "number" ? reasoning.max_tokens : 0,
      timeoutMs: MODEL_REQUEST_TIMEOUT_MS,
      signal,
    },
    generation,
  )) {
    if (e.type === "thinking_delta")
      yield { type: "thinking" as const, text: e.delta };
    if (e.type === "text_delta")
      yield { type: "delta" as const, text: e.delta };
    if (e.type === "error")
      throw new ProviderError(
        signal.aborted
          ? "RUN_CANCELLED"
          : providerFailureCode(e.error.errorMessage),
      );
    if (e.type === "done") {
      done = true;
      yield {
        type: "done" as const,
        usage:
          e.message.usage.totalTokens > 0
            ? {
                input: e.message.usage.input,
                output: e.message.usage.output,
                totalTokens: e.message.usage.totalTokens,
                ...(onEstimate
                  ? {
                      reported: true,
                      lastInputTokens:
                        e.message.usage.input +
                        e.message.usage.cacheRead +
                        e.message.usage.cacheWrite,
                      cacheRead: e.message.usage.cacheRead || undefined,
                      cacheWrite: e.message.usage.cacheWrite || undefined,
                    }
                  : {}),
              }
            : null,
        reason: e.reason,
      };
    }
  }
  if (!done) throw new ProviderError("STREAM_INTERRUPTED");
}

export async function* generate(...args: Parameters<typeof generateInternal>) {
  const span = startSpan("model.generate", {
    "runoza.provider_kind": args[0].kind,
    "runoza.model": args[1],
  });
  try {
    yield* generateInternal(...args);
  } catch (error) {
    failure(
      error instanceof ProviderError ? error.code : "PROVIDER_UNAVAILABLE",
      span,
    );
    throw error;
  } finally {
    span.end();
  }
}

// Explicit, billable administrator action. No history, tools or automatic
// retries. Never return provider text, headers or debugging bodies to the UI.
export async function testChatReply(connection: Connection, model: string) {
  const signal = AbortSignal.timeout(45_000);
  let status = 0;
  let received = false;
  try {
    for await (const event of generate(
      connection,
      model,
      [{ role: "user", content: "Reply with OK." }],
      signal,
      undefined,
      { max_tokens: 256 },
      undefined,
      undefined,
      {
        ...singleGeneration(signal),
        onHttpStatus(value) {
          status = value;
        },
      },
    )) {
      if (event.type === "delta" && event.text.trim()) received = true;
    }
  } catch (e) {
    if (signal.aborted) throw new ProviderError("PROVIDER_CONNECTION_FAILED");
    const code =
      status === 401 || status === 403
        ? "PROVIDER_AUTH"
        : status === 451
          ? "PROVIDER_REGION"
          : status === 429
            ? "PROVIDER_TRANSIENT"
            : status === 402
              ? "PROVIDER_CREDIT"
              : [400, 404, 422].includes(status)
                ? "PROVIDER_MODEL_REJECTED"
                : undefined;
    if (code) throw new ProviderError(code);
    throw e;
  }
  if (!received) throw new ProviderError("PROVIDER_NO_TEXT");
}

export { microcompact, type SavedResult } from "./microcompaction.ts";
export * from "./search.ts";

export const MAX_AUDIO_BYTES = 16 * 1024 * 1024;
export async function transcribeAudio(
  connection: Connection,
  model: string,
  audio: Blob,
  signal: AbortSignal,
) {
  if (!audio.size || audio.size > MAX_AUDIO_BYTES)
    throw new ProviderError("TRANSCRIPTION_FAILED");
  const format = audio.type === "audio/mpeg" ? "mp3" : audio.type.split("/")[1];
  const body = new FormData();
  body.set("model", model);
  body.set("response_format", "json");
  body.set("file", audio, "dictation." + (format === "mp4" ? "m4a" : format));
  const result = await fetch(
    validateEndpoint(connection.base_url, connection.kind) +
      "/audio/transcriptions",
    {
      method: "POST",
      headers: providerHeaders(connection),
      body,
      redirect: "error",
      signal,
    },
  );
  if (!result.ok) {
    await result.body?.cancel();
    throw new ProviderError("TRANSCRIPTION_FAILED");
  }
  const value = await boundedJson(result, 1024 * 1024);
  if (
    !value ||
    typeof value !== "object" ||
    !("text" in value) ||
    typeof value.text !== "string"
  )
    throw new ProviderError("TRANSCRIPTION_FAILED");
  return value.text.trim();
}
