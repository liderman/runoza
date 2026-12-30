import type { Connection } from "./index.ts";
import { providerHeaders } from "./identity.ts";
import { serviceFor } from "./services.ts";

// Alternate catalog paths are always on the configured origin. Never move an
// administrator's credential to a different host, even for a known service.
export function catalogRequest(c: Connection) {
  const service = serviceFor(c.base_url);
  const headers = new Headers(providerHeaders(c));
  let url = c.base_url + "/models";
  switch (service?.id) {
    case "google":
      url = new URL("/v1beta/models?pageSize=1000", c.base_url).href;
      headers.delete("authorization");
      if (c.key) headers.set("x-goog-api-key", c.key);
      break;
    case "cloudflare-workers-ai":
      url = c.base_url.replace(
        /\/v1$/,
        "/models/search?task=Text%20Generation",
      );
      break;
    case "cohere":
      url = new URL("/v1/models?endpoint=chat&page_size=1000", c.base_url).href;
      break;
    case "anthropic":
      url += "?limit=1000";
      headers.set("anthropic-version", "2023-06-01");
      break;
    case "mistral":
      url = new URL("/v1/models", c.base_url).href;
      break;
  }
  return { url, headers, service };
}

type Row = Record<string, unknown>;
const record = (v: unknown): v is Row =>
  typeof v === "object" && !!v && !Array.isArray(v);
export function catalogRows(
  base: string,
  value: unknown,
): unknown[] | undefined {
  const id = serviceFor(base)?.id;
  if (Array.isArray(value)) return value;
  if (!record(value)) return;
  if (Array.isArray(value.data)) {
    if (id === "anthropic")
      return value.data
        .filter(record)
        .map((row) => ({ ...row, name: row.display_name }));
    return value.data;
  }
  if (id === "cloudflare-workers-ai" && Array.isArray(value.result))
    return value.result
      .filter(record)
      .map((row) => ({ id: row.name, description: row.description }));
  if (!Array.isArray(value.models)) return;
  if (id === "cohere")
    return value.models
      .filter(record)
      .filter((row) => !row.is_deprecated)
      .map((row) => ({ id: row.name, context_length: row.context_length }));
  if (id === "google")
    return value.models
      .filter(record)
      .filter(
        (row) =>
          typeof row.name === "string" &&
          (!Array.isArray(row.supportedGenerationMethods) ||
            row.supportedGenerationMethods.includes("generateContent")),
      )
      .map((row) => ({
        id: (row.name as string).replace(/^models\//, ""),
        name: row.displayName,
        description: row.description,
        context_length: row.inputTokenLimit,
        max_output_tokens: row.outputTokenLimit,
      }));
}
