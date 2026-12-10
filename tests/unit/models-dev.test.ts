import test from "node:test";
import assert from "node:assert/strict";
import {
  referenceModel,
  providerPresets,
  catalogSnapshot,
  withCatalogReference,
} from "../../packages/providers/src/catalog.ts";
test("models.dev prices require an exact endpoint and model", () => {
  const known = referenceModel("https://api.openai.com/v1/", "gpt-5.4-nano");
  assert.ok(known && known.maxOutputTokens && known.contextLength);
  assert.ok(known.cost && known.cost.input !== undefined);
  assert.equal(known.providerId, "openai");
  assert.equal(known.modelBrand, "openai");
  assert.ok(known.modalities?.input?.includes("image"));
  assert.ok(known.modalities?.output?.includes("text"));
  const local = withCatalogReference(
    "http://localhost:4000/v1",
    "gpt-5.4-nano",
    {
      reference: known,
    },
  ).reference;
  assert.equal(local?.match, "model");
  assert.equal(local?.cost, undefined);
  assert.equal(
    referenceModel("https://api.openai.com/v1", "my-gpt-5.4-nano"),
    undefined,
  );
  assert.equal(
    referenceModel("https://api.openai.com.evil.test/v1", "gpt-5.4-nano")?.cost,
    undefined,
  );
  assert.match(catalogSnapshot.sha256, /^[a-f0-9]{64}$/);
});
test("Qwen4 aliases share model facts and OpenRouter variants retain exact pricing", () => {
  const local = "http://localhost:4000/v1";
  const short = withCatalogReference(local, "qwen4-35b-a3b", {}).reference;
  const qualified = withCatalogReference(
    local,
    "Qwen/Qwen4-35B-A3B",
    {},
  ).reference;
  assert.deepEqual(short, qualified);
  assert.equal(short?.match, "model");
  assert.equal(short?.modelBrand, "alibaba");
  assert.ok(short?.description);
  assert.ok(short?.contextLength && short.maxOutputTokens);
  assert.ok(short.modalities?.input?.includes("image"));
  assert.equal(short.tools, true);
  assert.equal(short.cost, undefined);
  for (const id of [
    "unlisted/qwen4-35b-a3b",
    "qwen4-35b-a3b-custom",
    "qwen/qwen4-35b-a3b:tee",
  ])
    assert.equal(referenceModel(local, id), undefined);

  const router = "https://openrouter.ai/api/v1";
  const standard = referenceModel(router, "qwen/qwen4-35b-a3b");
  const tee = referenceModel(router, "qwen/qwen4-35b-a3b:tee");
  assert.equal(standard?.match, "provider");
  assert.equal(tee?.match, "provider");
  assert.ok(standard?.cost);
  assert.ok(tee?.cost);
  assert.notDeepEqual(standard.cost, tee.cost);
});
test("compatible presets do not advertise native-only protocols", () => {
  const presets = providerPresets();
  assert.ok(presets.some((p) => p.id === "openai"));
  assert.ok(presets.some((p) => p.id === "openrouter"));
  assert.ok(!presets.some((p) => p.id === "anthropic"));
  assert.ok(presets.every((p) => new URL(p.baseUrl).protocol === "https:"));
});
