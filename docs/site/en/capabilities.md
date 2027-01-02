---
title: Model capabilities and API comparison
sidebar:
  label: Capability matrix
description: Compare LiteLLM, OpenAI-compatible APIs and OpenRouter in Runóza. Check model requirements and test a connection.
---

Start with the task and check the model's capabilities. Then [compare the APIs](#connection-matrix) Runóza can use to call it. One provider may offer different models for chat, images and dictation.

## Choose a model by task

| Task | Required model capability |
| --- | --- |
| [Chat](guide:chat/) and [conversation titles](guide:assistant/#conversation-titles) | Stream text responses. |
| [File operations](guide:workspace/), [MCP](guide:extensions/) and [window control](guide:browser/#computer-use) | Call tools (`tools`). Actions also need [permissions](guide:permissions/). |
| [Reasoning controls](guide:models/#configure-reasoning) | Accept an effort level, token budget or reasoning switch. |
| [Photo and screenshot analysis](guide:images/#2-assign-tools) | Accept images and return text (vision). Comparisons require multiple images per request. |
| [Image generation](guide:images/) | Return an image from a text description. |
| [Image editing](guide:images/#3-prepare-the-inputs) | Accept a source image and instructions, then return a new image. |
| [Dictation](guide:dictation/#organization-setup) | Transcribe an audio file to text. The chat model can be text-only. |
| [Auto-approval](guide:review/) | Return a JSON decision matching the reviewer schema. |
| [Memory](guide:memory/) | Manual records and full-text search need no extra model. Extraction, summary selection and reranking require JSON output. Hybrid search needs an embeddings endpoint and pgvector. |

## Connection matrix

Runóza has two [connection types](guide:models/#add-a-connection). Choose **OpenAI-compatible / LiteLLM** for LiteLLM, OpenAI and other compatible servers. Choose **OpenRouter** for direct OpenRouter access. If a proxy sits between Runóza and the provider, use the API exposed by that proxy.

The cells show paths relative to the base URL and request parameters. Verify the operation for your specific model ID and key. For example, access to chat alone does not grant access to dictation.

<div class="model-capabilities">

| Feature | OpenAI-compatible APIs and LiteLLM | OpenRouter |
| --- | --- | --- |
| Chat, tools and vision | `/chat/completions` | `/chat/completions` |
| Auto-detected reasoning effort | `reasoning_effort` | `reasoning.effort` |
| Dictation | <code>/audio/<wbr>transcriptions</code> | <code>/audio/<wbr>transcriptions</code> |
| Generation via Images | `/images/generations` | `/images` |
| Editing via Images | `/images/edits` | `/images` with references |
| PNG mask via Images | `mask` if the editor accepts it | Applied by Runóza |
| Model catalog | Usually `/models`, [varies by API](guide:providers/) | `/models` |
| Image model metadata | `/model/info` on custom servers if available | `/images/models` |

</div>

- **Reasoning.** You can manually select [another request format](guide:models/#configure-reasoning) supported by the server. If you cannot change the level in chat, check the levels in the model settings.
- **Images.** The Images rows cover **OpenAI Images · LiteLLM** and **OpenRouter Images**. For a model that returns images through chat, select **Chat Completions · modalities**. Runóza then sends requests for either connection type to `/chat/completions`. With [masking](guide:images/#4-restrict-the-edit-area-if-needed) enabled, Runóza restores pixels outside the selection even if the API cannot accept a mask.
- **Dictation.** Check [file and response formats](guide:dictation/#api-requirements). Dictation requires an enabled connection and a transcription ID. The speech model can be absent from the chat catalog.

## Verify support

1. Open **Settings → Models** and click the model name. Where available, compare input types, output types and tool support with your server's documentation.
2. Under **Settings → Administration → Assistant**, [assign models](guide:assistant/) to the operations you need. Select the chat model in the conversation.
3. Try the operation with sample data. For example, ask the agent to read the labels in a chart or dictate a short phrase. **Test catalog** requests the list and **Test reply** checks text chat only.

If you only have the Responses API, you need a server that supports Chat Completions for chat. If the catalog is empty, see [connection troubleshooting](guide:models/#troubleshoot-a-missing-model).

API references include [LiteLLM](https://docs.litellm.ai/docs/supported_endpoints), [OpenAI](https://developers.openai.com/api/docs/guides/images-vision/) and [OpenRouter](https://openrouter.ai/docs/guides/overview/multimodal/image-generation).
