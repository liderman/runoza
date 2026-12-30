---
title: Assistant behavior
---

As a system administrator, open **Settings → Administration → Assistant**. Choose supporting models and set organization-wide limits. Start with the existing values. After making changes, select **Save** at the bottom of the page.

## Conversation titles

- **Auto · fast model** picks an enabled chat model. It checks model IDs for Gemini Flash Lite, GPT Nano, Haiku, GPT Mini, Gemini Flash and then small Qwen models in that order. Without a match, it uses the first available model. The selected destination appears below the field and can change when you update the catalog.
- Selecting a specific model pins one connection for titles. For example, choose a local model for conversations that must stay in-house.
- **Off · question excerpt** uses up to 80 characters from the first question without an extra model call.

Automatic and manual model selection can send up to 4,000 characters of the first message to the selected provider, including change excerpts, attachment text and image metadata. For private material choose a trusted model or turn off title generation. Runóza keeps up to 120 characters from the first line of the generated title. If the chosen model is unavailable or the request fails, the question excerpt stays in place. To save other settings after disabling a manually selected model, choose another model, Auto or Off. Manual renames are preserved. To test, open a new chat, send a short sample question and check its title in the sidebar.

## Dictation

Dictation is off by default. A system administrator selects a transcription service for the organization. When you select **Done**, the service receives the complete recording. Review the provider's audio processing terms and prices before choosing an external service.

1. Under **Settings → Model providers**, [add or enable a connection](guide:models/#add-a-connection). For a local TinyASR model, choose **OpenAI-compatible / LiteLLM** and enter the LiteLLM base URL reachable from the Runóza server. Runóza appends `/audio/transcriptions` automatically.
2. Open **Settings → Administration → Assistant → Dictation** and select the connection. Switching providers resets the **Model ID** field. Check it before saving.
3. For [LiteLLM](https://docs.litellm.ai/docs/audio_transcription), enter `TinyASR` if the model is served under that name. If you configured another alias, enter it instead. For [OpenRouter](https://openrouter.ai/docs/guides/overview/multimodal/stt), you can use `openai/whisper-large-v3-turbo`. For [OpenAI](https://developers.openai.com/api/docs/guides/speech-to-text/) or another compatible API, enter a transcription model ID. You can skip adding it to the chat catalog.
4. Select **Save**. In chat, select **[Dictate](guide:chat/#dictate-a-message)**, allow microphone access, say a short phrase and select **Done**. The text should appear in your draft without sending a message.

If recording fails to start, check system and browser microphone permissions. The web client requires HTTPS or localhost. If the error occurs after **Done**, verify the ID and the key's access to `/audio/transcriptions`. The server must accept a file via `multipart/form-data` and return JSON with a `text` string. [Compare connection capabilities](guide:models/#model-capability-matrix)

## Images

For **Image analysis**, choose an enabled chat model that accepts images. The list includes text-only chat models too. Verify image support with the provider. **Image generation** and **Image editing** require the corresponding capabilities in the [catalog](guide:models/). Each setting is independent. Choose **Off** to disable a tool. Check which provider will receive files before enabling it. [Configure and test images](guide:images/)

If a model is unavailable, enable both its connection and the model and reopen the page. Alternatively, select a replacement or turn off that tool. Resolve missing assignments before saving, even when changing only limits.

## Agent and child runs

A request starts a run. One step is one model turn, which can include several tool calls. Child turns leave the main agent’s step count unchanged. The last step is reserved for an answer based on existing evidence. A value of 1 leaves no steps for tools.

| Setting | Default | Effect |
| --- | ---: | --- |
| Main agent steps | 2,000 | 0–1,000,000 per run. Zero removes this ceiling. |
| Child steps | 300 | 0–1,000,000 per child launch. Zero removes the step limit. |
| Active Code time | 360 min | 1–1,440 minutes shared by the agent and its children. Approval waits are excluded. Children stop using tools when 10% of the shared time remains. |
| Maximum child depth | 4 | 0–16. At 1, only the main agent can delegate. At 2, its children can delegate too. |
| Children per run | 32 | 0–10,000 across all levels, including children that have finished. |
| Concurrent responses | 10 | 1–100 per user across conversations, including queued runs and pending approvals. |

To disable delegation, set **depth** or **children per run** to zero. Zero in a **steps** field removes only the turn limit. Higher limits can lead to additional billable calls. Existing installations may have different values, including a previous `RUNOZA_MAX_SUBAGENT_DEPTH` setting.

One agent works in each conversation at a time. If the user has reached the overall limit, wait for a request to finish or stop an unwanted run. Check other chats for pending approvals.

## Storage, search and images

| Setting | Default | Effect |
| --- | ---: | --- |
| Virtual storage, MiB | 5,120 | Total agent virtual file size across one user’s chats. Each file has a 10 MiB limit. Lowering the quota keeps existing files and prevents writes over the limit. |
| Virtual file count | 10,000 | At the limit the agent cannot create new files. It can update existing ones within the storage quota. |
| Results per search | 10 | 1–100 links per query. Without a count the agent requests up to five within this limit. |
| Characters per page | 12,000 | 1–200,000 characters when reading a search result page. Longer text is truncated. |
| Searches and reads per minute | 60 | 0–1,000,000 per user. One search and two page reads count as three requests. Zero removes the local rate limit. Provider quotas still apply. |
| Generation and editing attempts | 6 | 1–100 per run across the agent and its children. Dispatched calls count even on timeout. Masks and analysis do not use this budget. |
| Analysis output tokens | 0 | Text returned per analysis call. Zero leaves the limit to the provider. |

Both virtual file fields accept whole numbers from 1 to 2,147,483,647. Analysis output tokens accept whole numbers from 0 to 2,147,483,647. Virtual file quotas have no effect on a user’s local folder size. [Web search](guide:browser/) requires a separate search provider.

Test changes in a new run. Each run captures step and time budgets, delegation settings, file quotas and search limits at the start. The image analysis model and its output limit are read at the time of analysis.
