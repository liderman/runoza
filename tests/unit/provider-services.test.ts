import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeContext, type Model } from "@earendil-works/pi-ai";
import {
  discoverModels,
  testChatReply,
  ProviderError,
  validateEndpoint,
  providerPresets,
  managedStream,
  singleGeneration,
} from "../../packages/providers/src/index.ts";
import { services, serviceFor } from "../../packages/providers/src/services.ts";
import { presetAddress } from "../../packages/app/src/provider-presets.ts";

const values = {
  project: "my-project-123",
  region: "us-east-1",
  resource: "my-deployment",
  account: "abcde0123456789f".repeat(2),
};
function response(...deltas: unknown[]) {
  return new Response(
    deltas
      .map(
        (delta, i) =>
          "data: " +
          JSON.stringify({
            id: "r",
            object: "chat.completion.chunk",
            model: "m",
            choices: [
              {
                index: 0,
                delta,
                finish_reason: i === deltas.length - 1 ? "stop" : null,
              },
            ],
          }) +
          "\n\n",
      )
      .join("") + "data: [DONE]\n\n",
    { headers: { "content-type": "text/event-stream" } },
  );
}

const guides = ["en", "ru"].map((lang) =>
  readFileSync("docs/site/" + lang + "/providers.md", "utf8"),
);
const presets = providerPresets();
for (const service of services)
  test(
    service.id +
      " · direct chat, authentication, discovery and localized setup",
    async (t) => {
      const preset = presets.find((p) => p.id === service.id)!;
      assert.equal(preset.baseUrl, service.baseUrl);
      const input = "parameter" in service ? values[service.parameter] : "";
      const base_url = presetAddress(preset, input);
      assert.equal(serviceFor(base_url)?.id, service.id);
      if ("parameter" in service) {
        for (const bad of [
          "",
          "../cross",
          "bad.test",
          "value@other.test",
          "example/extra",
          "value?token",
        ])
          assert.equal(presetAddress(preset, bad), "");
        assert.throws(() => validateEndpoint(preset.baseUrl, preset.kind));
      }
      assert.equal(validateEndpoint(base_url, preset.kind), base_url);
      for (const guide of guides) {
        assert.ok(guide.includes(service.baseUrl));
        assert.ok(guide.includes(service.docs));
      }
      const c = { kind: preset.kind, base_url, key: "fake-key" };
      const requests: {
        url: string;
        headers: Headers;
        body?: Record<string, unknown>;
        redirect?: RequestRedirect;
      }[] = [];
      t.mock.method(
        globalThis,
        "fetch",
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input);
          requests.push({
            url,
            headers: new Headers(init?.headers),
            body: init?.body ? JSON.parse(String(init.body)) : undefined,
            redirect: init?.redirect,
          });
          if (init?.method === "POST")
            return response({ content: "O" }, { content: "K" });
          if (url.endsWith("/images/models"))
            return Response.json({ data: [] });
          switch (service.id) {
            case "google":
              return Response.json({
                models: [
                  {
                    name: "models/fixture",
                    supportedGenerationMethods: ["generateContent"],
                  },
                  {
                    name: "models/embedding",
                    supportedGenerationMethods: ["embedContent"],
                  },
                ],
              });
            case "cohere":
              return Response.json({
                models: [
                  { name: "fixture" },
                  { name: "old", is_deprecated: true },
                ],
              });
            case "cloudflare-workers-ai":
              return Response.json({
                result: [{ id: "uuid", name: "fixture" }],
              });
            case "togetherai":
              return Response.json([{ id: "fixture" }]);
            default:
              return Response.json({ data: [{ id: "fixture" }] });
          }
        },
      );
      if ("manual" in service) {
        await assert.rejects(discoverModels(c), /PROVIDER_MANUAL/);
        assert.equal(requests.length, 0);
      } else {
        assert.deepEqual(await discoverModels(c), ["fixture"]);
        const first = requests[0]!;
        const path = new URL(first.url).pathname;
        assert.equal(new URL(first.url).origin, new URL(base_url).origin);
        if (service.id === "google") {
          assert.equal(first.headers.get("x-goog-api-key"), c.key);
          assert.equal(first.headers.has("authorization"), false);
          assert.equal(path, "/v1beta/models");
        } else {
          assert.equal(first.headers.get("authorization"), "Bearer " + c.key);
          if (service.id === "cohere" || service.id === "mistral")
            assert.equal(path, "/v1/models");
          else if (service.id === "cloudflare-workers-ai")
            assert.ok(path.endsWith("/ai/models/search"));
          else
            assert.equal(
              path,
              new URL(base_url).pathname.replace(/\/$/, "") + "/models",
            );
        }
        assert.equal(requests.length, service.id === "openrouter" ? 2 : 1);
      }
      await testChatReply(c, "fixture");
      const last = requests.at(-1)!;
      assert.equal(last.url, base_url + "/chat/completions");
      assert.equal(last.headers.get("authorization"), "Bearer " + c.key);
      assert.equal(last.redirect, "error");
      assert.equal(last.body?.model, "fixture");
      assert.equal(last.body?.stream, true);
      assert.deepEqual(last.body?.messages, [
        { role: "user", content: "Reply with OK." },
      ]);
      assert.equal(last.body?.tools, undefined);
      const modern = service.id === "openai" || service.id === "azure";
      assert.equal(last.body?.max_completion_tokens, modern ? 256 : undefined);
      assert.equal(last.body?.max_tokens, modern ? undefined : 256);
    },
  );

test("only exact addresses activate API-specific behavior", () => {
  for (const url of [
    "https://api.openai.com.invalid/v1",
    "http://api.openai.com/v1",
    "https://api.anthropic.com/v1/other",
    "https://not.google.test/v1beta/openai",
    "https://bad.host.openai.azure.com/openai/v1",
  ])
    assert.equal(serviceFor(url), undefined);
  assert.throws(() =>
    validateEndpoint("https://host.test/v1/chat/completions", "compatible"),
  );
});

test("reply checks make one request, reject empty streams and sanitize failures", async (t) => {
  let status = 401;
  let requests = 0;
  t.mock.method(globalThis, "fetch", async () => {
    requests++;
    return status === 200
      ? response({ reasoning_content: "hidden" })
      : Response.json({ error: { message: "secret text" } }, { status });
  });
  const c = {
    kind: "compatible",
    key: "test",
    base_url: "https://api.openai.com/v1",
  };
  for (const [code, expected] of [
    [401, "PROVIDER_AUTH"],
    [429, "PROVIDER_TRANSIENT"],
    [404, "PROVIDER_MODEL_REJECTED"],
    [451, "PROVIDER_REGION"],
    [200, "PROVIDER_NO_TEXT"],
  ] as const) {
    status = code;
    const before = requests;
    await assert.rejects(
      testChatReply(c, "model"),
      (e) => e instanceof ProviderError && e.message === expected,
    );
    assert.equal(requests, before + 1);
  }
});

test("Google signatures survive streamed tool calls only on their original route", async () => {
  const model: Model<"openai-completions"> = {
    id: "model",
    name: "model",
    api: "openai-completions",
    provider: "runoza-compatible",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 8192,
    maxTokens: 256,
  };
  const user = { role: "user" as const, content: "test", timestamp: 1 };
  const signal = AbortSignal.timeout(6000);
  const first = await managedStream(
    model,
    normalizeContext({ messages: [user] }),
    {
      apiKey: "test",
      fetch: async () =>
        response(
          {
            tool_calls: [
              {
                index: 0,
                id: "abc",
                type: "function",
                function: { name: "lookup", arguments: "{}" },
              },
            ],
          },
          {
            tool_calls: [
              {
                index: 0,
                extra_content: { google: { thought_signature: "opaque" } },
              },
            ],
          },
        ),
    },
    singleGeneration(signal),
  ).result();
  assert.equal(first.content[0]?.type, "toolCall");
  for (const baseUrl of [
    model.baseUrl,
    "https://aiplatform.googleapis.com/v1/projects/project-id/locations/global/endpoints/openapi",
    "https://gateway.test/v1",
  ]) {
    const next = normalizeContext({
      messages: [
        user,
        first,
        {
          role: "toolResult",
          toolCallId: "abc",
          toolName: "lookup",
          content: [{ type: "text", text: "OK" }],
          isError: false,
          timestamp: 2,
        },
      ],
    });
    let sent = "";
    await managedStream(
      { ...model, baseUrl },
      next,
      {
        apiKey: "test",
        fetch: async (_, init) => {
          sent = String(init?.body);
          return response({ content: "ok" });
        },
      },
      singleGeneration(signal),
    ).result();
    const call = JSON.parse(sent).messages.find(
      (m: { role: string }) => m.role === "assistant",
    ).tool_calls[0];
    assert.equal(
      call.extra_content?.google?.thought_signature,
      baseUrl === model.baseUrl ? "opaque" : undefined,
    );
  }
});
