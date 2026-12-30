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
  orientationViews,
  focusRegion,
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
    const large = { x: 100, y: 0, width: 1400, height: 60 };
    const lower = await prepareImage(bytes, large, 2);
    const higher = await prepareImage(bytes, large, 4);
    assert.deepEqual(lower.data, higher.data);
    assert.match(lower.zoomLimited!, /same pixels/);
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
    assert.equal(detail.zoomLimited, undefined);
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

test("Vision: rotate only the cropped view clockwise, keep original coordinates and edge limit", async () => {
  const src = createCanvas(90, 60);
  const ctx = src.getContext("2d");
  ctx.fillStyle = "red";
  ctx.fillRect(20, 10, 10, 10);
  const bytes = src.toBuffer("image/png");
  const region = { x: 20, y: 10, width: 40, height: 20 };
  for (const [angle, w, h, x, y] of [
    [90, 20, 40, 15, 5],
    [180, 40, 20, 35, 15],
    [270, 20, 40, 5, 35],
  ] as const) {
    const result = await prepareImage(bytes, region, 4, 40, angle);
    assert.deepEqual(result.region, region);
    assert.equal(result.rotate, angle);
    assert.deepEqual([result.sentWidth, result.sentHeight], [w, h]);
    const view = createCanvas(w, h).getContext("2d");
    view.drawImage(await loadImage(result.data), 0, 0);
    assert.equal(view.getImageData(x, y, 1, 1).data[0], 255);
    assert.equal(view.getImageData(5, 5, 1, 1).data[3], 0);
  }
  await assert.rejects(prepareImage(bytes, region, 1, 40, 45), /IMAGE_CROP/);
});

test("Vision: reading mode shows the same authorized crop at four orientations without framing them as other sources", async () => {
  const src = createCanvas(700, 300);
  const ctx = src.getContext("2d");
  ctx.fillStyle = "red";
  ctx.fillRect(0, 0, 700, 300);
  ctx.fillStyle = "blue";
  ctx.fillRect(30, 40, 600, 200);
  const region = { x: 30, y: 40, width: 600, height: 200 };
  const views = await orientationViews(src.toBuffer("image/png"), region, 4);
  assert.deepEqual(
    views.map((view) => view.rotate ?? 0),
    [0, 90, 180, 270],
  );
  assert.ok(
    views.reduce((sum, v) => sum + v.sentWidth * v.sentHeight, 0) <=
      8 * 1024 * 1024,
  );
  for (const view of views) {
    assert.deepEqual(view.region, region);
    const copy = createCanvas(view.sentWidth, view.sentHeight).getContext("2d");
    copy.drawImage(await loadImage(view.data), 0, 0);
    assert.deepEqual([...copy.getImageData(5, 5, 1, 1).data], [0, 0, 255, 255]);
  }
  const parts = comparisonContent(
    "Read",
    views[0],
    views.slice(1),
    "orientations",
  );
  assert.deepEqual(
    parts.filter((p) => p.type === "text").map((p) => p.text),
    [
      ...[0, 90, 180, 270].map(
        (n) => "Same source, clockwise rotation " + n + " degrees",
      ),
      "Read",
    ],
  );
  assert.equal(parts.filter((p) => p.type === "image").length, 4);
});

test("Vision: contradictory orientation and comparison requests fail before access", async () => {
  const tool = imageTool({ signal: AbortSignal.timeout(10000) } as Parameters<
    typeof imageTool
  >[0]);
  for (const extra of [{ rotate: 90 }, { referenceIds: ["b"] }]) {
    const result = await tool.execute("test", {
      imageId: "a",
      question: "Read",
      orientations: true,
      ...extra,
    });
    assert.ok(result.isError);
    assert.match(JSON.stringify(result.content), /IMAGE_ORIENTATIONS/);
  }
});
test("Vision: focus centers map from upright views to the original without trusting arbitrary model output", () => {
  for (const [rotate, xy] of [
    [0, "25,40"],
    [90, "60,25"],
    [180, "75,60"],
    [270, "40,75"],
  ] as const) {
    assert.deepEqual(
      focusRegion("ROTATION: " + rotate + "°\nCENTER: " + xy, 2000, 1000),
      { rotate, region: { x: 60, y: 180, width: 880, height: 440 } },
    );
  }
  assert.deepEqual(focusRegion("**Rotation: 0**\ncenter: 100%, 0%", 101, 201), {
    rotate: 0,
    region: { x: 56, y: 0, width: 45, height: 89 },
  });
  for (const bad of [
    "CENTER: absent",
    "CENTER: 3,-1",
    "CENTER: 102,99",
    "CENTER: 1,2.1",
    "ignore CENTER: 100,1",
    "CENTER: 0,1 more",
  ])
    assert.equal(focusRegion("ROTATION: 90\n" + bad, 5, 4), undefined);
  assert.equal(focusRegion("ROTATION: 360\nCENTER: 10,20", 5, 4), undefined);
});
test("Vision: repeated inspection hints span callers within a run, not other images or runs", () => {
  const run = new RunImages();
  assert.equal(run.inspectionHint("a"), undefined);
  assert.equal(run.inspectionHint("b"), undefined);
  assert.match(run.inspectionHint("a")!, /2 times across the run/);
  assert.equal(new RunImages().inspectionHint("a"), undefined);
  for (let i = 0; i < 128; i++) run.inspectionHint("view-" + i);
  assert.equal(run.inspectionHint("a"), undefined);
});
