// Official Chat Completions routes. Keep wire behavior tied to exact endpoints,
// never to the editable display name or a substring of a custom gateway URL.
export const services = [
  {
    id: "tencent-intl",
    name: "Tencent Cloud · TokenHub International",
    baseUrl: "https://tokenhub-intl.tencentcloudmaas.com/v1",
    docs: "https://www.tencentcloud.com/document/product/1300/79733",
  },
  {
    id: "morph",
    name: "Morph",
    baseUrl: "https://api.morphllm.com/v1",
    docs: "https://docs.morphllm.com/general-inference",
  },
  {
    id: "fireworks-ai",
    name: "Fireworks AI",
    baseUrl: "https://api.fireworks.ai/inference/v1",
    docs: "https://docs.fireworks.ai/tools-sdks/openai-compatibility",
  },
  {
    id: "deepinfra",
    name: "DeepInfra",
    baseUrl: "https://api.deepinfra.com/v1/openai",
    docs: "https://docs.deepinfra.com/chat/overview",
  },
  {
    id: "togetherai",
    name: "Together AI",
    baseUrl: "https://api.together.ai/v1",
    docs: "https://docs.together.ai/docs/administration/api-keys",
  },
  {
    id: "openai",
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    docs: "https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create",
  },
  {
    id: "google-vertex",
    name: "Google Vertex AI",
    baseUrl:
      "https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/endpoints/openapi",
    docs: "https://docs.cloud.google.com/vertex-ai/generative-ai/docs/samples/generativeaionvertexai-gemini-chat-completions-non-streaming",
    parameter: "project",
    manual: true,
  },
  {
    id: "minimax",
    name: "MiniMax",
    baseUrl: "https://api.minimax.io/v1",
    docs: "https://platform.minimax.io/docs/api-reference/text-openai-api",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com",
    docs: "https://api-docs.deepseek.com/",
  },
  {
    id: "modular",
    name: "ModelRun · Modular Cloud",
    baseUrl: "https://api.modular.com/v1",
    docs: "https://docs.modular.com/quickstart",
  },
  {
    id: "cloudflare-workers-ai",
    name: "Cloudflare Workers AI",
    baseUrl: "https://api.cloudflare.com/client/v4/accounts/{account}/ai/v1",
    docs: "https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/",
    parameter: "account",
  },
  {
    id: "upstage",
    name: "Upstage · Solar",
    baseUrl: "https://api.upstage.ai/v1",
    docs: "https://console.upstage.ai/docs/capabilities/generate/chat",
  },
  {
    id: "wandb",
    name: "CoreWeave · W&B Inference",
    baseUrl: "https://api.inference.wandb.ai/v1",
    docs: "https://docs.coreweave.com/products/inference/serverless",
  },
  {
    id: "cohere",
    name: "Cohere",
    baseUrl: "https://api.cohere.ai/compatibility/v1",
    docs: "https://docs.cohere.com/v2/docs/compatibility-api",
  },
  {
    id: "baidu",
    name: "Baidu Qianfan",
    baseUrl: "https://qianfan.baidubce.com/v2",
    docs: "https://cloud.baidu.com/doc/qianfan-api/s/vmwbl43ut",
  },
  {
    id: "sail",
    name: "Sail Research",
    baseUrl: "https://api.sailresearch.com/v1",
    docs: "https://docs.sailresearch.com/api-reference/chat-completions-api/create-a-chat-completion",
  },
  {
    id: "wafer.ai",
    name: "Wafer",
    baseUrl: "https://pass.wafer.ai/v1",
    docs: "https://docs.wafer.ai/serverless",
  },
  {
    id: "parasail",
    name: "Parasail",
    baseUrl: "https://api.parasail.io/v1",
    docs: "https://www.parasail.io/blog/what-are-elastic-endpoints",
  },
  {
    id: "doubleword",
    name: "Doubleword",
    baseUrl: "https://api.doubleword.ai/v1",
    docs: "https://docs.doubleword.ai/inference-api/realtime-inference",
  },
  {
    id: "mistral",
    name: "Mistral AI",
    baseUrl: "https://api.mistral.ai/openai/v1",
    docs: "https://docs.mistral.ai/inference/conversations/chat-completion",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    docs: "https://openrouter.ai/docs/quickstart",
  },
  {
    id: "google",
    name: "Google Gemini API · AI Studio",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    docs: "https://ai.google.dev/gemini-api/docs/openai",
  },
  {
    id: "anthropic",
    name: "Anthropic · Claude",
    baseUrl: "https://api.anthropic.com/v1",
    docs: "https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk",
  },
  {
    id: "groq",
    name: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    docs: "https://console.groq.com/docs/openai",
  },
  {
    id: "nvidia",
    name: "NVIDIA NIM",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    docs: "https://build.nvidia.com/",
  },
  {
    id: "alibaba",
    name: "Alibaba Cloud · Qwen (International)",
    baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    docs: "https://docs.modelstudio.console.alibabacloud.com/en/model-studio/base-url",
  },
  {
    id: "amazon-bedrock",
    name: "Amazon Bedrock",
    baseUrl: "https://bedrock-runtime.{region}.amazonaws.com/openai/v1",
    docs: "https://docs.aws.amazon.com/bedrock/latest/userguide/inference-chat-completions.html",
    parameter: "region",
    manual: true,
  },
  {
    id: "xai",
    name: "xAI · Grok",
    baseUrl: "https://api.x.ai/v1",
    docs: "https://docs.grok.com/developers/rest-api-reference/inference/chat-completions",
  },
  {
    id: "zai",
    name: "Z.ai · GLM",
    baseUrl: "https://api.z.ai/api/paas/v4",
    docs: "https://docs.z.ai/guides/overview/quick-start",
  },
  {
    id: "azure",
    name: "Microsoft Azure OpenAI",
    baseUrl: "https://{resource}.openai.azure.com/openai/v1",
    docs: "https://learn.microsoft.com/en-us/azure/developer/ai/how-to/switching-endpoints",
    parameter: "resource",
    manual: true,
  },
] as const;
export type Service = (typeof services)[number];

const endpoints = new Map<string, Service>();
const templates: { service: Service; pattern: RegExp }[] = [];
for (const service of services) {
  if ("parameter" in service) {
    const [before, after] = service.baseUrl.split(/{\w+}/);
    const escape = (part: string) => part.replaceAll(".", "\\.");
    templates.push({
      service,
      pattern: new RegExp(
        "^" +
          escape(before!) +
          "[a-zA-Z0-9][a-zA-Z0-9-]*" +
          escape(after!) +
          "$",
      ),
    });
  } else endpoints.set(service.baseUrl, service);
}
export function serviceFor(base: string) {
  const url = base.replace(/\/$/, "");
  return (
    endpoints.get(url) ??
    templates.find(({ pattern }) => pattern.test(url))?.service
  );
}
export function manualCatalog(base: string) {
  const service = serviceFor(base);
  return Boolean(service && "manual" in service);
}
