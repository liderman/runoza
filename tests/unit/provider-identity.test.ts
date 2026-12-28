import test from "node:test";
import assert from "node:assert/strict";
import { generate, discoverModels, requestImage } from "@runoza/providers";
import { providerHeaders } from "../../packages/providers/src/identity.ts";

test("OpenRouter receives the same application identity on SDK, catalog and image requests", async (t) => {
  const c = {
    kind: "openrouter",
    base_url: "https://openrouter.ai/api/v1",
    key: "test-key",
  };
  const requests: { url: string; headers: Headers }[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      requests.push({
        url,
        headers: new Headers(
          init?.headers ?? (input instanceof Request ? input.headers : {}),
        ),
      });
      if (url.endsWith("/models"))
        return Response.json({ data: [{ id: "fixture" }] });
      if (url.endsWith("/images"))
        return Response.json({
          data: [{ b64_json: Buffer.from("data").toString("base64") }],
        });
      return new Response(
        'data: {"id":"fixture","object":"chat.completion.chunk","model":"fixture","choices":[{"index":0,"delta":{"content":"OK"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
        { headers: { "content-type": "text/event-stream" } },
      );
    },
  );
  const signal = AbortSignal.timeout(6000);
  await discoverModels(c);
  let result = "";
  for await (const event of generate(
    c,
    "fixture",
    [{ role: "user", content: "fixture" }],
    signal,
  ))
    if (event.type === "delta") result += event.text;
  assert.equal(result, "OK");
  await requestImage(
    c,
    { api: "openrouter", prompt: "fixture", inputs: [], model: "fixture" },
    signal,
    5000,
  );
  assert.deepEqual(
    requests.map((r) => r.url.slice(c.base_url.length)),
    ["/models", "/images/models", "/chat/completions", "/images"],
  );
  for (const { headers } of requests) {
    assert.equal(headers.get("authorization"), "Bearer test-key");
    assert.equal(headers.get("http-referer"), "https://runoza.app");
    assert.equal(headers.get("x-openrouter-title"), "Runoza");
    assert.match(headers.get("user-agent") ?? "", /^Runoza /);
    assert.equal(headers.get("x-openrouter-categories"), null);
  }
  const compatible = { ...c, kind: "compatible" };
  assert.equal(
    new Headers(providerHeaders(compatible)).get("x-openrouter-title"),
    "Runoza",
  );
  for (const base_url of [
    "https://openrouter.ai.example/v1",
    "http://localhost:9000/openrouter.ai",
  ]) {
    const headers = new Headers(
      providerHeaders({ ...compatible, base_url, key: "" }),
    );
    assert.equal(headers.has("http-referer"), false);
    assert.equal(headers.has("authorization"), false);
    assert.match(headers.get("user-agent") ?? "", /^Runoza /);
  }
});
