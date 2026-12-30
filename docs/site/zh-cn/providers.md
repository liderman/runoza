---
title: "LLM 提供商和 API 端点"
sidebar:
  label: "API 提供商"
description: "连接云聊天模型到 Runóza。找到正确的密钥、基础 URL 和模型 ID 并测试回复。"
---

系统管理员可以直接连接云聊天 API。表格中的提供商名称链接到官方设置说明。在连接之前，请检查您服务器区域的服务可用性、定价和数据处理方式。

## 连接并测试

1. 打开 **设置 → 模型提供商 → 添加提供商**。通过名称或 URL 搜索 **提供商预设**。对于自己的网关，选择 **自定义服务器 / LiteLLM** 并 [输入其基础 URL](guide:models/#添加连接)。
2. 如果出现了额外字段，请从提供商控制台输入其值。Runóza 会用 URL 中的花括号文本进行替换。请验证域名，粘贴不带 `Bearer` 前缀的键，然后选择 **保存提供商**。更改预设会清空键字段。
3. 保存后连接检查已开启。稍后返回时，点击提供商旁边的 **测试**。 **测试目录** 会检查可用发现列表。即使缺少生成访问权限，公共目录也可能响应。选择一个模型或输入其 ID 并点击 **测试回复**。Runóza 会发送一次 `Reply with OK.`，限制为 256 个 token，不包含历史记录或工具。您的提供商可能会为此请求收费。成功的检查确认已收到文本。
4. 选择 **管理模型** 并启用模型。如果缺失，请使用 **通过 ID 添加**，选择连接，输入相同的 ID，添加并启用条目。测试不会添加模型。请单独检查 [其他能力](guide:capabilities/)。

## 通过 ID 的模型

Runóza 对这些预设跳过发现。请手动添加 ID。

<div class="provider-directory">

| 预设和基础 URL | 设置 |
| --- | --- |
| [Amazon Bedrock](https://docs.aws.amazon.com/bedrock/latest/userguide/inference-chat-completions.html)<br />`https://bedrock-runtime.{region}.amazonaws.com/openai/v1` | 输入一个区域（例如 `us-east-1`）、一个 Bedrock API 密钥以及一个支持 Bedrock Runtime 上 Chat Completions 的模型。此处不支持 IAM 密钥对。 |
| [Google Vertex AI](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/samples/generativeaionvertexai-gemini-chat-completions-non-streaming)<br />`https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/endpoints/openapi` | 输入项目 ID、Google Cloud OAuth 访问令牌和 `google/…` 模型 ID。预设使用 `global`。在令牌过期前续期，或使用带令牌刷新功能的网关。 |
| [Microsoft Azure OpenAI](https://learn.microsoft.com/en-us/azure/developer/ai/how-to/switching-endpoints)<br />`https://{resource}.openai.azure.com/openai/v1` | 输入资源名称及其密钥。使用 Azure 部署名称作为模型 ID。 |

</div>

## 聊天提供商

<div class="provider-directory">

| 预设和基础 URL | 设置 |
| --- | --- |
| [Baidu Qianfan](https://cloud.baidu.com/doc/qianfan-api/s/vmwbl43ut)<br />`https://qianfan.baidubce.com/v2` | 为具有模型访问权限的 Qianfan V2 应用程序创建 API 密钥。 |
| [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/)<br />`https://api.cloudflare.com/client/v4/accounts/{account}/ai/v1` | 输入 32 位十六进制账户 ID 和 Workers AI 令牌。保留完整的模型 ID，包括存在的 `@cf/`。 |
| [Cohere](https://docs.cohere.com/v2/docs/compatibility-api)<br />`https://api.cohere.ai/compatibility/v1` | 使用 Cohere 密钥和具有聊天支持的模型。发现功能使用 Cohere API。 |
| [CoreWeave · W&B 推理](https://docs.coreweave.com/products/inference/serverless)<br />`https://api.inference.wandb.ai/v1` | 使用具有无服务器推理访问权限的 W&B 密钥。 |
| [DeepInfra](https://docs.deepinfra.com/chat/overview)<br />`https://api.deepinfra.com/v1/openai` | 保留发布者和大括号 `publisher/model`。 |
| [DeepSeek](https://api-docs.deepseek.com/)<br />`https://api.deepseek.com` | 复制当前 API ID。预设中省略了 `/v1`。 |
| [Doubleword](https://docs.doubleword.ai/inference-api/realtime-inference)<br />`https://api.doubleword.ai/v1` | 使用实时推理访问并检查速率限制。 |
| [Fireworks AI](https://docs.fireworks.ai/tools-sdks/openai-compatibility)<br />`https://api.fireworks.ai/inference/v1` | 保留完整的模型或部署路径，包括 `accounts/…`。 |
| [MiniMax](https://platform.minimax.io/docs/api-reference/text-openai-api)<br />`https://api.minimax.io/v1` | 使用国际 API 密钥进行文本生成。 |
| [Mistral AI](https://docs.mistral.ai/inference/conversations/chat-completion)<br />`https://api.mistral.ai/openai/v1` | OpenAI 兼容性处于预览阶段。发现功能使用 `/v1/models`。 |
| [ModelRun · Modular Cloud](https://docs.modular.com/quickstart)<br />`https://api.modular.com/v1` | 使用 Modular 密钥和来自 Playground 的共享端点模型 ID。 |
| [Morph](https://docs.morphllm.com/general-inference)<br />`https://api.morphllm.com/v1` | 从通用推理中选择聊天模型。 |
| [OpenAI](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)<br />`https://api.openai.com/v1` | 使用项目密钥和支持聊天补全的模型。 |
| [Parasail](https://www.parasail.io/blog/what-are-elastic-endpoints)<br />`https://api.parasail.io/v1` | 输入 Parasail 中的活跃模型 ID。 |
| [Sail Research](https://docs.sailresearch.com/api-reference/chat-completions-api/create-a-chat-completion)<br />`https://api.sailresearch.com/v1` | 从 Sail 中选择聊天补全模型 ID。 |
| [Tencent Cloud · TokenHub International](https://www.tencentcloud.com/document/product/1300/79733)<br />`https://tokenhub-intl.tencentcloudmaas.com/v1` | 使用国际 TokenHub 密钥及其模型 ID。 |
| [Together AI](https://docs.together.ai/docs/administration/api-keys)<br />`https://api.together.ai/v1` | 使用 Together 无服务器模型 ID。 |
| [Upstage · Solar](https://console.upstage.ai/docs/capabilities/generate/chat)<br />`https://api.upstage.ai/v1` | 使用 Upstage 控制台密钥和 Solar 聊天 ID。 |
| [Wafer](https://docs.wafer.ai/serverless)<br />`https://pass.wafer.ai/v1` | 从 Serverless 目录复制大小写敏感的 ID。 |

</div>

## 更多云 API

<div class="provider-directory">

| 预设和基础 URL | 设置 |
| --- | --- |
| [阿里云 · Qwen (国际版)](https://docs.modelstudio.console.alibabacloud.com/en/model-studio/base-url)<br />`https://dashscope-intl.aliyuncs.com/compatible-mode/v1` | 使用 Model Studio 国际密钥和同一区域的模型。 |
| [Anthropic · Claude](https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk)<br />`https://api.anthropic.com/v1` | 使用 Claude 的 OpenAI 兼容层，但有其自身限制。Anthropic 建议在生产环境中使用原生 Messages。 |
| [Google Gemini API · AI Studio](https://ai.google.dev/gemini-api/docs/openai)<br />`https://generativelanguage.googleapis.com/v1beta/openai` | 使用 AI Studio 密钥。ID 中省略 `models/`。Discovery 使用 Gemini API。 |
| [Groq](https://console.groq.com/docs/openai)<br />`https://api.groq.com/openai/v1` | 使用 GroqCloud 密钥和活跃的聊天模型。 |
| [NVIDIA NIM](https://build.nvidia.com/)<br />`https://integrate.api.nvidia.com/v1` | 对于由 NVIDIA 托管的模型，请检查服务器区域的可用性。 |
| [OpenRouter](https://openrouter.ai/docs/quickstart)<br />`https://openrouter.ai/api/v1` | 独立连接类型。保留作者前缀在 ID 中。OpenRouter 负责路由请求。 |
| [xAI · Grok](https://docs.grok.com/developers/rest-api-reference/inference/chat-completions)<br />`https://api.x.ai/v1` | 检查模型是否仍支持 Chat Completions。xAI 已将此 API 标记为弃用。 |
| [Z.ai · GLM](https://docs.z.ai/guides/overview/quick-start)<br />`https://api.z.ai/api/paas/v4` | 使用标准 API 密钥。Coding Plan 使用单独的端点。 |

</div>

## 故障排除

- **密钥被拒绝。** 请检查区域、权限和有效期。与提供商确认 API 访问权限和账单。
- **目录不可用。** 如果 URL 和密钥正确，请尝试精确的模型 ID。预设使用流式 Chat Completions。仅响应模型需要兼容的网关。
- **256 token 以内无文本。** 推理可能会消耗检查的输出预算。尝试使用 [配置的输出限制](guide:models/#查看模型详情) 进行常规对话。

此选择包含 20 个按每日 token 量排名的聊天模型提供商 [OpenRouter](https://openrouter.ai/providers) 数据截至 2026 年 12 月 30 日，另含其他 API。数据反映该平台流量。模型可用性及条款可能变更。
