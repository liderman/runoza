# Models and reasoning

See [Connect a model](https://runoza.app/docs/models/), the [capability matrix](https://runoza.app/docs/capabilities/) and [dictation setup](https://runoza.app/docs/dictation/) for user-facing instructions.

System administrators save connections in **Settings → Model providers**. The [save handler](../apps/server/src/chat.ts) stores the connection before discovery. A failed request leaves the last successful catalog intact. The [provider directory](site/en/providers.md) lists the curated [presets](../packages/providers/src/services.ts). Static presets from models.dev supplement these routes. The server matches the normalized API URL, independent of the display name.

- **Test catalog** reads the provider list without changing stored entries. Google Gemini, Cohere, Cloudflare and Mistral use [service-specific catalogs](../packages/providers/src/discovery.ts). Vertex AI, Azure OpenAI and Bedrock Runtime use manual IDs. The Vertex AI preset accepts a short-lived access token without automatic renewal.
- **Test reply** calls `POST /api/v1/admin/providers/:id/test-chat` with `{"model":"…"}`. Only a system administrator in the connection's organization may run it. Both tests share a limit of 10 requests per administrator per minute. This explicit action sends one potentially billable streaming request, even for a disabled connection or a model outside the catalog. It uses the saved credential and a fixed prompt, no tools, a 256-token limit and a 45-second deadline. It returns a success flag or an error code. It does not expose the response, enable a model or test specialized features.

In **Settings → Models**, search by name, ID, group or connection. Group actions apply to matching results, including rows outside the visible area. **Add by ID** creates a disabled entry for a server without discovery. Refreshing the catalog preserves enabled states, overrides and previously discovered IDs.

## Capability detection

The [catalog refresh](../apps/server/src/models.ts) interprets `reasoning.supported_efforts` as follows.

| Value | Runóza behavior |
| --- | --- |
| List | Keep recognized effort levels. |
| Explicit `null` | Start with every level Runóza recognizes. |
| Missing field or no usable levels | Try matching provider reference data for OpenRouter, then a built-in ID profile. The level selector stays hidden if neither provides levels. |

For a list or explicit `null`, `mandatory: true` removes `none`. With `default_enabled: false`, the default is `none` only if allowed. Otherwise a supported `default_effort` can set the initial level when reasoning is enabled by default.

[Model details](../packages/contracts/src/models.ts) prefer a manual override over catalog metadata and built-in profiles. A manual `null` hides the control. Built-in lookup removes a leading `openai/` and checks the remaining ID exactly. A custom alias may need a manual profile.

| Transport | Request for an enabled level | Off |
| --- | --- | --- |
| `openrouter` | `reasoning.effort` | `reasoning.enabled=false` |
| `reasoning_effort` | `reasoning_effort` | `reasoning_effort="none"` |
| `thinking_budget` | `thinking.type="enabled"` and `thinking.budget_tokens` | `thinking.type="disabled"` |
| `enable_thinking` | `chat_template_kwargs.enable_thinking=true` | `chat_template_kwargs.enable_thinking=false` |

Automatic profiles use the first transport for OpenRouter and the second for compatible connections. Choose a manual transport according to the API actually serving the model. The binary switch treats all enabled levels alike.

## Response token limit

A manual limit takes precedence over the stored catalog limit. Discovery checks `top_provider.max_completion_tokens`, `max_output_tokens` and `max_completion_tokens` in that order. If the result is missing or invalid, a [reference match](../packages/providers/src/catalog.ts) on both provider and ID can supply the limit. A model-only match on a custom endpoint cannot set it.

OpenAI and Azure OpenAI presets send `max_completion_tokens`. Other Chat Completions routes use `max_tokens`. If no limit is known, Runóza omits both on the main chat request. For local [context accounting](../packages/providers/src/context-budget.ts), it reserves the smaller of 8,192 tokens and one quarter of the context window. The separate safety margin is 1% of the window rounded up, with a minimum of 128 tokens.

The [run configuration](../packages/chat/src/index.ts) stores the selected reasoning parameters and any effective output limit in `reasoning_config`. A manual thinking budget must be at least 1,024 tokens and strictly below the output limit when one is known. Providers may count reasoning against the output limit.

## Current boundaries

- Chat uses streaming Chat Completions. A server exposing only the Responses API needs a gateway for chat.
- [Image generation and editing](chat.md#image-generation-and-editing) use the configured [image protocol](../packages/providers/src/images.ts).
- [Dictation](../apps/server/src/dictation.ts) uses the enabled connection and a separate model ID. The [transcription request](../packages/providers/src/index.ts) posts the recorded file to `/audio/transcriptions`. No chat catalog lookup is required. In code mode, [transcribe_audio](../packages/agent/src/transcription.ts) sends an approved workspace file through that connection. It accepts a workspace-relative path and up to 16 MiB of MP3, WAV, FLAC, M4A, Ogg or WebM. Review the destination before approving. The returned text enters the tool history and can reach the chat model. A change to the destination or model invalidates the pending request.
- [Discovery](../packages/providers/src/index.ts) accepts up to 8,000,000 bytes for the main catalog. The optional [image metadata request](../packages/providers/src/image-catalog.ts) has its own 6,000,000-byte limit. Discovery returns up to 2,000 distinct IDs per connection. The [catalog UI](../packages/app/src/CatalogRows.tsx) virtualizes groups with more than 100 entries.

For provider details, see [OpenRouter reasoning](https://openrouter.ai/docs/guides/best-practices/reasoning-tokens), [OpenRouter models](https://openrouter.ai/docs/api/api-reference/models/list-all-models-and-their-properties), [LiteLLM reasoning](https://docs.litellm.ai/docs/reasoning_content).

## Model selection and effort

The [chat picker](../packages/app/src/ComposerModelPicker.tsx) groups models and lets users filter by provider. The [effort control](../packages/app/src/ReasoningControl.tsx) shows the supported levels and adds **Auto** when there is no configured default. Without a selected level or a profile default, Runóza leaves the reasoning parameter out of the request. **Off** explicitly requests disabled reasoning when supported.

The [admin catalog](../packages/app/src/ModelSettings.tsx) sorts by initial enabled state so toggling an entry keeps its position while the page is open. See the [UI check](research/ui-brand-and-header.md) for the original design notes.
