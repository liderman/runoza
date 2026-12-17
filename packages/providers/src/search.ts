import { isIP } from "node:net";

export type SearchHit = {
  title: string;
  url: string;
  publishedDate?: string;
  excerpt: string;
};
type Driver = {
  name: string;
  search(
    key: string,
    query: string,
    count: number,
    signal: AbortSignal,
  ): Promise<SearchHit[]>;
  read(
    key: string,
    url: string,
    signal: AbortSignal,
    pageChars?: number,
  ): Promise<SearchHit>;
};
export class SearchError extends Error {}
function clean(value: unknown, limit: number) {
  return typeof value === "string"
    ? value
        .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e]/gu, "")
        .trim()
        .slice(0, limit)
    : "";
}
function publicLink(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return;
  try {
    const u = new URL(value);
    if (
      !["https:", "http:"].includes(u.protocol) ||
      u.username ||
      u.password ||
      u.port ||
      isIP(u.hostname) ||
      !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) ||
      /\.(?:localhost|local|internal|home|lan|test|invalid)$/i.test(u.hostname)
    )
      return;
    for (const k of u.searchParams.keys())
      if (/(?:token|secret|signature|api.?key|password)/i.test(k)) return;
    return u.href;
  } catch {
    return;
  }
}
async function exaRequest(
  path: "search" | "contents",
  body: object,
  key: string,
  signal: AbortSignal,
  pageChars = 12000,
) {
  const timeout = AbortSignal.timeout(18000);
  try {
    const response = await fetch("https://api.exa.ai/" + path, {
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json", "x-api-key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, timeout]),
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new SearchError(
        (
          {
            401: "SEARCH_KEY_INVALID",
            403: "SEARCH_KEY_INVALID",
            402: "SEARCH_QUOTA",
            429: "SEARCH_RATE_LIMITED",
          } as Record<number, string>
        )[response.status] ?? "SEARCH_UNAVAILABLE",
      );
    }
    const reader = response.body.getReader(),
      chunks: Buffer[] = [];
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 1_000_000) {
        await reader.cancel();
        throw new SearchError("SEARCH_RESPONSE_TOO_LARGE");
      }
      chunks.push(Buffer.from(value));
    }
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!Array.isArray(data?.results))
      throw new SearchError("SEARCH_INVALID_RESPONSE");
    const hits: SearchHit[] = [];
    for (const raw of data.results) {
      const url = publicLink(raw?.url);
      if (!url || hits.some((h) => h.url === url)) continue;
      const date = clean(raw.publishedDate, 32);
      const highlights = Array.isArray(raw.highlights)
        ? raw.highlights.filter((x: unknown) => typeof x === "string").join(" ")
        : "";
      const hit = {
        url,
        title: clean(raw.title, 250) || new URL(url).hostname,
        ...(/^\d{4}-\d\d-\d\d/.test(date)
          ? { publishedDate: date.slice(0, 10) }
          : {}),
        excerpt:
          path === "contents"
            ? clean(raw.text, pageChars)
            : clean(highlights || raw.text, 850),
      };
      if (!JSON.stringify(hit).includes(key)) hits.push(hit);
    }
    return hits;
  } catch (e) {
    signal.throwIfAborted();
    if (e instanceof SearchError) throw e;
    throw new SearchError(
      timeout.aborted ? "SEARCH_TIMEOUT" : "SEARCH_UNAVAILABLE",
    );
  }
}

export const searchDrivers = new Map<string, Driver>([
  [
    "exa",
    {
      name: "Exa",
      async search(key, query, count, signal) {
        return (
          await exaRequest(
            "search",
            {
              query,
              type: "auto",
              numResults: count,
              contents: { highlights: { maxCharacters: 850 } },
            },
            key,
            signal,
          )
        ).slice(0, count);
      },
      async read(key, url, signal, pageChars = 12000) {
        if (publicLink(url) !== url)
          throw new SearchError("SEARCH_INVALID_SOURCE");
        const hits = await exaRequest(
          "contents",
          { urls: [url], text: { maxCharacters: pageChars } },
          key,
          signal,
          pageChars,
        );
        const hit = hits.find((h) => h.url === url);
        if (!hit?.excerpt) throw new SearchError("SEARCH_CONTENT_UNAVAILABLE");
        return hit;
      },
    },
  ],
]);
