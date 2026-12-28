import { providerHeaders } from "./identity.ts";
import type { Connection } from "./index.ts";
import { boundedJson } from "./image-catalog.ts";

export type ImageInput = { bytes: Buffer; format: string };
export type ImageRequest = {
  model: string;
  api: "openai" | "openrouter" | "chat";
  textOutput?: boolean;
  prompt: string;
  inputs: ImageInput[];
  mask?: ImageInput;
  size?: string;
  aspectRatio?: string;
  resolution?: string;
  quality?: string;
  background?: string;
  outputFormat?: string;
};
function reference(image: ImageInput) {
  return {
    type: "image_url",
    image_url: {
      url:
        "data:image/" +
        image.format +
        ";base64," +
        image.bytes.toString("base64"),
    },
  };
}
function append(form: FormData, name: string, image: ImageInput, i: number) {
  form.append(
    name,
    new Blob([new Uint8Array(image.bytes)], { type: "image/" + image.format }),
    "input-" + i + "." + image.format,
  );
}

export function imagePayload(r: ImageRequest) {
  const { model, prompt, inputs, mask, api, size, quality, background } = r;
  if (mask && (!inputs.length || api !== "openai")) throw Error("IMAGE_MASK");
  const args = {
    model,
    prompt,
    size,
    quality,
    background,
    n: 1,
    output_format: r.outputFormat,
  };
  if (api === "chat") {
    return {
      path: "/chat/completions",
      body: JSON.stringify({
        model,
        modalities: r.textOutput ? ["image", "text"] : ["image"],
        messages: [
          {
            role: "user",
            content: [{ type: "text", text: prompt }, ...inputs.map(reference)],
          },
        ],
        image_config:
          r.aspectRatio || r.resolution
            ? { aspect_ratio: r.aspectRatio, image_size: r.resolution }
            : undefined,
      }),
    };
  }
  if (api === "openrouter") {
    return {
      path: "/images",
      body: JSON.stringify({
        ...args,
        resolution: r.resolution,
        aspect_ratio: r.aspectRatio,
        input_references: inputs.length ? inputs.map(reference) : undefined,
        response_format: "b64_json",
      }),
    };
  }
  // GPT Image always returns base64 and rejects response_format.
  const params = {
    ...args,
    response_format: /^(?:openai\/)?gpt-image-/.test(model)
      ? undefined
      : "b64_json",
  };
  if (!inputs.length)
    return { path: "/images/generations", body: JSON.stringify(params) };
  const body = new FormData();
  for (const [k, v] of Object.entries(params))
    if (v !== undefined) body.append(k, String(v));
  inputs.forEach((v, i) =>
    append(body, inputs.length === 1 ? "image" : "image[]", v, i),
  );
  if (mask) append(body, "mask", mask, 0);
  return { path: "/images/edits", body };
}

export async function requestImage(
  c: Connection,
  request: ImageRequest,
  signal: AbortSignal,
  maxBytes: number,
) {
  const { path, body } = imagePayload(request);
  const timeout = AbortSignal.timeout(600000);
  const combined = AbortSignal.any([signal, timeout]);
  try {
    const res = await fetch(c.base_url + path, {
      method: "POST",
      body,
      redirect: "error",
      signal: combined,
      headers: {
        ...(typeof body === "string"
          ? { "content-type": "application/json" }
          : {}),
        ...providerHeaders(c),
      },
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw Error(
        [401, 403].includes(res.status)
          ? "IMAGE_AUTH"
          : res.status === 402
            ? "IMAGE_CREDITS"
            : res.status === 429
              ? "IMAGE_RATE_LIMIT"
              : [408, 504].includes(res.status)
                ? "IMAGE_TIMEOUT"
                : [400, 413, 422].includes(res.status)
                  ? "IMAGE_REJECTED"
                  : "IMAGE_PROVIDER",
      );
    }
    const response = (await boundedJson(
      res,
      Math.ceil(maxBytes / 3) * 4 + 1024 * 1024,
    )) as {
      data?: { b64_json?: string; url?: string }[];
      choices?: { message?: { images?: { image_url?: { url?: string } }[] } }[];
    };
    // Never follow a provider-supplied link or place a data URI in chat history.
    const data = response?.data?.[0];
    const raw =
      data?.b64_json ??
      data?.url ??
      response?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
    if (!raw || typeof raw !== "string") throw Error("IMAGE_EMPTY");
    const encoded = raw.replace(/^data:image\/(?:jpeg|png|webp);base64,/i, "");
    if (!encoded.length || !/^[a-zA-Z0-9+/]+={0,2}$/.test(encoded))
      throw Error("IMAGE_FORMAT");
    const bytes = Buffer.from(encoded, "base64");
    if (bytes.length > maxBytes) throw Error("IMAGE_SIZE");
    return bytes;
  } catch (e) {
    signal.throwIfAborted();
    if (timeout.aborted) throw Error("IMAGE_TIMEOUT");
    if (e instanceof Error && /^IMAGE_[A-Z_]+$/.test(e.message)) throw e;
    throw Error("IMAGE_PROVIDER");
  }
}
