import type {
  AssistantMessage,
  Model,
  TranscriptContext,
} from "@earendil-works/pi-ai";
import { serviceFor } from "./services.ts";

type GoogleChunk = {
  choices?: {
    delta?: {
      tool_calls?: {
        id?: string;
        index?: number;
        extra_content?: { google?: { thought_signature?: string } };
      }[];
    };
  }[];
};

// Pi's OpenAI adapter exposes the original parsed event but drops Google's
// tool-call extension. Preserve it on the tool, scoped to this route and model.
// Never put a signature into model-visible prompts or tool arguments.
function googleTools(
  model: Model<"openai-completions">,
  context: TranscriptContext,
) {
  const prefix = JSON.stringify([model.baseUrl, model.id]) + ":";
  const history = new Map<string, string>();
  for (const message of context.messages) {
    if (message.role !== "assistant" || message.model !== model.id) continue;
    for (const part of message.content)
      if (part.type === "toolCall" && part.thoughtSignature?.startsWith(prefix))
        history.set(part.id, part.thoughtSignature.slice(prefix.length));
  }
  const slots = new Map<number, { id?: string; signature?: string }>();
  return {
    observe(chunk: unknown) {
      const calls = (chunk as GoogleChunk)?.choices?.[0]?.delta?.tool_calls;
      if (!Array.isArray(calls)) return;
      for (const [i, call] of calls.entries()) {
        const index = call.index ?? i;
        const slot = slots.get(index) ?? {};
        if (call.id) slot.id = call.id;
        const signature = call.extra_content?.google?.thought_signature;
        if (typeof signature === "string" && signature)
          slot.signature = signature;
        slots.set(index, slot);
      }
    },
    save(message: AssistantMessage) {
      for (const { id, signature } of slots.values()) {
        if (!id || !signature) continue;
        const part = message.content.find(
          (p) => p.type === "toolCall" && p.id === id,
        );
        if (part?.type === "toolCall")
          part.thoughtSignature = prefix + signature;
      }
    },
    restore(call: Record<string, unknown>) {
      const value = typeof call.id === "string" && history.get(call.id);
      if (value) call.extra_content = { google: { thought_signature: value } };
    },
  };
}

export function chatCompatibility(
  model: Model<"openai-completions">,
  context: TranscriptContext,
) {
  const id = serviceFor(model.baseUrl)?.id;
  const google =
    id === "google" || id === "google-vertex"
      ? googleTools(model, context)
      : undefined;
  return {
    google,
    payload(body: Record<string, unknown>) {
      if (!id) return body;
      if (
        (id === "openai" || id === "azure") &&
        body.max_tokens !== undefined
      ) {
        body.max_completion_tokens = body.max_tokens;
        delete body.max_tokens;
      }
      if (
        [
          "cohere",
          "cloudflare-workers-ai",
          "amazon-bedrock",
          "mistral",
        ].includes(id)
      )
        delete body.stream_options;
      if (Array.isArray(body.messages)) {
        for (const message of body.messages) {
          if (message.role !== "assistant") continue;
          if (google && Array.isArray(message.tool_calls))
            for (const call of message.tool_calls) google.restore(call);
          if (id === "deepseek" && Array.isArray(body.tools))
            message.reasoning_content ??= "";
        }
        // Gemini accepts instructions at the start. Runóza may append separate
        // timestamp and turn-budget system messages after user/tool messages.
        if (google) {
          const system = body.messages.filter(
            (m) => m.role === "system" && typeof m.content === "string",
          );
          if (system.length)
            body.messages = [
              {
                role: "system",
                content: system.map((m) => m.content).join("\n\n"),
              },
              ...body.messages.filter((m) => !system.includes(m)),
            ];
        }
      }
      return body;
    },
  };
}
