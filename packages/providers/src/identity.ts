import { getIdentityHeaders, type ClientIdentity } from "@earendil-works/pi-ai";
import type { Connection } from "./index.ts";

// Stable product identity for both Pi and direct HTTP requests. Never use
// a self-hosted server URL, a workspace, or an account identifier here.
const attribution = { name: "Runoza", url: "https://runoza.app" };
export function providerIdentity(baseUrl: string): ClientIdentity {
  const host = new URL(baseUrl).hostname;
  return {
    userAgent: { custom: "Runoza (+https://runoza.app)" },
    attribution: [
      "openrouter.ai",
      "integrate.api.nvidia.com",
      "opencode.ai",
    ].includes(host)
      ? attribution
      : null,
  };
}
export function providerHeaders(c: Connection) {
  return {
    ...getIdentityHeaders(
      { provider: c.kind, baseUrl: c.base_url },
      providerIdentity(c.base_url),
    ),
    ...(c.key ? { authorization: "Bearer " + c.key } : {}),
  };
}
