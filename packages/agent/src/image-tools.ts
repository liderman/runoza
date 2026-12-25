import { randomUUID } from "node:crypto";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { secretBox } from "@runoza/auth";
import {
  imageProfile,
  MAX_IMAGE_BYTES,
  type ImageProfile,
  type ModelMetadata,
  type ModelOverride,
} from "@runoza/contracts";
import { sql, type Database } from "@runoza/db";
import { requestImage, type ImageInput } from "@runoza/providers";
import type { ConversationImages } from "./conversation-images.ts";
import { dataBlock } from "./tool-output.ts";
import { decodeImage, readRunImage, type ImageAccess } from "./vision.ts";

type Operation = "generate" | "edit";
type Destination = {
  id: string;
  model: string;
  kind: string;
  base_url: string;
  secret_ciphertext: string;
  profile: ImageProfile;
  operation: Operation;
};
export async function imageDestinations(db: Database, org: string) {
  const { rows } = await sql<
    Omit<Destination, "profile"> & {
      metadata: ModelMetadata;
      overrides: ModelOverride;
    }
  >`
  SELECT target.operation,p.id,m.id AS model,p.kind,p.base_url,p.secret_ciphertext,m.metadata,m.overrides
  FROM assistant_settings s
  CROSS JOIN LATERAL (VALUES ('generate',s.generation_provider_id,s.generation_model),('edit',s.edit_provider_id,s.edit_model)) target(operation,provider_id,model)
  JOIN provider_connections p ON p.organization_id=s.organization_id AND p.id=target.provider_id AND p.enabled
  JOIN provider_models m ON m.provider_id=p.id AND m.id=target.model AND m.enabled
  WHERE s.organization_id=${org}::uuid ORDER BY target.operation DESC`.execute(
    db,
  );
  return rows
    .map(({ metadata, overrides, ...v }) => ({
      ...v,
      profile: imageProfile(v.kind, metadata.images, overrides.images),
    }))
    .filter((d) => d.profile[d.operation]);
}
type Params = {
  prompt: string;
  imageId?: string;
  referenceIds?: string[];
  maskId?: string;
  size?: string;
  resolution?: string;
  aspectRatio?: string;
  quality?: string;
  background?: string;
};
const handle = { type: "string", minLength: 36, maxLength: 36 };
const sizePattern = "^[1-9][0-9]{1,3}x[1-9][0-9]{1,3}$";
export function imageParameters(edit: boolean, p: ImageProfile) {
  const properties: Record<string, object> = {
    prompt: {
      type: "string",
      minLength: 1,
      maxLength: 16000,
      description: edit
        ? "Number inputs from 1. Describe the desired result, which features to copy from each sample and what to preserve. Keep exact requested text."
        : "Describe the desired image, composition, style and any exact lettering.",
    },
  };
  if (edit) {
    properties.imageId = {
      ...handle,
      description:
        "Image 1. For edits use the scene to modify, often an earlier assistant result. For new compositions use the first source.",
    };
    if (p.maxInputs > 1)
      properties.referenceIds = {
        type: "array",
        items: handle,
        uniqueItems: true,
        minItems: Math.max(p.minInputs - 1, 1),
        maxItems: p.maxInputs - 1,
        description:
          "Images 2 onward in order. Include the supplied sample when replacing an object in a different image. Exclude imageId and maskId.",
      };
    if (p.mask)
      properties.maskId = {
        ...handle,
        description:
          "Optional same-size PNG mask imageId. Transparent pixels indicate the area to edit.",
      };
  }
  if (p.size)
    properties.size = {
      type: "string",
      ...(p.sizes ? { enum: p.sizes } : { pattern: sizePattern }),
      description:
        "Pixel size WIDTHxHEIGHT. Omit for default size. Do not combine with aspectRatio or resolution.",
    };
  const choice = (
    name: string,
    options: string[] | undefined,
    description: string,
  ) => {
    if (options?.length)
      properties[name] = { type: "string", enum: options, description };
  };
  if (p.api !== "openai") {
    choice(
      "resolution",
      p.resolutions,
      "Resolution tier. Omit when size is supplied.",
    );
    choice(
      "aspectRatio",
      p.aspectRatios,
      "Width to height ratio. Omit when size is supplied.",
    );
  }
  if (p.api !== "chat") {
    choice(
      "quality",
      p.qualities,
      "Rendering quality. Higher values may cost more.",
    );
    choice("background", p.backgrounds, "Output background.");
  }
  return {
    type: "object",
    properties,
    required: edit
      ? ["prompt", "imageId", ...(p.minInputs > 1 ? ["referenceIds"] : [])]
      : ["prompt"],
    additionalProperties: false,
  };
}

const hints: Record<string, string> = {
  IMAGE_UNAVAILABLE:
    "Use an exact imageId attached to this conversation or returned in this run. Check access to the original.",
  IMAGE_DISABLED:
    "The administrator changed or disabled the image model. Start a new turn.",
  IMAGE_SIZE:
    "Use a smaller image, up to 10 MiB and 20 megapixels. Keep all inputs including the mask within 32 MiB. Request a smaller output if necessary.",
  IMAGE_FORMAT:
    "Expected a valid PNG, JPEG or still WebP. The provider must return inline image bytes.",
  IMAGE_MASK:
    "Use a same-size PNG mask with transparent pixels on a mask-capable editor.",
  IMAGE_REFERENCES:
    "Pass the scene once as imageId, distinct sample IDs as referenceIds and a separate maskId. Do not repeat IDs.",
  IMAGE_OPTIONS:
    "Check source count, dimensions and allowed options. Choose pixel size or aspect ratio and resolution, never both.",
  IMAGE_REJECTED:
    "The provider rejected the request. Check the prompt, supported sizes and source image format.",
  IMAGE_CREDITS:
    "The configured image provider has insufficient credits for this request. Do not retry.",
  IMAGE_AUTH: "Check the configured provider credentials and permissions.",
  IMAGE_RATE_LIMIT: "The image service is busy or rate limited. Try later.",
  IMAGE_PROVIDER:
    "The image service failed. The result is unknown. Do not repeat automatically.",
  IMAGE_EMPTY:
    "The provider returned no image. Check model capabilities and content restrictions.",
  IMAGE_TIMEOUT:
    "The image request timed out. The result is unknown. Do not repeat automatically.",
  FILE_QUOTA: "File storage quota reached. No new attachment was saved.",
  IMAGE_SAVE:
    "The generated file could not be saved. Check storage before generating again.",
};

export function creativeImageTool(
  destination: Destination,
  access: ImageAccess,
  save: (
    path: string,
    data: Buffer,
    attach: boolean,
    mediaType: string,
  ) => Promise<string>,
  inventory?: Pick<ConversationImages, "add">,
): AgentTool {
  const { operation, profile: p } = destination;
  const edit = operation === "edit";
  const parameters = imageParameters(edit, p);
  return {
    name: edit ? "edit_image" : "generate_image",
    label: edit ? "Edit image" : "Generate image",
    description: edit
      ? "Edit the image identified by imageId. " +
        (p.maxInputs > 1
          ? "For replacement, pass the scene as imageId and the object sample in referenceIds. For composition, include every requested source in order. "
          : "") +
        "Use exact IDs. Returns a new attachment."
      : "Generate one new image from text and attach it to the answer. Use only for requested image creation. Returns the filename and reusable imageId.",
    parameters,
    replay: "never",
    execute: async (_id, raw, toolSignal) => {
      const signal = toolSignal
        ? AbortSignal.any([toolSignal, access.signal])
        : access.signal;
      let saving = false;
      try {
        const args = raw as Params;
        const {
          prompt,
          imageId,
          referenceIds = [],
          maskId,
          size,
          resolution,
          aspectRatio,
          quality,
          background,
        } = args;
        const ids = edit ? [imageId!, ...referenceIds] : [];
        for (const [key, value] of Object.entries(args)) {
          if (key === "outputFormat") continue;
          const field = parameters.properties[key] as
            | { enum?: string[] }
            | undefined;
          if (
            !field ||
            (field.enum &&
              (typeof value !== "string" || !field.enum.includes(value)))
          )
            throw Error("IMAGE_OPTIONS");
        }
        if (
          edit &&
          (new Set(ids).size !== ids.length || (maskId && ids.includes(maskId)))
        )
          throw Error("IMAGE_REFERENCES");
        if (
          !prompt.trim() ||
          prompt.length > 16000 ||
          (size &&
            (resolution ||
              aspectRatio ||
              (!p.sizes && !new RegExp(sizePattern).test(size)))) ||
          (edit &&
            (!imageId || ids.length < p.minInputs || ids.length > p.maxInputs))
        )
          throw Error("IMAGE_OPTIONS");
        const rechecks: (() => Promise<void>)[] = [];
        const authorize = async () => {
          signal.throwIfAborted();
          const scope = await access.authorize();
          for (const check of rechecks) await check();
          const live = (
            await imageDestinations(access.db, scope.organization_id)
          ).find((d) => d.operation === operation);
          if (
            !live ||
            live.id !== destination.id ||
            live.model !== destination.model ||
            live.kind !== destination.kind ||
            live.base_url !== destination.base_url ||
            live.secret_ciphertext !== destination.secret_ciphertext ||
            JSON.stringify(live.profile) !== JSON.stringify(p)
          )
            throw Error("IMAGE_DISABLED");
          signal.throwIfAborted();
        };
        const inputs: ImageInput[] = [];
        let firstSize = "",
          total = 0;
        async function read(id: string, mask = false) {
          const { bytes, recheck } = await readRunImage(
            { ...access, signal },
            id,
          );
          rechecks.push(recheck);
          total += bytes.length;
          if (total > 32 * 1024 * 1024) throw Error("IMAGE_SIZE");
          const { width, height, format, image } = await decodeImage(bytes);
          const geometry = width + "x" + height;
          if (!firstSize) firstSize = geometry;
          if (mask) {
            if (!p.mask || firstSize !== geometry || format !== "png")
              throw Error("IMAGE_MASK");
            const { createCanvas } = await import("@napi-rs/canvas");
            const ctx = createCanvas(width, height).getContext("2d");
            ctx.drawImage(image, 0, 0);
            if (
              !ctx
                .getImageData(0, 0, width, height)
                .data.some((v, i) => i % 4 === 3 && v === 0)
            )
              throw Error("IMAGE_MASK");
          } else if (
            Math.min(width, height) < (p.minEdge ?? 1) ||
            Math.max(width, height) > (p.maxEdge ?? 16384) ||
            width * height > (p.maxPixels ?? 20000000)
          )
            throw Error("IMAGE_OPTIONS");
          return { bytes, format };
        }
        for (const id of ids) inputs.push(await read(id));
        const mask = maskId ? await read(maskId, true) : undefined;
        await authorize();
        const bytes = await requestImage(
          {
            ...destination,
            key: secretBox(access.key).open(
              destination.secret_ciphertext,
              "provider:" + destination.id,
            ),
          },
          {
            model: destination.model,
            api: p.api,
            textOutput: p.textOutput,
            inputs,
            mask,
            prompt,
            size,
            aspectRatio,
            resolution,
            quality,
            background,
            outputFormat:
              p.api === "openrouter"
                ? ["png", "jpeg", "webp"].find((f) => p.formats?.includes(f))
                : undefined,
          },
          signal,
          MAX_IMAGE_BYTES,
        );
        const { width, height, format } = await decodeImage(bytes);
        await authorize();
        const name =
          (edit ? "edited-" : "image-") +
          randomUUID().slice(0, 12) +
          "." +
          format;
        saving = true;
        const id = await save(name, bytes, true, "image/" + format);
        access.attached.add(id);
        inventory?.add(id, name, width, height, bytes.length);
        return {
          content: [
            dataBlock({
              imageId: id,
              exportPath: "attachment:" + id,
              name,
              width,
              height,
              attached: true,
              message:
                "Delivered to chat. Count this toward the requested number of images.",
              markdown: "![image](" + name + ")",
            }),
          ],
          details: {},
        };
      } catch (error) {
        signal.throwIfAborted();
        const code =
          error instanceof Error && Object.hasOwn(hints, error.message)
            ? error.message
            : saving
              ? "IMAGE_SAVE"
              : "IMAGE_UNAVAILABLE";
        return {
          isError: true,
          content: [{ type: "text", text: code + ". " + hints[code] }],
          details: {},
        };
      }
    },
  };
}
