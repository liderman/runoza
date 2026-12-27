import test from "node:test";
import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import {
  imageProfile,
  isImageAttachment,
  toolAllowedInIntent,
} from "@runoza/contracts";
import {
  creativeImageTool,
  imageParameters,
} from "../../packages/agent/src/image-tools.ts";
import { decodeImage } from "../../packages/agent/src/vision.ts";
import {
  imagePayload,
  requestImage,
} from "../../packages/providers/src/images.ts";
import {
  imageMetadata,
  extendImageCatalog,
} from "../../packages/providers/src/image-catalog.ts";

const bytes = createCanvas(80, 48).toBuffer("image/png");
const img = { bytes, format: "png" };
const input = { prompt: "edit", model: "alias", inputs: [img] };
const connection = {
  kind: "compatible",
  base_url: "https://test.invalid/v1",
  key: "test-secret",
};

test("LiteLLM aliases, explicit evidence, model overrides and operation-specific parameters", () => {
  const auto = imageMetadata({ id: "local" }, { mode: "image_generation" })!;
  assert.equal(auto.generate, true);
  assert.equal(auto.edit, false);
  const ming = imageProfile(
    "compatible",
    imageMetadata(
      { id: "local" },
      {
        mode: "image_generation",
        supports_image_editing: true,
        supports_mask: true,
        max_input_images: 8,
      },
    ),
  );
  assert.equal(ming.mask, true);
  assert.equal(ming.useMasks, false);
  assert.equal(imageParameters(true, ming).properties.maskId, undefined);
  const schema = imageParameters(
    true,
    imageProfile("compatible", ming, { useMasks: true }),
  );
  assert.equal(
    (schema.properties.referenceIds as { maxItems: number }).maxItems,
    7,
  );
  assert.ok(schema.properties.maskId);
  assert.equal(imageParameters(false, ming).properties.referenceIds, undefined);
  const custom = imageProfile("compatible", auto, { edit: true });
  assert.equal(custom.chat, false);
  assert.equal(custom.maxInputs, 1);
  assert.deepEqual(Object.keys(imageParameters(true, custom).properties), [
    "prompt",
    "imageId",
    "size",
  ]);
  assert.deepEqual(Object.keys(imageParameters(false, custom).properties), [
    "prompt",
    "size",
  ]);
  assert.equal(
    imageProfile("compatible", auto, { generate: false }).generate,
    false,
  );
  assert.equal(imageMetadata({ id: "unknown-image" }), undefined);
  assert.ok(
    imageMetadata(
      { id: "local" },
      { supported_endpoints: ["/v1/images/edits"] },
    )?.edit,
  );
  assert.equal(imageMetadata({ id: "gpt-image-1" })?.mask, true);
  assert.ok(
    !toolAllowedInIntent("plan", "edit_image") &&
      !toolAllowedInIntent("plan", "generate_image"),
  );
});
test("OpenRouter native images merge with the chat catalog and keep edit-only and generate-only models separate", async (t) => {
  const endpoint = "https://openrouter.ai/api/v1";
  t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(url, endpoint + "/images/models");
    return Response.json({
      data: [
        {
          id: "editor",
          supported_parameters: {
            input_references: { min: 1, max: 4 },
            aspect_ratio: { values: ["1:1", "4:3"] },
          },
        },
        {
          id: "creator",
          supported_parameters: { resolution: { values: ["1K"] } },
        },
      ],
    });
  });
  const found = await extendImageCatalog(
    { ...connection, base_url: endpoint },
    [{ id: "editor" }, { id: "text" }],
  );
  assert.equal(found.length, 3);
  const editor = found[0].images!;
  assert.equal(editor.api, "openrouter");
  assert.equal(editor.generate, false);
  assert.equal(editor.edit, true);
  assert.equal(editor.maxInputs, 4);
  assert.equal(found[1].images, undefined);
  assert.equal(found[2].images?.edit, false);
  assert.equal(found[2].images?.generate, true);
  const properties = imageParameters(
    true,
    imageProfile("openrouter", editor),
  ).properties;
  assert.deepEqual(Object.keys(properties), [
    "prompt",
    "imageId",
    "referenceIds",
    "aspectRatio",
  ]);
  assert.deepEqual((properties.aspectRatio as { enum: string[] }).enum, [
    "1:1",
    "4:3",
  ]);
});
test("editor mask policy stays independent of transport, model ID and catalog capabilities", () => {
  for (const api of ["openrouter", "openai", "chat"] as const) {
    const meta = { api, edit: true, mask: true, maxInputs: 3 };
    for (const useMasks of [true, false]) {
      const profile = imageProfile("compatible", meta, { useMasks });
      const schema = imageParameters(true, profile);
      assert.equal(!!schema.properties.maskId, useMasks);
      assert.equal(
        JSON.stringify(schema).includes("cannot see the local mask"),
        useMasks && !profile.mask,
      );
      assert.equal(profile.mask, api === "openai");
      assert.equal(
        imageParameters(false, profile).properties.maskId,
        undefined,
      );
      assert.equal(!!schema.properties.referenceIds, true);
      assert.equal(
        imageProfile("compatible", meta, { useMasks, edit: false }).useMasks,
        false,
      );
    }
  }
});

test("Native, multipart, mask and chat payloads send only the requested inputs", () => {
  const form = imagePayload({
    ...input,
    model: "gpt-image-1",
    api: "openai",
    inputs: [img, img],
    mask: img,
  });
  assert.equal(form.path, "/images/edits");
  assert.ok(form.body instanceof FormData);
  assert.equal(form.body.getAll("image[]").length, 2);
  assert.ok(form.body.get("mask") instanceof Blob);
  assert.ok(!form.body.has("response_format"));
  const single = imagePayload({ ...input, api: "openai" }).body;
  assert.ok(
    single instanceof FormData && single.has("image") && !single.has("mask"),
  );
  for (const api of ["chat", "openrouter"] as const) {
    assert.throws(
      () => imagePayload({ ...input, api, mask: img }),
      /IMAGE_MASK/,
    );
    const second = {
      ...img,
      bytes: createCanvas(23, 47).toBuffer("image/png"),
    };
    const { path, body } = imagePayload({
      ...input,
      inputs: [img, second],
      api,
      aspectRatio: "1:1",
    });
    assert.equal(path, api === "chat" ? "/chat/completions" : "/images");
    const parsed = JSON.parse(String(body));
    const refs =
      api === "chat"
        ? parsed.messages[0].content.slice(1)
        : parsed.input_references;
    assert.equal(refs.length, 2);
    assert.equal(
      refs[1].image_url.url,
      "data:image/png;base64," + second.bytes.toString("base64"),
    );
    const ref =
      api === "chat"
        ? parsed.messages[0].content[1]
        : parsed.input_references[0];
    assert.equal(
      ref.image_url.url,
      "data:image/png;base64," + bytes.toString("base64"),
    );
  }
});
test("Provider responses are bounded, sanitized and never cause a URL download or automatic retry", async (t) => {
  const attempt = (signal = new AbortController().signal) =>
    requestImage(connection, { ...input, api: "openai" }, signal, 5000);
  const responses = [
    Response.json({ data: [{ url: "https://test.invalid/private" }] }),
    Response.json({
      choices: [
        {
          message: {
            images: [
              {
                image_url: {
                  url: "data:image/png;base64," + bytes.toString("base64"),
                },
              },
            ],
          },
        },
      ],
    }),
    Response.json({ data: [] }),
    Response.json({
      data: [{ b64_json: Buffer.alloc(5001).toString("base64") }],
    }),
    new Response("test-secret", { status: 402 }),
    new Response("test-secret", { status: 401 }),
    new Response("test-secret", { status: 504 }),
    new Response("test-secret", { status: 429 }),
  ];
  const spy = t.mock.method(
    globalThis,
    "fetch",
    async () => responses.shift()!,
  );
  await assert.rejects(attempt(), /^Error: IMAGE_FORMAT$/);
  assert.deepEqual(await attempt(), bytes);
  for (const code of [
    "EMPTY",
    "SIZE",
    "CREDITS",
    "AUTH",
    "TIMEOUT",
    "RATE_LIMIT",
  ])
    await assert.rejects(attempt(), new RegExp("^Error: IMAGE_" + code + "$"));
  assert.equal(spy.mock.calls.length, 8);
});
test("PNG, JPEG and WebP files decode at original dimensions, unsafe data cannot become a result", async () => {
  const image = createCanvas(96, 64);
  for (const input of [
    image.toBuffer("image/png"),
    image.toBuffer("image/jpeg"),
    image.toBuffer("image/webp"),
  ]) {
    const { width, height } = await decodeImage(input);
    assert.deepEqual([width, height], [96, 64]);
  }
  assert.ok(
    isImageAttachment({
      size: 512,
      name: "result.webp",
      mediaType: "image/webp",
    }),
  );
  await assert.rejects(decodeImage(Buffer.from("<svg></svg>")), /IMAGE_FORMAT/);
});

test("Edit requires separate scene, reference and mask IDs before reading or dispatching", async () => {
  const profile = imageProfile(
    "compatible",
    imageMetadata(
      { id: "local" },
      {
        mode: "image_generation",
        supports_image_editing: true,
        supports_mask: true,
        max_input_images: 8,
      },
    ),
  );
  const tool = creativeImageTool(
    {
      operation: "edit",
      profile: { ...profile, useMasks: true },
    } as Parameters<typeof creativeImageTool>[0],
    { signal: new AbortController().signal } as Parameters<
      typeof creativeImageTool
    >[1],
    { masks: new Map() } as Parameters<typeof creativeImageTool>[2],
  );
  for (const refs of [
    { referenceIds: ["base"] },
    { referenceIds: ["item"], maskId: "item" },
    { maskId: "base" },
  ]) {
    const result = await tool.execute("bad", {
      prompt: "replace",
      imageId: "base",
      ...refs,
    });
    assert.equal(result.isError, true);
    assert.match(JSON.stringify(result.content), /IMAGE_REFERENCES/);
  }
});
