import type { AgentTool } from "@earendil-works/pi-agent-core";
import { decodeImage, readRunImage, type ImageAccess } from "./vision.ts";
import { dataBlock } from "./tool-output.ts";
import { MAX_IMAGE_BYTES } from "@runoza/contracts";

type Point = { x: number; y: number };
type Region = Point & { width: number; height: number };
type Selection = {
  imageId: string;
  regions?: Region[];
  polygon?: Point[];
  feather?: number;
  padding?: number;
};
const pixel = { type: "integer", minimum: 0, maximum: 16384 };
const point = {
  x: { ...pixel, description: "Pixels from the left edge." },
  y: { ...pixel, description: "Pixels from the top edge." },
};
const rect = {
  ...point,
  width: { ...pixel, minimum: 1, description: "Rectangle width in pixels." },
  height: { ...pixel, minimum: 1, description: "Rectangle height in pixels." },
};
const object = (properties: object) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const invalid = () => {
  throw Error("IMAGE_REGION");
};

export async function selectionPng(
  width: number,
  height: number,
  selection: Omit<Selection, "imageId">,
) {
  const { createCanvas } = await import("@napi-rs/canvas");
  const { regions = [], polygon = [], feather = 0, padding = 0 } = selection;
  const inside = ({ x, y }: Point) =>
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x <= width &&
    y <= height;
  if (
    !Number.isInteger(padding) ||
    padding < 0 ||
    padding > Math.max(width, height) ||
    !Number.isInteger(feather) ||
    feather < 0 ||
    feather > 128 ||
    regions.length > 32 ||
    (polygon.length && (polygon.length < 3 || polygon.length > 256)) ||
    (!regions.length && !polygon.length)
  )
    invalid();
  const shape = createCanvas(width, height);
  const c = shape.getContext("2d");
  if (padding) {
    c.lineWidth = 2 * padding;
    c.lineJoin = "round";
  }
  for (const r of regions) {
    if (
      !inside(r) ||
      !inside({ x: r.x + r.width, y: r.y + r.height }) ||
      r.width <= 0 ||
      r.height <= 0
    )
      invalid();
    c.fillRect(r.x, r.y, r.width, r.height);
    if (padding) c.strokeRect(r.x, r.y, r.width, r.height);
  }
  if (polygon.length) {
    c.beginPath();
    for (const [i, p] of polygon.entries()) {
      if (!inside(p)) invalid();
      if (i) c.lineTo(p.x, p.y);
      else c.moveTo(p.x, p.y);
    }
    c.closePath();
    c.fill();
    if (padding) c.stroke();
  }
  // Start opaque, then punch out the union. Blur only the boundary so
  // providers requiring at least one fully transparent pixel can use it.
  const canvas = createCanvas(width, height),
    ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "destination-out";
  if (feather) ctx.filter = "blur(" + feather / 3 + "px)";
  ctx.drawImage(shape, 0, 0);
  const pixels = ctx.getImageData(0, 0, width, height).data;
  let clear = 0,
    protectedCount = 0;
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] === 0) clear++;
    else if (pixels[i] === 255) protectedCount++;
  }
  if (!clear || !protectedCount) invalid();
  return {
    bytes: await canvas.encode("png"),
    editablePixels: width * height - protectedCount,
  };
}

export function maskTool(
  access: ImageAccess,
  masks: Map<string, string>,
): AgentTool {
  return {
    name: "create_mask",
    label: "Create image mask",
    replay: "never",
    description:
      "Select only what may change in a local edit. Give rectangles or a polygon in original pixels (union). Include space for the new layout, shadows and removed objects. Returns a private transparent PNG maskId for edit_image on this imageId.",
    parameters: {
      type: "object",
      properties: {
        imageId: {
          type: "string",
          minLength: 36,
          maxLength: 36,
          description:
            "Exact base image or draft ID. Use its original dimensions.",
        },
        regions: {
          type: "array",
          minItems: 1,
          maxItems: 32,
          items: object(rect),
          description: "Editable rectangles, each inside the base.",
        },
        polygon: {
          type: "array",
          minItems: 3,
          maxItems: 256,
          items: object(point),
          description: "Ordered vertices of a closed editable outline.",
        },
        padding: {
          ...pixel,
          description:
            "Extra editable margin in pixels around each shape before feathering. Allow breathing room for whole-object replacements. Default 0.",
        },
        feather: {
          type: "integer",
          minimum: 0,
          maximum: 128,
          description: "Soften the boundary by this many pixels. Default 0.",
        },
      },
      required: ["imageId"],
      additionalProperties: false,
    },
    async execute(_id, raw, signal) {
      const params = raw as Selection;
      let dimensions = "";
      try {
        const { bytes, recheck } = await readRunImage(access, params.imageId);
        const { width, height } = await decodeImage(bytes);
        dimensions = width + "x" + height;
        const output = await selectionPng(width, height, params);
        await recheck();
        signal?.throwIfAborted();
        const maskId = access.images.stage(output.bytes);
        masks.set(maskId, params.imageId);
        return {
          content: [
            dataBlock({
              maskId,
              imageId: params.imageId,
              width,
              height,
              editablePixels: output.editablePixels,
              protectedPixels: width * height - output.editablePixels,
            }),
          ],
          details: {},
        };
      } catch (e) {
        signal?.throwIfAborted();
        access.signal.throwIfAborted();
        const code = e instanceof Error ? e.message : "";
        const text =
          code === "IMAGE_REGION"
            ? "IMAGE_REGION. Supply regions or a polygon inside " +
              dimensions +
              ". Leave both an editable interior and a protected area. Reduce feather for small details."
            : code === "IMAGE_STORAGE"
              ? "IMAGE_STORAGE. Draft storage is full. Use existing results."
              : "IMAGE_UNAVAILABLE. Use an accessible base imageId.";
        return {
          isError: true,
          content: [{ type: "text", text }],
          details: {},
        };
      }
    },
  };
}

// Measure where a sustained change meets a selection contour. This is
// evidence for visual inspection, not proof of clipping (an intentional
// paint boundary could have exactly the same contrast).
function boundaryChanges(
  width: number,
  height: number,
  alpha: Uint8ClampedArray,
  source: Uint8ClampedArray,
  next: Uint8ClampedArray,
) {
  const short = Math.min(width, height);
  const reach = Math.max(2, Math.round(short * 0.015));
  const minimum = Math.max(8, Math.round(short * 0.025));
  const edges = ["left", "right", "top", "bottom"].map((side) => ({
    side,
    count: 0,
    x: width,
    y: height,
    right: 0,
    bottom: 0,
  }));
  const contrast = (
    a: Uint8ClampedArray,
    i: number,
    b: Uint8ClampedArray,
    j: number,
  ) =>
    Math.abs(a[i] - b[j]) +
    Math.abs(a[i + 1] - b[j + 1]) +
    Math.abs(a[i + 2] - b[j + 2]);
  const check = (
    side: number,
    x: number,
    y: number,
    offset: number,
    room: number,
  ) => {
    const at = (y * width + x) * 4;
    if (alpha[at + offset + 3] < 128 || room < 2) return;
    const step = Math.min(reach, room);
    const inside = at - offset * step;
    const distance =
      side < 2
        ? side === 0
          ? x
          : width - 1 - x
        : side === 2
          ? y
          : height - 1 - y;
    const outside = at + offset * Math.min(distance, step);
    // Compare the editable side with the original on both sides. A
    // pre-existing contour or an unchanged patch alone is not a new seam.
    if (
      alpha[inside + 3] >= 128 ||
      alpha[outside + 3] < 128 ||
      contrast(source, inside, next, inside) < 3 * 32 ||
      contrast(source, outside, next, inside) < 3 * 32
    )
      return;
    const e = edges[side];
    e.count++;
    e.x = Math.min(e.x, x);
    e.y = Math.min(e.y, y);
    e.right = Math.max(e.right, x);
    e.bottom = Math.max(e.bottom, y);
  };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x) + 3;
      if (alpha[i] >= 128) continue;
      if (x && alpha[i - 4] >= 128) check(0, x, y, -4, width - x - 1);
      if (x + 1 < width && alpha[i + 4] >= 128) check(1, x, y, 4, x);
      if (y && alpha[i - width * 4] >= 128)
        check(2, x, y, -width * 4, height - y - 1);
      if (y + 1 < height && alpha[i + width * 4] >= 128)
        check(3, x, y, width * 4, y);
    }
  return edges
    .filter((e) => e.count >= minimum)
    .map(
      (e) =>
        e.side +
        " [" +
        e.x +
        "," +
        e.y +
        " – " +
        e.right +
        "," +
        e.bottom +
        "]",
    );
}

// Services round image edges to a pixel grid. Limit the displacement on the
// smaller frame to half a 16-pixel block and the aspect drift to 0.5%.
export function sameFrame(w: number, h: number, width: number, height: number) {
  const delta = Math.abs(w * height - h * width);
  return (
    delta <= 8 * Math.max(w, h, width, height) &&
    delta <= 0.005 * Math.max(w * height, h * width)
  );
}

// A provider may treat a mask as a suggestion. The final composition uses
// the original outside the selection, independent of the inference backend.
export async function protectPixels(
  base: Buffer,
  mask: Buffer,
  candidate: Buffer,
) {
  const { createCanvas } = await import("@napi-rs/canvas");
  const a = await decodeImage(base),
    m = await decodeImage(mask),
    b = await decodeImage(candidate);
  const { width, height } = a;
  if (
    width !== m.width ||
    height !== m.height ||
    !sameFrame(width, height, b.width, b.height)
  )
    throw Error("IMAGE_GEOMETRY");
  const canvas = createCanvas(width, height);
  const c = canvas.getContext("2d");
  const pixels = (image: typeof a.image) => {
    c.clearRect(0, 0, width, height);
    c.drawImage(image, 0, 0, width, height);
    return c.getImageData(0, 0, width, height);
  };
  const out = pixels(a.image),
    alpha = pixels(m.image).data,
    next = pixels(b.image).data;
  const contacts = boundaryChanges(width, height, alpha, out.data, next);
  let protectedPixels = 0,
    changedPixels = 0;
  for (let i = 0; i < next.length; i += 4) {
    const keep = alpha[i + 3];
    if (keep === 255) {
      protectedPixels++;
      continue;
    }
    let changed = false;
    for (let k = i; k < i + 4; k++) {
      const before = out.data[k];
      out.data[k] = Math.round((keep * before + (255 - keep) * next[k]) / 255);
      changed ||= before !== out.data[k];
    }
    if (changed) changedPixels++;
  }
  c.putImageData(out, 0, 0);
  const bytes = await canvas.encode("png");
  if (bytes.length > MAX_IMAGE_BYTES) throw Error("IMAGE_SIZE");
  return { bytes, changedPixels, protectedPixels, contacts };
}
