---
title: LLM providers and API endpoints
sidebar:
  label: API providers
description: Connect cloud chat models to Runóza. Find the right key, base URL and model ID and test a reply.
---

A system administrator can connect a cloud chat API directly. Provider names in the tables link to official setup instructions. Check service availability in your server region, pricing and data handling before connecting.

## Connect and test

1. Open **Settings → Model providers → Add provider**. Search **Provider preset** by name or URL. For your own gateway choose **Custom server / LiteLLM** and [enter its base URL](guide:models/#add-a-connection).
2. If an extra field appears, enter its value from the provider console. Runóza replaces the text in braces in the URL. Verify the domain, paste the key without the `Bearer` prefix and choose **Save provider**. Changing the preset clears the key field.
3. Connection checks open after saving. To return later, click **Test** next to the provider. **Test catalog** checks the list where discovery is available. A public catalog can respond even when generation access is missing. Choose a model or enter its ID and click **Test reply**. Runóza sends `Reply with OK.` once with a 256-token limit, without history or tools. Your provider may charge for this request. A successful check confirms receipt of text.
4. Choose **Manage models** and enable the model. If missing, use **Add by ID**, select the connection, enter the same ID, add and enable the entry. Testing does not add a model. Check [other capabilities](guide:capabilities/) separately.

## Models by ID

Runóza skips discovery for these presets. Add the ID manually.

<div class="provider-directory">

| Preset and base URL | Setup |
| --- | --- |
| [Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/inference-chat-completions.html)<br />`https://bedrock-runtime.{region}.amazonaws.com/openai/v1` | Enter a region such as `us-east-1`, a Bedrock API key and a model supporting Chat Completions on Bedrock Runtime. IAM key pairs are unsupported here. |
| [Google Vertex AI](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/samples/generativeaionvertexai-gemini-chat-completions-non-streaming)<br />`https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/endpoints/openapi` | Enter a project ID, Google Cloud OAuth access token and `google/…` model ID. The preset uses `global`. Renew the token before expiry or use a gateway with token refresh. |
| [Microsoft Azure OpenAI](https://learn.microsoft.com/en-us/azure/developer/ai/how-to/switching-endpoints)<br />`https://{resource}.openai.azure.com/openai/v1` | Enter the resource name and its key. Use the Azure deployment name for the model ID. |

</div>

## Chat providers

<div class="provider-directory">

| Preset and base URL | Setup |
| --- | --- |
| [Baidu Qianfan](https://cloud.baidu.com/doc/qianfan-api/s/vmwbl43ut)<br />`https://qianfan.baidubce.com/v2` | Create an API key for a Qianfan V2 application with access to the model. |
| [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/)<br />`https://api.cloudflare.com/client/v4/accounts/{account}/ai/v1` | Enter the 32-digit hexadecimal account ID and a Workers AI token. Keep the full model ID, including `@cf/` when present. |
| [Cohere](https://docs.cohere.com/v2/docs/compatibility-api)<br />`https://api.cohere.ai/compatibility/v1` | Use a Cohere key and a model with Chat support. Discovery uses the Cohere API. |
| [CoreWeave · W&B Inference](https://docs.coreweave.com/products/inference/serverless)<br />`https://api.inference.wandb.ai/v1` | Use a W&B key with Serverless Inference access. |
| [DeepInfra](https://docs.deepinfra.com/chat/overview)<br />`https://api.deepinfra.com/v1/openai` | Keep the publisher and case in `publisher/model`. |
| [DeepSeek](https://api-docs.deepseek.com/)<br />`https://api.deepseek.com` | Copy the current API ID. The preset omits `/v1`. |
| [Doubleword](https://docs.doubleword.ai/inference-api/realtime-inference)<br />`https://api.doubleword.ai/v1` | Use Realtime Inference access and check rate limits. |
| [Fireworks AI](https://docs.fireworks.ai/tools-sdks/openai-compatibility)<br />`https://api.fireworks.ai/inference/v1` | Keep the full model or deployment path, including `accounts/…`. |
| [MiniMax](https://platform.minimax.io/docs/api-reference/text-openai-api)<br />`https://api.minimax.io/v1` | Use an international API key for text generation. |
| [Mistral AI](https://docs.mistral.ai/inference/conversations/chat-completion)<br />`https://api.mistral.ai/openai/v1` | OpenAI compatibility is in preview. Discovery uses `/v1/models`. |
| [ModelRun · Modular Cloud](https://docs.modular.com/quickstart)<br />`https://api.modular.com/v1` | Use a Modular key and the shared endpoint model ID from Playground. |
| [Morph](https://docs.morphllm.com/general-inference)<br />`https://api.morphllm.com/v1` | Choose a chat model from General inference. |
| [OpenAI](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)<br />`https://api.openai.com/v1` | Use a project key and a model that supports Chat Completions. |
| [Parasail](https://www.parasail.io/blog/what-are-elastic-endpoints)<br />`https://api.parasail.io/v1` | Enter an active model ID from Parasail. |
| [Sail Research](https://docs.sailresearch.com/api-reference/chat-completions-api/create-a-chat-completion)<br />`https://api.sailresearch.com/v1` | Choose a Chat Completions model ID from Sail. |
| [Tencent Cloud · TokenHub International](https://www.tencentcloud.com/document/product/1300/79733)<br />`https://tokenhub-intl.tencentcloudmaas.com/v1` | Use an international TokenHub key and its model ID. |
| [Together AI](https://docs.together.ai/docs/administration/api-keys)<br />`https://api.together.ai/v1` | Use a Together serverless model ID. |
| [Upstage · Solar](https://console.upstage.ai/docs/capabilities/generate/chat)<br />`https://api.upstage.ai/v1` | Use an Upstage console key and a Solar chat ID. |
| [Wafer](https://docs.wafer.ai/serverless)<br />`https://pass.wafer.ai/v1` | Copy the case-sensitive ID from the Serverless catalog. |

</div>

## More cloud APIs

<div class="provider-directory">

| Preset and base URL | Setup |
| --- | --- |
| [Alibaba Cloud · Qwen (International)](https://docs.modelstudio.console.alibabacloud.com/en/model-studio/base-url)<br />`https://dashscope-intl.aliyuncs.com/compatible-mode/v1` | Use a Model Studio international key and a model from the same region. |
| [Anthropic · Claude](https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk)<br />`https://api.anthropic.com/v1` | Uses Claude’s OpenAI compatibility layer with its own limits. Anthropic recommends native Messages for production. |
| [Google Gemini API · AI Studio](https://ai.google.dev/gemini-api/docs/openai)<br />`https://generativelanguage.googleapis.com/v1beta/openai` | Use an AI Studio key. Omit `models/` in the ID. Discovery uses the Gemini API. |
| [Groq](https://console.groq.com/docs/openai)<br />`https://api.groq.com/openai/v1` | Use a GroqCloud key and an active chat model. |
| [NVIDIA NIM](https://build.nvidia.com/)<br />`https://integrate.api.nvidia.com/v1` | For NVIDIA-hosted models, check availability in the server region. |
| [OpenRouter](https://openrouter.ai/docs/quickstart)<br />`https://openrouter.ai/api/v1` | Separate connection type. Keep the author prefix in the ID. OpenRouter routes the request. |
| [xAI · Grok](https://docs.grok.com/developers/rest-api-reference/inference/chat-completions)<br />`https://api.x.ai/v1` | Check that the model still supports Chat Completions. xAI marks this API as deprecated. |
| [Z.ai · GLM](https://docs.z.ai/guides/overview/quick-start)<br />`https://api.z.ai/api/paas/v4` | Use a standard API key. Coding Plan uses a separate endpoint. |

</div>

## Troubleshooting

- **Key rejected.** Check region, permissions and expiry. Confirm API access and billing with the provider.
- **Catalog unavailable.** If the URL and key are correct, try the exact model ID. Presets use streaming Chat Completions. Responses-only models need a compatible gateway.
- **No text within 256 tokens.** Reasoning can consume the check’s output budget. Try a regular conversation with a [configured output limit](guide:models/#check-the-model-details).

This selection includes 20 chat model providers by daily token volume [on OpenRouter](https://openrouter.ai/providers) as checked on December 30, 2026, plus additional APIs. Volume reflects traffic on that platform. Model availability and terms can change.
