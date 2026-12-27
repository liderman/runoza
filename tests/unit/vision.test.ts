import test from "node:test";
import assert from "node:assert/strict";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { ConversationImages } from "../../packages/agent/src/conversation-images.ts";
import { isImageAttachment, MAX_IMAGE_BYTES } from "@runoza/contracts";
import {
  comparisonContent,
  imageTool,
  RunImages,
  prepareImage,
  mcpImageContent,
} from "../../packages/agent/src/vision.ts";

test("Vision: JPEG and PNG crop in original coordinates, then zoom and bound pixels", async () => {
  const source = createCanvas(2500, 60);
  const ctx = source.getContext("2d");
  ctx.fillStyle = "red";
  ctx.fillRect(2200, 20, 100, 20);
  for (const bytes of [
    source.toBuffer("image/png"),
    source.toBuffer("image/jpeg", 95),
  ]) {
    const full = await prepareImage(bytes);
    assert.equal(full.sentWidth, 2048);
    const detail = await prepareImage(
      bytes,
      { x: 2200, y: 20, width: 100, height: 20 },
      4,
    );
    assert.deepEqual(
      [detail.width, detail.height, detail.sentWidth, detail.sentHeight],
      [2500, 60, 400, 80],
    );
    const view = createCanvas(400, 80).getContext("2d");
    view.drawImage(await loadImage(detail.data), 0, 0);
    assert.ok(view.getImageData(200, 40, 1, 1).data[0]! > 240);
  }
});
test("Vision: ignore names at decode, reject invalid sizes, geometry, SVG and remote URLs", async () => {
  const bytes = createCanvas(32, 32).toBuffer("image/png");
  await assert.rejects(
    prepareImage(bytes, { x: 30, y: 0, width: 4, height: 1 }),
    /IMAGE_CROP/,
  );
  await assert.rejects(prepareImage(bytes, undefined, 5), /IMAGE_CROP/);
  await assert.rejects(
    prepareImage(Buffer.from("https://example.test/1.jpg")),
    /IMAGE_FORMAT/,
  );
  await assert.rejects(
    prepareImage(Buffer.from("<svg></svg>")),
    /IMAGE_FORMAT/,
  );
  bytes.writeUInt32BE(20000, 16);
  await assert.rejects(prepareImage(bytes), /IMAGE_SIZE/);
  assert.equal(
    isImageAttachment({
      size: MAX_IMAGE_BYTES + 1,
      name: "image.png",
      mediaType: "image/png",
    }),
    false,
  );
});
test("Vision: MCP image blocks and embedded resources use bounded, run-local handles only", () => {
  const images = new RunImages();
  const data = createCanvas(25, 25).toBuffer("image/png").toString("base64");
  for (const block of [
    { type: "image", mimeType: "image/png", data },
    { type: "resource", resource: { mimeType: "image/png", blob: data } },
  ]) {
    const out = mcpImageContent(block, images) as { text: string };
    const id = out.text.split(" ").at(-1)!;
    assert.equal(images.get(id)?.bytes.toString("base64"), data);
    assert.equal(images.get(id)?.capability, "mcp");
    assert.equal(new RunImages().get(id), undefined);
    assert.ok(!JSON.stringify(out).includes(data));
    assert.ok(!JSON.stringify(mcpImageContent(block)).includes(data));
    for (let i = 0; i < 16; i++) images.remember(Buffer.from("temp"), "code");
    // All sixteen inputs and a separate mask remain usable together.
    assert.equal(images.get(id)?.capability, "mcp");
    images.remember(Buffer.from("next"), "code");
    assert.equal(images.get(id), undefined);
  }
  const message = { type: "text", text: "plain" };
  assert.equal(mcpImageContent(message, images), message);
});

test("Image directory keeps branch order, roles and current outputs without untrusted rows", () => {
  const file = (id: string) => ({
    id,
    name: "same\\nname\nnext.png",
    mediaType: "image/png",
    status: "ready" as const,
    projectId: null,
    size: 112,
    sha256: null,
    readable: false,
  });
  const entries = new ConversationImages(
    [
      { role: "user", attachments: [file("notallowed")] },
      { role: "assistant", attachments: [file("scene")] },
      { role: "user", attachments: [file("sample"), file("selection")] },
    ],
    new Set(["scene", "sample", "selection"]),
  );
  assert.deepEqual(
    entries.alternatives("sample")?.alternatives.map((f) => f.imageId),
    ["scene", "selection"],
  );
  assert.deepEqual(
    entries.alternatives("scene")?.alternatives.map((f) => f.imageId),
    ["sample", "selection"],
  );
  assert.equal(entries.alternatives("notallowed"), undefined);
  assert.doesNotMatch(
    JSON.stringify(entries.alternatives("sample")),
    /name|notallowed/,
  );
  const before = entries.render();
  assert.match(before, /2 \| assistant result \| scene/);
  assert.match(before, /3 \| new user attachment \| sample/);
  assert.ok(before.indexOf("sample") < before.indexOf("selection"));
  assert.doesNotMatch(before, /notallowed|\nnext/);
  entries.add("updated", "version.png", 600, 400, 202);
  assert.equal(entries.alternatives("updated"), undefined);
  assert.match(
    entries.render(),
    /4 \| current result \| updated \| 600x400 \| 202/,
  );
  assert.equal(new ConversationImages([], new Set()).render(), "");
});
test("Vision: ordered comparison labels, whole references and no extra labels for single-image requests", async () => {
  const primary = await prepareImage(
    createCanvas(15, 13).toBuffer("image/png"),
  );
  const ref = await prepareImage(createCanvas(8, 10).toBuffer("image/png"));
  const third = await prepareImage(createCanvas(11, 10).toBuffer("image/png"));
  const parts = comparisonContent("Check shape", primary, [ref, third]);
  assert.deepEqual(
    parts.map((p) => (p.type === "text" ? p.text : p.data)),
    [
      "Check shape",
      "Image 1 — subject to inspect",
      primary.data.toString("base64"),
      "Image 2 — reference 1",
      ref.data.toString("base64"),
      "Image 3 — reference 2",
      third.data.toString("base64"),
    ],
  );
  assert.equal(comparisonContent("Read", primary, []).length, 2);
});
test("Vision: identical or inaccessible comparison IDs cannot trigger provider calls", async () => {
  const tool = imageTool({
    images: new RunImages(),
    attached: new Set(),
    signal: new AbortController().signal,
  } as unknown as Parameters<typeof imageTool>[0]);
  for (const [ids, reason] of [
    [["a"], "IMAGE_REFERENCES"],
    [["b"], "IMAGE_UNAVAILABLE"],
  ] as const) {
    const result = await tool.execute("test", {
      imageId: "a",
      referenceIds: ids,
      question: "Compare",
    });
    assert.ok(result.isError);
    assert.ok(JSON.stringify(result.content).includes(reason));
  }
});
