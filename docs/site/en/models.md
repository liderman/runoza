---
title: Connect a model
---

A system administrator connects an API and selects the models available to the organization. For the first reply, enable both a connection and at least one chat model. Open **Settings** in the sidebar.

## Model capability matrix

Choose **OpenAI-compatible / LiteLLM** for LiteLLM, direct OpenAI access and other compatible servers. Choose **OpenRouter** for a direct OpenRouter connection. If you reach OpenRouter through LiteLLM, use the LiteLLM column.

The table lists API requirements and model examples for Runóza. Each feature depends on the selected model ID, server configuration and API key permissions.

<div class="model-capabilities">

| Capability | LiteLLM | OpenAI and compatible APIs | OpenRouter |
| --- | --- | --- | --- |
| Chat | Streaming | Streaming | Streaming |
| Agent tool calls | `tools` | `tools` | `tools` |
| [Reasoning effort](#configure-reasoning) | For example, `reasoning_effort` | For example, `reasoning_effort` | `reasoning.effort` |
| Photo and screenshot analysis | Vision | Vision | Vision |
| Image generation | `/images/generations` | `/images/generations` | `/images` |
| Editing a source image | `/images/edits` | `/images/edits` | `/images` with references |
| PNG mask | Via `mask` if supported | Via `mask` if supported | Local masking only |
| [Dictation](guide:assistant/#dictation) | TinyASR | Transcription model | Whisper Large V3 Turbo |
| Image catalog | `/model/info` | `/model/info` if available | `/images/models` |

</div>

- **Chat and agents.** Chat requires streaming `/chat/completions`. A model available only via the Responses API needs a compatible gateway. For files, MCP and window control, choose a model that can call tools. Configure [action permissions](guide:permissions/) separately.
- **Images.** Analysis requires a model that accepts images and returns text. To compare photos, it must accept multiple images per request. For a generator or editor that uses chat, select **Chat Completions · modalities** instead of the endpoint in the table. When the API cannot accept a mask, Runóza can protect pixels outside the selection locally. [Configure and test images](guide:images/)
- **Dictation.** All three options require `/audio/transcriptions`. A separate model handles transcription. For example, you can chat through OpenRouter and dictate through a local TinyASR model on LiteLLM. Only the selected transcription service receives the audio. The chat model receives the text when you send the message.

To check a specific ID, open **Settings → Models**, click the model name and review input types, output types and tool support. The connection test queries the catalog. To verify a feature, try a sample task such as asking the agent to read the labels in a test image.

## Add a connection

1. Select **Model providers → Add provider**. If available, a models.dev preset fills in the name, type and URL. You can also enter them manually. Give the connection a recognizable name of up to 120 characters, such as Local GPU. Your team sees it when selecting a model.
2. Choose the type and API base URL. For **OpenRouter**, keep `https://openrouter.ai/api/v1`. For **OpenAI-compatible / LiteLLM**, enter the base URL of a Chat Completions API, usually ending in `/v1`. Use the final HTTP or HTTPS address without redirects. Omit `/models`, `/chat/completions`, credentials, query parameters and fragments.
3. Verify the URL and paste the **API key** from your provider. Choose the preset and type first, since switching either clears the key field. For a compatible server that accepts requests without a key, explicitly select **This server does not require authentication**.
4. Leave **Enabled** checked and select **Save provider**. The Runóza server requests the `/models` catalog. Runóza also looks up image capabilities at `/images/models` for OpenRouter or `/model/info` for compatible servers. **Test saved connection** repeats discovery without updating the catalog. Save pending changes first. Test an actual reply in chat.
5. Close the dialog, choose **Manage models** and enable one model. Start a [chat](guide:chat/), select it by name and provider and ask for a summary of a short sample paragraph.

**For Docker Desktop.** If the API runs on your host and Runóza runs in a container, try `http://host.docker.internal:11434/v1` with your own port. Check that the API accepts connections from the container. Inside a container, `localhost` refers to that container.

**To replace a key**, choose **Edit**, enter the new key and save. Leaving it blank at the same URL keeps the encrypted key. Changing the URL requires entering the key again. Saving with the no-authentication option clears the old key. The box starts unchecked each time you open the form. Leave the key blank to retain the current setup at the same address. To suspend all models on the connection, clear **Enabled** and save. Model settings are retained. Even a disabled connection can still receive catalog requests. The count on its card shows how many models are enabled, including image-only models.

Runóza identifies model and catalog requests using `User-Agent` with the value `Runoza (+https://runoza.app)`. Direct OpenRouter requests also include `HTTP-Referer` set to `https://runoza.app` and `X-OpenRouter-Title` set to `Runoza`. OpenRouter can aggregate usage across installations on a [public app page](https://openrouter.ai/docs/app-attribution). These headers contain no installation URL, user name or conversation ID. A proxy controls which headers reach its upstream provider.

## Curate the catalog

Open **Settings → Models**. Opening this section refreshes missing catalogs and those older than 24 hours. Select **Refresh** next to a provider to update immediately. If discovery fails, the previous catalog remains available. A refresh preserves previous IDs, enabled states and manual settings. New models start disabled.

![An in-house GPU and OpenRouter in the model catalog](/models-en.webp)

- **Search** matches names, IDs, groups, connections and displayed capabilities. Try searching for **Reasoning** or **Image editing**. Changing the search clears any selection. Group counts show enabled models out of all matches.
- **The switch on the right** immediately changes availability for one model. Checkboxes on the left select rows for **Enable** and **Disable**. **Select matching** includes all matches, even outside the visible area.
- **Enable group** and **Disable group** immediately affect all matches in that group regardless of the checkboxes. With an empty search they affect the whole group. A single action supports up to 2,000 models. Narrow your search for larger catalogs.
- **Add by ID** works for APIs without model discovery. Choose a connection, copy the exact API identifier (up to 200 characters) and select **Add**. Enable the new entry. If the ID already exists on this connection, click its name to edit it. Adding it again resets manual settings.

## Check the model details

Click the model name. Where available, the dialog lists supported input and output types, tool support and reference prices per million tokens, including cache rates. Check actual prices and access against your provider plan.

| Field | What to enter |
| --- | --- |
| Group | A shared name of up to 100 characters to organize catalog entries. Clear it to group automatically by provider data or model ID. |
| Model context tokens | The total input and output window, from 1,024 to 2,147,483,647 tokens. Enter the actual window for a local alias. Leave blank for the catalog value. For compatible APIs, Runóza also checks the reference data. If unknown, Runóza assumes 131,072 tokens. |
| Maximum output tokens | A positive integer. Leave room for the question, history, tools and a safety margin. Reasoning may count toward the output. Clear the field to restore the catalog limit. |

If the output limit is unknown, the provider determines the response length. Runóza reserves up to 8192 tokens, at most a quarter of the window, when calculating available context. Runóza also reserves 1% of the window, rounded up to at least 128 tokens. An output limit that fills the remaining window leaves no room for input. Reference prices and reference output limits are informational.

Open **Images** to configure [generation, editing and masks](guide:images/). Image-only models may be absent from the chat picker. Save changes in the model dialog.

## Configure reasoning

Start with **Automatic**. Runóza checks provider metadata, then a built-in profile for the exact ID. Unknown levels stay hidden in chat. **Not supported** hides the control. The model may still reason internally.

For a local alias with a known API, choose **Manual configuration** and select a request format.

| Format | What the API receives |
| --- | --- |
| `openrouter` | `reasoning.effort` for a selected level or `reasoning.enabled=false` for Off. |
| `reasoning_effort` | The level name in the field of the same name, including `none` for Off. Use for compatible servers accepting this parameter. |
| `thinking_budget` | `thinking.type=enabled` and a `thinking.budget_tokens` value for each level. Off sends `thinking.type=disabled`. Enter a whole number of at least 1024 and strictly below the output limit. For example, reserve 2048 tokens with an output limit of 8192. |
| `enable_thinking` | A `chat_template_kwargs.enable_thinking` switch. All levels except Off have the same effect. |

Check at least one supported level from **Off**, `minimal`, `low`, `medium`, `high`, `xhigh` and `max`. Choose a **Default level**. **Provider default** leaves the choice to the server. **Off** explicitly requests disabled reasoning when supported. Save and try a reply. Switching models in chat resets the selected level. To remove the manual profile, select Automatic again and save.

## Troubleshoot a missing model

- **Empty catalog.** Check the base URL, connectivity from the Runóza server and the key. If the provider lacks `/models`, add the ID manually.
- **Listed only in the catalog.** Check both the connection and model switches. Check **Images → Show as a chat model** in the model dialog. Clear search and provider filters in chat.
- **Discovery works but replies fail.** Check key access and remaining quota. Restore automatic reasoning and compare context and output settings with the actual server limits.

Before using sensitive information, review the providers for [titles and image analysis](guide:assistant/), [auto-approval](guide:review/) and [browser checks](guide:browser/#captcha). Each may use a different provider from the chat model.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/models.md)
