import { imageWorkflow as ruFixture } from "./ru-locales.ts";
import { imageInstructions } from "../../packages/agent/src/image-tools.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import {
  RunImages,
  readRunImage,
  type ImageAccess,
} from "../../packages/agent/src/vision.ts";
import {
  ImageDrafts,
  parseReview,
  reviewQuestion,
} from "../../packages/agent/src/image-drafts.ts";
import {
  maskTool,
  selectionPng,
  sameFrame,
  protectPixels,
} from "../../packages/agent/src/image-mask.ts";
import { ConversationImages } from "../../packages/agent/src/conversation-images.ts";
import { restrictedChange } from "../../packages/permissions/src/risk.ts";

function fixture() {
  const images = new RunImages();
  const attached = new Set<string>();
  const access = {
    images,
    attached,
    authorize: async () => ({}),
    signal: new AbortController().signal,
  } as unknown as ImageAccess;
  const canvas = createCanvas(80, 48);
  const c = canvas.getContext("2d");
  c.fillStyle = "red";
  c.fillRect(0, 0, 80, 48);
  const original = canvas.toBuffer("image/png");
  c.fillStyle = "blue";
  c.fillRect(0, 0, 80, 48);
  const output = canvas.toBuffer("image/png");
  return { access, original, output };
}
test("a local mask keeps protected pixels exact even with a full provider redraw", async () => {
  const { original, output } = fixture();
  const m = await selectionPng(80, 48, {
    regions: [{ x: 10, y: 15, width: 20, height: 30 }],
  });
  assert.equal(m.editablePixels, 600);
  const guarded = await protectPixels(original, m.bytes, output);
  assert.equal(guarded.changedPixels, 600);
  assert.equal(guarded.protectedPixels, 80 * 48 - 600);
  const c = createCanvas(80, 48).getContext("2d");
  c.drawImage(await loadImage(guarded.bytes), 0, 0);
  assert.deepEqual([...c.getImageData(0, 0, 1, 1).data], [255, 0, 0, 255]);
  assert.deepEqual([...c.getImageData(12, 21, 1, 1).data], [0, 0, 255, 255]);
  await assert.rejects(
    protectPixels(
      original,
      m.bytes,
      createCanvas(80, 24).toBuffer("image/png"),
    ),
    /IMAGE_GEOMETRY/,
  );
});
test("polygon masks feather edges, reject empty, full and out-of-bounds selections and bind to a single base", async () => {
  const { access, original } = fixture();
  const id = access.images.remember(original, "code");
  const masks = new Map<string, string>();
  const tool = maskTool(access, masks);
  for (const regions of [
    [],
    [{ x: -1, y: 0, width: 5, height: 7 }],
    [{ x: 0, y: 0, width: 80, height: 48 }],
    [{ x: 3, y: 7, width: 81, height: 1 }],
  ]) {
    const bad = await tool.execute("bad", { imageId: id, regions });
    assert.equal(bad.isError, true);
    assert.match(JSON.stringify(bad.content), /IMAGE_REGION/);
  }
  const result = await tool.execute("mask", {
    imageId: id,
    polygon: [
      { x: 5, y: 5 },
      { x: 70, y: 12 },
      { x: 42, y: 40 },
    ],
    feather: 4,
  });
  assert.ok(!result.isError);
  const maskId = [...masks.keys()][0];
  assert.equal(masks.get(maskId), id);
  const c = createCanvas(80, 48).getContext("2d");
  c.drawImage(
    await loadImage((await readRunImage(access, maskId)).bytes),
    0,
    0,
  );
  const pixels = c.getImageData(0, 0, 80, 48).data;
  assert.ok(pixels.some((p, i) => i % 4 === 3 && p > 0 && p < 255));
  assert.equal(access.attached.size, 0);
});
test("private drafts keep roles, share budget, survive screenshot eviction and only link selected results once", async () => {
  const { access, original, output } = fixture();
  const saved: string[] = [];
  const drafts = new ImageDrafts(
    access,
    new ConversationImages([], access.attached),
    async (name, _bytes, attach, _type, id) => {
      assert.equal(attach, true);
      saved.push(name);
      return id!;
    },
    2,
    "Make two changes",
  );
  const run = (name: string, base: string, samples: string[]) => {
    drafts.reserve();
    return drafts.stage(
      name,
      output,
      "png",
      80,
      48,
      base,
      samples,
      access.signal,
    );
  };
  const a = await run("first.png", "base", ["sample"]);
  const b = await run("last.png", a.imageId, []);
  for (let i = 0; i < 30; i++) access.images.remember(original, "mcp");
  assert.deepEqual((await readRunImage(access, a.imageId)).bytes, output);
  await assert.rejects(
    readRunImage(fixture().access, a.imageId),
    /IMAGE_UNAVAILABLE/,
  );
  assert.equal(b.original, "base");
  assert.deepEqual(b.references, ["sample"]);
  assert.throws(() => drafts.reserve(), /IMAGE_BUDGET/);
  assert.equal(saved.length, 0);
  await drafts.publish("No links.");
  assert.equal(saved.length, 0);
  await drafts.publish(b.markdown + b.markdown);
  await drafts.publish(b.markdown);
  assert.deepEqual(saved, ["last.png"]);
  assert.deepEqual([...access.attached], [b.imageId]);
});
test("audit derives its verdict from evidence and keeps the original request separate", () => {
  const check = { requirement: "style", status: "pass", evidence: "visible" };
  const review = (checks: object[]) =>
    parseReview(JSON.stringify({ checks, status: "pass" }));
  assert.equal(review([check])?.status, "pass");
  assert.equal(
    review([check, { ...check, status: "uncertain" }])?.status,
    "uncertain",
  );
  assert.equal(review([check, { ...check, status: "fail" }])?.status, "fail");
  assert.equal(review([{ ...check, evidence: "" }]), undefined);
  assert.equal(review([]), undefined);
  assert.equal(parseReview("looks good"), undefined);
  assert.match(
    reviewQuestion("Leave the logo intact", true, 1, 80, 48),
    /Leave the logo intact/,
  );
});
test("an editing constraint is not an attachment decision. Explicit prohibitions stay in force", () => {
  const check = (s: string) =>
    restrictedChange(s, "publish_file", "deliverable.png", null);
  assert.equal(check(ruFixture.preserveScene), "review");
  assert.equal(
    check("Do not change the heading. Attach the revised report."),
    "review",
  );
  assert.equal(check("Do not change anything."), "human");
  assert.equal(check(ruFixture.noChanges), "human");
  assert.equal(check("Do not edit other files. Do not attach this."), "human");
  assert.equal(check(ruFixture.keepTitle), "human");
});

test("draft instructions follow capabilities, independent of aliases, and leave approval to policy", () => {
  const profile = { maxInputs: 3, mask: true, useMasks: true };
  const destination = {
    operation: "edit",
    profile,
    model: "one",
  } as Parameters<typeof imageInstructions>[0][number];
  const enabled = imageInstructions([destination], true);
  assert.equal(
    enabled,
    imageInstructions([{ ...destination, model: "two" }], true),
  );
  assert.equal(imageInstructions([], true), "");
  assert.match(enabled, /create_mask/);
  assert.doesNotMatch(enabled, /permission|approval|consent/i);
  assert.doesNotMatch(
    imageInstructions(
      [
        {
          ...destination,
          profile: { ...destination.profile, useMasks: false },
        },
      ],
      true,
    ),
    /create_mask/,
  );
  assert.match(
    imageInstructions([destination], false),
    /verification is unavailable/,
  );
});

test("recovery, steering and attachment restrictions apply to the entire draft set", async () => {
  const { access, original } = fixture();
  const drafts = new ImageDrafts(
    access,
    new ConversationImages([], access.attached),
    async () => {
      throw Error("unexpected attachment");
    },
    3,
    "Create an illustration",
  );
  drafts.restoreAttempts(2);
  drafts.reserve();
  drafts.restoreAttempts(0);
  assert.equal(drafts.remaining, 0);
  const d = await drafts.stage(
    "example.png",
    original,
    "png",
    80,
    48,
    undefined,
    [],
    access.signal,
  );
  drafts.steer("Do not attach files.");
  await drafts.publish(d.markdown);
  assert.equal(access.attached.size, 0);
});

test("padding provides room for a new silhouette. Only changes that reach a boundary are flagged", async () => {
  const { original } = fixture();
  const regions = [{ x: 20, y: 12, width: 40, height: 24 }];
  const tight = await selectionPng(80, 48, { regions });
  const roomy = await selectionPng(80, 48, { regions, padding: 8 });
  assert.ok(roomy.editablePixels > tight.editablePixels);
  const c = createCanvas(80, 48);
  const ctx = c.getContext("2d");
  ctx.drawImage(await loadImage(original), 0, 0);
  ctx.fillStyle = "blue";
  ctx.fillRect(15, 18, 50, 12);
  const candidate = c.toBuffer("image/png");
  const clipped = await protectPixels(original, tight.bytes, candidate);
  assert.deepEqual(
    clipped.contacts.map((s) => s.split(" ")[0]),
    ["left", "right"],
  );
  const safe = await protectPixels(original, roomy.bytes, candidate);
  assert.deepEqual(safe.contacts, []);
  assert.equal(safe.changedPixels, 600);
  assert.deepEqual(
    (await protectPixels(original, tight.bytes, original)).contacts,
    [],
  );
  assert.ok(
    reviewQuestion("Inspect", true, 1, 80, 48, clipped.contacts).includes(
      "left [20,18",
    ),
  );
});

test("source check is private, costs no draft, and verification receives the original plus samples after a correction", async () => {
  const { access, original, output } = fixture();
  const file = (id: string) => ({
    id,
    name: "sensitive-name.png",
    status: "ready" as const,
    mediaType: "image/png",
    size: original.length,
    projectId: null,
    sha256: null,
    readable: false,
  });
  const inventory = new ConversationImages(
    [
      { role: "assistant", attachments: [file("old-scene")] },
      { role: "user", attachments: [file("new-sample")] },
    ],
    new Set(["old-scene", "new-sample"]),
  );
  const seen: { imageId: string; referenceIds?: string[]; question: string }[] =
    [];
  const drafts = new ImageDrafts(
    access,
    inventory,
    async () => {
      throw Error("unexpected attachment");
    },
    3,
    "Preserve the layout",
    async (_signal, request) => {
      seen.push(request);
      return {
        analysis: JSON.stringify(
          seen.length === 1
            ? { missing: true, evidence: "The scene is absent." }
            : {
                checks: [
                  {
                    status: "uncertain",
                    requirement: "layout",
                    evidence: "cropped edge",
                  },
                ],
              },
        ),
      };
    },
  );
  const warning = await drafts.sourceCheck("new-sample", access.signal);
  assert.match(warning!, /old-scene/);
  assert.equal(seen[0].imageId, "new-sample");
  assert.equal(seen[0].referenceIds, undefined);
  assert.doesNotMatch(seen[0].question, /old-scene|sensitive-name/);
  assert.equal(drafts.remaining, 3);
  const a = await drafts.stage(
    "first.png",
    output,
    "png",
    80,
    48,
    "old-scene",
    ["new-sample"],
    access.signal,
  );
  assert.deepEqual(seen[1].referenceIds, ["old-scene", "new-sample"]);
  drafts.steer("Keep the pattern");
  const b = await drafts.stage(
    "last.png",
    original,
    "png",
    80,
    48,
    a.imageId,
    ["old-scene", "new-sample"],
    access.signal,
    ["right edge"],
  );
  assert.equal(b.review.status, "uncertain");
  assert.deepEqual(seen[2].referenceIds, ["old-scene", "new-sample"]);
  assert.match(seen[2].question, /Preserve the layout/);
  assert.match(seen[2].question, /Keep the pattern/);
  assert.match(seen[2].question, /right edge/);
  assert.equal(seen.length, 3);
});

test("revisions compare against the preferred draft, report changed roles and stop stalled repeats", async () => {
  const { access, original, output } = fixture();
  const seen: { imageId: string; referenceIds?: string[]; question: string }[] =
    [];
  const comparisons = [undefined, "worse", "better", "equivalent", undefined];
  const drafts = new ImageDrafts(
    access,
    new ConversationImages([], access.attached),
    async () => {
      throw Error("unexpected attachment");
    },
    6,
    "Edit the design",
    async (_, request) => {
      seen.push(request);
      return {
        analysis: JSON.stringify({
          checks: [
            { requirement: "alignment", status: "fail", evidence: "shifted" },
          ],
          comparison: comparisons[seen.length - 1],
        }),
      };
    },
  );
  const stage = (name: string, src: string, data: Buffer) =>
    drafts.stage(
      name + ".png",
      data,
      "png",
      80,
      48,
      src,
      ["sample"],
      access.signal,
      [],
      { signature: name, unchanged: false },
    );
  const a = await stage("a", "base", original);
  assert.deepEqual(seen[0].referenceIds, ["base", "sample"]);
  assert.match(
    (await drafts.sourceCheck(a.imageId, access.signal, []))!,
    /source roles changed/i,
  );
  assert.equal(
    await drafts.sourceCheck(a.imageId, access.signal, []),
    undefined,
  );
  assert.match(
    (await drafts.sourceCheck("sample", access.signal, ["base"]))!,
    /Earlier base imageId=base/,
  );
  assert.equal(
    await drafts.sourceCheck("base", access.signal, ["sample"]),
    undefined,
  );
  const b = await stage("b", a.imageId, output);
  assert.deepEqual(seen[1].referenceIds, ["base", "sample", a.imageId]);
  assert.match(seen[1].question, /comparison ONLY/);
  assert.equal(b.preferredId, a.imageId);
  assert.match(drafts.previousFailure("b")!, /No progress/);
  const c = await stage("c", b.imageId, original);
  assert.equal(c.comparedWith, a.imageId);
  assert.equal(c.preferredId, c.imageId);
  assert.equal(drafts.previousFailure("c"), undefined);
  const d = await stage("d", c.imageId, output);
  assert.equal(d.preferredId, c.imageId);
  assert.match(d.message, /No progress/);
  drafts.steer("Change the layout");
  assert.equal(drafts.previousFailure("b"), undefined);
  const e = await stage("e", c.imageId, original);
  assert.equal(e.comparedWith, undefined);
  assert.deepEqual(seen[4].referenceIds, ["base", "sample"]);
});

test("mask geometry permits an even-pixel rounding, never a new aspect ratio", () => {
  assert.ok(sameFrame(1536, 1024, 1024, 684));
  assert.ok(sameFrame(1536, 1024, 2512, 1680));
  assert.ok(!sameFrame(1536, 1024, 2512, 1696));
  assert.ok(sameFrame(1024, 684, 3, 2));
  assert.ok(sameFrame(1024, 1536, 684, 1024));
  assert.ok(!sameFrame(1536, 1024, 1024, 705));
  assert.ok(!sameFrame(1536, 1024, 4, 3));
  assert.ok(!sameFrame(40, 40, 40, 39));
});
