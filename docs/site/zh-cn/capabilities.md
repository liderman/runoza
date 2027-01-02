---
title: "模型能力与 API 对比"
sidebar:
  label: "能力矩阵"
description: "在 Runóza 中比较 LiteLLM、OpenAI 兼容 API 和 OpenRouter。检查模型要求并测试连接。"
---

从任务开始，检查模型的能力。然后 [比较 Runóza 可使用的 API](#连接矩阵)。一个提供商可能为聊天、图像和语音提供不同的模型。

## 按任务选择模型

| 任务 | 所需模型能力 |
| --- | --- |
| [聊天](guide:chat/) 和 [对话标题](guide:assistant/#对话标题) | 流式输出文本响应。 |
| [文件操作](guide:workspace/)、[MCP](guide:extensions/) 和 [窗口控制](guide:browser/#电脑使用) | 调用工具 (`tools`)。操作也需要 [权限](guide:permissions/)。 |
| [推理控制](guide:models/#配置推理) | 接受努力级别、令牌预算或推理开关。 |
| [照片和截图分析](guide:images/#2-分配工具) | 接受图像并返回文本（视觉）。比较需要每次请求多张图像。 |
| [图像生成](guide:images/) | 根据文本描述返回一张图片。 |
| [图像编辑](guide:images/#3-准备输入) | 接受源图片和指令，然后返回一张新图片。 |
| [语音输入](guide:dictation/#组织设置) | 将音频文件转录为文本。聊天模型可以是纯文本的。 |
| [自动批准](guide:review/) | 按审核架构返回 JSON 格式的判定。 |
| [记忆](guide:memory/) | 手动记录和全文搜索无需额外模型。提取、摘要筛选和重排序需要 JSON 输出。混合搜索需要嵌入 API 和 pgvector。 |

## 连接矩阵

Runóza 有两种 [连接类型](guide:models/#添加连接)。为 LiteLLM、OpenAI 及其他兼容服务器选择 **OpenAI 兼容 / LiteLLM**。为直接访问 OpenRouter 选择 **OpenRouter**。如果 Runóza 和提供商之间存在代理，请使用该代理暴露的 API。

单元格显示相对于基础 URL 和请求参数的路径。请验证您特定模型 ID 和密钥的操作。例如，仅访问聊天功能并不授予语音转写权限。

<div class="model-capabilities">

| 功能 | OpenAI 兼容 API 和 LiteLLM | OpenRouter |
| --- | --- | --- |
| 聊天、工具与视觉 | `/chat/completions` | `/chat/completions` |
| 自动检测推理强度 | `reasoning_effort` | `reasoning.effort` |
| 语音输入 | <code>/音频/<wbr>转录/</code> | <code>/音频/<wbr>转录/</code> |
| 通过图像生成 | `/images/generations` | `/images` |
| 通过图像编辑 | `/images/edits` | `/images` 带引用 |
| 通过图像的 PNG 遮罩 | `mask` 如果编辑器接受 | 由 Runóza 应用 |
| 模型目录 | 通常为 `/models`，[取决于 API](guide:providers/) | `/models` |
| 图像模型元数据 | `/model/info` 仅在可用时用于自定义服务器 | `/images/models` |

</div>

- **推理。** 您可以手动选择 [服务器支持的另一个请求格式](guide:models/#配置推理)。如果无法在聊天中更改级别，请在模型设置中检查级别。
- **图像。** 图像行涵盖 **OpenAI 图像 · LiteLLM** 和 **OpenRouter 图像**。对于通过聊天返回图像的模型，请选择 **聊天完成 · 模态**。然后 Runóza 向 `/chat/completions` 发送这两种连接类型之一的请求。启用 [遮罩](guide:images/#4-视需要限制编辑区域) 后，即使 API 无法接受遮罩，Runóza 也会恢复选择范围之外的像素。
- **语音输入。** 检查 [文件和响应格式](guide:dictation/#api-要求)。语音输入需要启用的连接和转录 ID。语音模型可能不存在于聊天目录中。

## 验证支持

1. 打开 **设置 → 模型** 并点击模型名称。如有可用选项，请将输入类型、输出类型和工具支持与您服务器的文档进行比较。
2. 在 **设置 → 管理 → 助手** 下，[将模型](guide:assistant/) 分配给所需的操作。在对话中选择聊天模型。
3. 使用示例数据尝试该操作。例如，要求代理读取图表中的标签或口述一段短语。**测试目录**请求列表，而**测试回复**仅检查文本聊天。

如果您只有 Responses API，则需要一个支持聊天聊天补全的服务器。如果目录为空，请参阅 [连接故障排除](guide:models/#排查缺失模型)。

API 参考包括 [LiteLLM](https://docs.litellm.ai/docs/supported_endpoints)、[OpenAI](https://developers.openai.com/api/docs/guides/images-vision/) 和 [OpenRouter](https://openrouter.ai/docs/guides/overview/multimodal/image-generation)。
