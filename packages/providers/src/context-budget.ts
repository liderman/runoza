import { createHash } from "node:crypto";
import { getEncoding, type Tiktoken } from "js-tiktoken";
const encoders = new Map<string, Tiktoken>();
export const DEFAULT_CONTEXT_TOKENS = 131072;
export const DEFAULT_OUTPUT_TOKENS = 8192;
const positive = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n > 0;
export function contextLimits(context?: number | null, output?: number | null) {
  const contextTokens = positive(context) ? context : DEFAULT_CONTEXT_TOKENS;
  const outputTokens = positive(output)
    ? output
    : Math.min(DEFAULT_OUTPUT_TOKENS, Math.floor(contextTokens / 4));
  const safetyTokens = Math.max(128, Math.ceil(contextTokens * 0.01));
  return {
    contextTokens,
    outputTokens,
    safetyTokens,
    inputBudget: Math.max(0, contextTokens - outputTokens - safetyTokens),
  };
}
// BPE counts are exact for the selected encoding, not a provider's full wire format.
// Unknown/local model tokenizers use cl100k with a 20% margin; no network requests.
export function countContextTokens(text: string, model: string): number {
  if (!text) return 0;
  const id = model.replace(/^openai\//, "");
  const modern = /^(gpt-(?:4o|4\.1|4\.5|5|6)|chatgpt-4o|o[134](?:-|$))/.test(
    id,
  );
  const known = modern || /^(gpt-4(?:-|$)|gpt-3\.5-turbo)/.test(id);
  const name = modern ? "o200k_base" : "cl100k_base";
  let encoder = encoders.get(name);
  if (!encoder) {
    encoder = getEncoding(name);
    encoders.set(name, encoder);
  }
  // Treat token-looking user text literally; never reject it as a special token.
  const count = encoder.encode(text, [], []).length;
  return known ? count : Math.ceil(count * 1.2);
}
export function contextBudget(
  model: string,
  text: string,
  context?: number | null,
  output?: number | null,
) {
  const limits = contextLimits(context, output);
  const inputTokens = countContextTokens(text, model);
  return {
    ...limits,
    inputTokens,
    fits:
      inputTokens <= limits.inputBudget &&
      limits.outputTokens + limits.safetyTokens < limits.contextTokens,
  };
}

// Cache digests only. Adapters may clone or mutate messages.
const counts = new Map<string, number>();
function piece(model: string, value: unknown) {
  const text = JSON.stringify(value) ?? "null";
  const digest = createHash("sha256")
    .update(model)
    .update("\0")
    .update(text)
    .digest("base64");
  let tokens = counts.get(digest);
  if (tokens === undefined) {
    tokens = countContextTokens(text, model);
    if (counts.size >= 16384) counts.delete(counts.keys().next().value!);
    counts.set(digest, tokens);
  }
  return { digest, tokens };
}
export function messageTokens(model: string, messages: unknown[]) {
  return messages.reduce<number>((n, m) => n + piece(model, m).tokens, 2);
}
// One prefix per conversation. Reusable tokens are an upper estimate.
export function requestMeter(
  model: string,
  context?: number | null,
  output?: number | null,
) {
  let previous: string[] = [];
  const limits = contextLimits(context, output);
  return (body: Record<string, unknown>) => {
    const parts = {
      system: 0,
      tools: 0,
      user: 0,
      assistant: 0,
      results: 0,
      dynamic: 0,
    };
    const keys: string[] = [];
    let common = 0,
      prefix = true;
    function add(category: keyof typeof parts, value: unknown) {
      const { digest, tokens } = piece(model, value);
      if (previous[keys.length] !== digest) prefix = false;
      if (prefix) common += tokens;
      keys.push(digest);
      parts[category] += tokens;
    }
    if (Array.isArray(body.tools)) for (const t of body.tools) add("tools", t);
    const messages = Array.isArray(body.messages) ? body.messages : [];
    for (const [i, m] of messages.entries())
      add(
        m.role === "tool"
          ? "results"
          : m.role === "user"
            ? "user"
            : m.role === "assistant"
              ? "assistant"
              : i === 0 && !String(m.content).startsWith("[Message times")
                ? "system"
                : "dynamic",
        m,
      );
    const tokens = Object.values(parts).reduce((a, b) => a + b, 0);
    // Per-item encodings exclude the outer JSON envelope and separators.
    // Reserve them separately so even a nearly full window stays incremental.
    const overhead =
      piece(model, {
        messages: [],
        tools: Array.isArray(body.tools) ? [] : undefined,
      }).tokens + keys.length;
    const fits =
      limits.inputBudget > 0 && tokens + overhead <= limits.inputBudget;
    previous = keys;
    return {
      fits,
      common,
      estimate: { ...limits, method: "estimated" as const, parts, tokens },
    };
  };
}
