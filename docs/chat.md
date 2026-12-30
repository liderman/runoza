# Web-chat

Step 3 added text chat; step 4 supplemented it with [projects and file attachments](files-and-projects.md). Tool execution is available via Work in on a server or connected desktop. The shared React client uses Gravity AIKit 3.4.0; generation is performed by a server worker via Pi AI 1.5.2. All browser requests go to Runoza.

## First conversation.

1. Create a first administrator on the initial setup page using `BOOTSTRAP_TOKEN` from local `.env`, or sign in to an existing account.
2. Open **Settings → Model Providers** at the bottom of the sidebar. This section is available to the system administrator.
3. For OpenRouter, specify `https://openrouter.ai/api/v1`, your own API key. For a compatible server, specify the base address with `/v1`. For a service on a Docker Desktop host, use the `host.docker.internal`, not the `localhost` container.
4. Save the connection: the server will download the directory. Open **Settings → Models** and enable the desired models or groups. Here you can search, bulk operations and reasoning settings. For an API without `/models`, use Add by ID.
5. Click **New Conversation** in the sidebar, select a model next to the input field, write a message, and click **Send. **The conversation is created at the first message. **New Conversation ** opens an empty dialogue.

The story is in the sidebar: project conversations are embedded in projects, personal ones are shown separately. Renaming and deleting - the chat header is in the menu. **Generating a different answer creates a neighboring answer to the same question. To change and create a branch preserves the old history and creates a new way. Versions of the response switch directly to the message. The branch button below the message creates a separate conversation in the same project. The reboot restores the last selected conversation for the current user. EN/RU themes and language are available in the sidebar.

You can't delete a conversation during generation: first, stop the answer. Deletion includes messages, branches, launches and events. The administrator doesn't get the right to read other people's private conversations.

## Configuration and update

`PROVIDER_SECRETS_KEY` is a separate random key of 64 hex characters. It encrypts ISP keys and personal MCP credentials and is transmitted to APIs and workers. `SECRETS_KEY` remains the identity/SSO key and is not transferred to the worker. Both keys need to be stored with the backup; replacing the key without re-encrypting makes old secrets inaccessible. The new installer creates both keys. When you upgrade from step 2, add `PROVIDER_SECRETS_KEY` to `.env` once.

Apply migrations with a separate migrate service before launching the updated API and worker. Key requirements and update procedure are given in [Developer Guide](development.md).

HTTP/private endpoints are intentionally supported for local models. Therefore, the connections are managed only by system admin; it is a trusted role that selects network addresses available from API/worker. Unsupported arbitrary headers. OpenRouter is tied to the official endpoint, the key is never returned to the client, the endpoint change requires re-entering the key. Connection verification does not start generation.

## Implementation and rehabilitation

The creation of user/assistant messages, run and change the head conversation are performed by one transaction. `chat_runs` in the state of `queued` simultaneously serves as a durable outbox: the dispatcher worker publishes `chat.run` in pg-boss from singleton key to launch ID. Re-delivery is blocked by the atomic transition queued → running. Idempotent `requestId` is tied to the owner and hash of the request; repetition with the same key does not create a second message, another payload returns conflict.

Worker double-checks the user, feature flag, allowed model and launch status. Partial text and event are stored atomically approximately once every 100 ms. The event contains the current full text, seq and status, so the client replaces snapshot and ignores the already processed seq. API transmits events via SSE, every 500 ms reads PostgreSQL and re-checks the session and owner. Reconnect uses `after=<seq>`; cookies remain HttpOnly. Snapshot conversations and cursors are read in repeatable-read transactions.

Closing the tab or restarting the API does not cancel the worker. Cancel records the terminal state and stops contacting the provider at the nearest check. If the worker is missing, after 60 seconds without heartbeat, the start becomes `failed / WORKER_INTERRUPTED`; the text remains. There is no automatic re-paid request. The user can explicitly create a repeat. The continuation of the same upstream stream after the worker drops is not promised.

## Image analysis

Select an enabled provider and image-capable model under **Administration → Assistant → Image analysis**.
The setting starts off. Only that provider and model receive pixels for `analyze_image`.
The chat model needs tool support and receives text results, including the original
dimensions. If the selection is missing or unavailable, Runóza never switches to
the chat model for recognition.

Attach a PNG, JPEG or still WebP using **+** and ask a question about the chart or screenshot.
The maximum is 10 MiB and 20 megapixels, with a 16,384 pixel limit on either axis.
For workspace images the agent first uses the usual approved `read_file` (up to 10 MiB). Larger images within this limit are read in chunks and checked against the original SHA-256.
Browser screenshots and saved window captures are attachments. Temporary window
observations and MCP images stay available only in the active worker run.
Existing desktop consent and MCP permissions still apply.

For a comparison, `analyze_image` accepts a subject `imageId` and an ordered `referenceIds` array with up to 16 distinct other IDs. The analysis provider receives the subject as image 1 and the references as images 2 onward in a single request. Only the subject is cropped or zoomed. The total is limited to 32 MiB for both original inputs and prepared PNGs. Some providers accept fewer images. Authorization is checked separately for every source.

For small text, request a closer look. The optional `crop` uses original pixels
from the top left (`x`, `y`, `width`, `height`). Runóza crops before applying
`zoom` (1–4) and limiting the longest side to 2,048 pixels. For sideways text or displays the agent can use `rotate` after cropping
or request `orientations: true` to show the same region at 0°, 90°, 180° and
270° in one provider call. This requires multi-image support and may cost
more visual tokens. The four views share the pixel budget and cannot be
combined with a separate rotation or reference images. For small details the agent
can instead use `focus` to name one target. The configured model locates it in
four rotated previews. If it returns a center and rotation, a second request
reads the full view together with a crop from the original. Each request counts towards the run budget and
may be billed. The location and the transcription can both be wrong. No remote URL input
is accepted. Migration `055_vision` adds the selection to assistant settings.
Rolling it back removes the selection and leaves stored files intact.

When an enlargement reaches the pixel limit, `zoomLimited` indicates that
raising the zoom again would send identical pixels. With the loop guard
enabled, the agent receives a reminder on repeated single-image inspections
across a run. If it keeps asking the same question about an image or
repeating a batch, the model can be offered other tools for one turn
before inspecting more images. The original images and results remain
available under the same access checks.

## Image generation and editing

1. Under **Administration → Models**, refresh the provider catalog. Open a model and expand **Images**. For OpenRouter, Runóza merges the [Images catalog](https://openrouter.ai/docs/guides/overview/multimodal/image-generation) with the chat catalog. For LiteLLM it reads model names and the optional model information endpoint. A generation endpoint alone does not establish support for editing.
2. Check both operations. For an alias, set missing capabilities manually and choose OpenAI Images for LiteLLM, OpenRouter Images for its native API, or Chat Completions for multimodal providers using the `modalities` field. Explicit settings survive catalog refresh. Image-only models stay out of chat and automatic title selection. Enable the model.
3. In **Assistant behavior**, choose the generator and editor independently. Both start off. Disabling a selection, model or connection removes that operation from new runs. During a run, the worker verifies the selected destination again before sending data and saving the result. A changed destination requires a fresh turn.

`generate_image` accepts a description. `edit_image` uses an exact `imageId` from the conversation, a previous result or a permitted workspace, screen or MCP observation. The selected editor receives only the specified inputs and instruction. It can operate with image analysis disabled. Providers may bill per call. Review which providers may receive files before enabling either tool.

The tool schema exposes applicable sizes, aspect ratios, resolution tiers, quality, backgrounds and additional source images. An [OpenAI Images](https://developers.openai.com/api/docs/guides/image-generation) editor with mask support can take a same-size PNG mask. Transparent pixels indicate the edit region. A reference image and a mask serve different purposes. The per-model **Use masks** override (`images.useMasks`, default false) controls whether the agent can create and apply masks. The separate `images.mask` capability controls whether the API can receive them. A catalog update cannot turn on mask usage.

Each request creates a private raster draft. When image analysis is available, the worker compares revisions against the request, original inputs and the strongest previous draft for that source set when it fits. A source change warning lets the agent correct omitted or reversed inputs. An identical edit that made no pixel changes or was judged equivalent or worse returns feedback without another provider call. Changing the correction or the selection permits a new attempt. Only drafts linked in the final answer are saved as attachments. The agent and its children share the **Image generation and edit attempts per run** setting under Assistant behavior (default 6). A dispatched attempt counts even if it times out. Analysis and masks do not count towards this setting. Drafts are temporary and unavailable after a worker restart. Each provider call may incur charges. Inline PNG, JPEG and static WebP data are accepted. Each file is limited to 10 MiB and 20 megapixels. At most 16 source images are accepted, with a combined input limit of 32 MiB including the mask. Provider limits may be lower. Remote download URLs are never fetched. The chat model receives the filename, image ID, dimensions and a Markdown link. The original stays available on later turns. Image creation and editing are disabled in read-only plans.

### Compose from references and continue in Python

Upload images in **+ → Attachments**, drop them on the composer or paste them. Check the chips before sending. A message accepts up to ten files in selection order. The chat model receives their names and scoped IDs. A compact list at the end of the context identifies the 48 most recent distinct chat images by message number, origin, size and dimensions when available. It includes results from the current run. Older files remain accessible by their original IDs. For a replacement, use the scene to keep as `imageId` and the object samples as `referenceIds`. A separate PNG mask belongs in `maskId`. With masks enabled the agent can use `create_mask` to select rectangles or a polygon in original pixels and soften the edges. Optional padding gives a replacement room to fit. A selection belongs to its source. Large pixel changes at the selection boundary are flagged for visual inspection. When only one of several possible inputs is selected, vision can flag missing context before sending the edit. The check sees the chosen image and the origins and dimensions of alternatives, without their pixels. Runóza composites the original pixels back into protected areas. When vision is configured it also receives the current request, candidate and source images for an independent comparison. Only the inputs selected for that edit go to the editor. The comparison can flag missed requirements and guide further edits. For text-only creation use `generate_image`. For a new composition or edit, `edit_image` takes the base or first reference as `imageId` and the rest as ordered `referenceIds`. For example, ask for a room with the table from photo one and sofa from photo two. For a replacement, put the original scene first and the replacement second. A separate `maskId` identifies a transparent PNG selection on the first input.

An OpenAI-compatible endpoint gets repeated `image[]` parts for multiple sources and an optional `mask`. OpenRouter Images gets ordered `input_references`. Image-capable Chat Completions models get image blocks. Runóza sends a separate mask only when enabled for an OpenAI Images editor that accepts it. Other editors receive only the selected source images and prompt. The agent can still apply the mask locally after editing when enabled. The base and returned image must share an aspect ratio, allowing small pixel rounding differences. A changed layout may be clipped at the selection boundary. Check the actual provider limits. For example, a Ming adapter advertising `supports_image_editing: true`, `max_input_images: 8` and `supports_mask: true` accepts a base image plus seven references and a separate mask. Runóza protects the unselected area locally even when the editor redraws the entire image.

When code execution is available, ask for a caption or processing with Python. The agent calls `files_export` with the attachment's `exportPath` (`attachment:<imageId>`), a relative destination such as `poster.png` and `expectedHash: null` for a new file. The tool checks the conversation branch, permissions and hash. It copies the original bytes into the current workspace under the normal workspace approval policy. Python can now open that path, save a new result and return it through `publish_file`. The chat attachment remains available even if the workspace copy changes.

## Agent limits

Administration → Assistant sets organization defaults. A new run snapshots the
step and time budgets, delegation limits, virtual storage quotas and web limits.
The image analysis provider and its output setting are read when used.

| Setting                |           Default | Scope                                          |
| ---------------------- | ----------------: | ---------------------------------------------- |
| Main steps             |             2,000 | One run, including worker recovery             |
| Child steps            |               300 | Each named child or skill launch               |
| Active Code time       |       360 minutes | Shared, excluding overlapping approval waits   |
| Child depth            |                 4 | Main is depth zero                             |
| Total children         |                32 | All levels combined                            |
| Virtual storage        |         5,120 MiB | Per user                                       |
| Virtual file count     |            10,000 | Per user                                       |
| Web searches and reads |     60 per minute | Combined per user and organization             |
| Results per search     |                10 | Upper bound, requests default to five or fewer |
| Page text              | 12,000 characters | Per web read                                   |
| Image analysis output  |                 0 | No explicit token ceiling from Runóza          |

One step is a model turn, including any batch of tools it requests. Summaries,
analysis requests, transport retries and child turns leave the main step count
unchanged. Zero disables a step or rate ceiling. At 80% of the steps the model
receives a reminder. The last step is reserved for an immediate answer with
`tool_choice: "none"` and a runtime block on dispatch. Children receive a time
warning at 80% of the shared duration and must answer at 90%. The parent receives
its warning at 90% and must answer at 100%. The transport allows up to 180 seconds
past the active deadline for finalization. A late tool request cannot start work.

A compatible follow-up from the same user and model enters the running agent’s
next turn. A model change, attachments, project searches and revision references
use the queue. Message times are supplied in UTC ISO 8601 format. Tool output
remains intact and each call stays next to its replies.

Migration `058_run_limits` replaces the former zero default with 600. Positive
custom limits carry over as steps. To opt into unlimited steps, save zero after
the migration. Roll back with writers stopped. The down migration removes the
new settings and counters, maps 600 to zero and clamps other values above 500
to the old maximum. Restore a backup to recover the exact pre-upgrade settings.

Migration `059_delivery` raises the former defaults from 600 steps and
60 active minutes to 2,000 steps and 360 minutes for new runs. Other values
are preserved. The new response file metadata points to the original workspace
path and SHA-256. A changed or missing file cannot be presented as the old
result. Download the current version from the workspace. Project and temporary
pool snapshots retain previous versions. Only the latest distinct version of
each path appears by default.

## Other limits

- By default, 10 active launches per user, one per conversation; 30 attempts to send in 10 minutes. The administrator changes the limit (1-100) to "Administration → Assistant." Takes into account the queue, execution and waiting for permission; check the atomic for the user.
- Messages up to 32,000 characters; context paths up to 120,000 characters; conversations up to about 1,000 thread messages. These are application limitations, not exact tokenizer models: a smaller model context can lead to ISP error.
- The limit of output tokens is determined by the catalog of the model or its administrative redefinition: additional protection of text size is 2,000,000 characters; individual model requests allow 180 seconds. Plain chat and manual compaction have no aggregate ten-minute deadline. Code runs have a configurable active-work budget, excluding pending and decided action-approval intervals (overlaps count once). The worker heartbeat cancels expired work with `AGENT_TIMEOUT`; cancellation, authorization and lease checks remain live while waiting. The queue job has a separate operational maximum of 24 hours, including approval waits, instead of the former 65-minute ceiling.
- Usage is saved when the adapter receives the provider’s non-zero values. The lack of usage is not replaced by valuation. Cost, organization budgets, and the exact tokenizer have not yet been implemented.
- The list shows the last 200 conversations; full search/pagination is the next iteration. Event history is stored until the conversation is deleted; snapshots increase storage for long answers; Retention/compact will require a separate migration and resync contract.
- Text-based OpenAI Chat Completions stream is supported. Compatibility of a particular model and its extensions is not guaranteed by a single successful test. Tools are available through the workspace. The chat shows reasoning supplied by the provider. [Image generation and editing](#image-generation-and-editing) use separate tools. Audio is unavailable.
- Markdown is displayed without raw HTML and MDX; CSP does not allow arbitrary scripts and external images.The chat client is loaded by a separate chunk after logging in.

## Checks.

`npm run check` checks types, builds, package boundaries, modular tests and licenses. `TEST_DATABASE_URL=... TEST_S3_ENDPOINT=... S3_ACCESS_KEY=... S3_SECRET_KEY=... npm run test:integration` creates random test databases; do not use production credentials.

For manual check after assembly: `TEST_DATABASE_URL=... node --import tsx tests/manual/chat.ts`. The stand listens only to the loopback and opens by `http://localhost:53019/` (another host name so that its cookies do not intersect with the main installation on 127.0.0.1), creates a temporary database and an artificial user `stage3@example.test` with a password `Runoza-stage3-test-only!`. SIGTERM / SIGINT deletes this stand. The password is only for a one-time local test. By default, it is used without paid fixture.

`RUN_LIVE_MODELS=true` additionally performs short queries via OpenRouter and LiteLLM and reads the settings from the ignored `.env.stage0`. This is an obvious paid opt-in, not part of the standard tests.

## Working area

The chat takes up the entire height of the window, the messages are scrolled separately from the input field. Enter sends a message, Shift+Enter adds a line. In the lower Settings menu, the account is available and, according to the role, the providers / administration. Unsaved forms and messages are protected by a warning when leaving. More: [justification and verification of the interface](research/ui-workspace-redesign.md).

## Catalogue and reasoning

The `010_models` migration saves the previous authorized list and adds directory cache and override. The selected reasoning settings are checked on the server and fixed to run before posting to the queue. The change of settings by the administrator does not change the query already made. Details are [models.md](models.md).


## Titles, history and context (6.2)

Settings → Administration → Assistant: Auto name, specific model turned on, or Turned off. The car prefers known small families of models among the included, then the first available; the selected model is shown in the settings. This is a preference list, not a comparison of current prices. The name of a new conversation is generated by the first question (one attempt, up to 15 seconds); if a crash, the abbreviated question remains. Existing and manually renamed conversations are not automatically renamed.

The last run error can be closed. This is stored separately for the user, including the reboot, but the historical error remains in the disclosed run history. Regeneration requires explicit action.

Underneath the answer is a disclosing story with duration, reasoning, and tools. Reasons are only displayed if the provider sends them; old answers are not supplemented by retroactively. Time includes waiting for queues and permissions. Actions of copying Markdown, a separate branch, repeating, and time appear when hovering or keyboard navigation. On touch devices, actions are available without hovering.

A separate branch copies the chosen message path, attachments, and stored reasoning, but not the processes, the work folder, or the launch history. When branched from a question, the question opens as a draft for editing.

The conversation information shows the input context used for the last call and the remainder relative to the model directory. The color changes by 70% and 90%. This is a snapshot of the last request, not an exact count of the next message. Without use or context capacity, the data is missing. The title auxiliary query is not yet included in the conversation statistics.

Before upgrading, use all migrations, including `011_chat_experience`, when the API/worker is stopped.

## Activity and expansion (stage 7)

In the side list, the gray indicator is the queue, the pulsating green is the execution, the orange is the waiting for resolution. Status is available in text in the hint and for the on-screen announcer; reduced-motion turns off animation. The list is updated every three seconds. Once completed, the indicator disappears. [Skills and MCP](extensions.md) are selected by the Extension button next to the model.

## Context budget

Pinned MCP schemas and conversation content share a token budget; there are no separate
50,000/120,000-character gates. The effective context window comes from the model's
manual **Model context tokens** setting, then provider/catalog metadata; an unknown
window falls back to 131,072 tokens. Set the actual window for local aliases.
The effective maximum output (manual setting, then catalog) is reserved and sent as
`max_tokens`; when unknown it defaults to 8,192 tokens, capped at one quarter of the
window. An additional 1% of the window (at least 128 tokens) is reserved for protocol
overhead. Context and output settings are snapshotted when a run is queued.

Local BPE counting uses the patterns and merge ranks from `js-tiktoken`. A priority
queue updates only adjacent pairs after each merge to keep long words responsive.
Modern GPT/o-series identifiers use
o200k_base, older GPT identifiers use cl100k_base. Other/local models use cl100k_base
with a 20% margin, which is an estimate, not their native tokenizer. Provider-side
counting can differ. Literal special-token strings are treated as text.

The initial check includes history, extracted attachments, retrieved passages, project
and skill instructions, and pinned schemas. Each model request is checked again using
its actual message/tool payload, including later tool results. Oversized requests are
rejected without silently dropping pinned tools or truncating the conversation. Errors
at submission include estimated input, input budget, context window and output reserve.

### Automatic and manual compaction

Use `/compaction` (optionally followed by a focus instruction) to summarize older
context while preserving the full visible history. During an active run the command
waits for a safe point. The agent also compacts automatically before its input
budget is exhausted, including after MCP tool results within one task. See
[compaction design, persistence and validation](compaction.md).
