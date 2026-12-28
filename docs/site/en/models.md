---
title: Connect a model
---

A system administrator connects an API and selects the models available to the organization. For the first reply, enable both a connection and at least one chat model. Open **Settings** in the sidebar.

## Add a connection

1. Select **Model providers → Add provider**. If available, a models.dev preset fills in the name, type and URL. You can also enter them manually. Give the connection a recognizable name such as Local GPU. Your team sees it when selecting a model.
2. Choose the type and API base URL. For **OpenRouter**, keep `https://openrouter.ai/api/v1`. For **OpenAI-compatible / LiteLLM**, enter the base URL of a Chat Completions API, usually ending in `/v1`. Omit `/models`, `/chat/completions`, credentials and query parameters.
3. Verify the URL and paste the **API key** from your provider. Choose the preset and type first, since switching either clears the key field. For a compatible server that accepts requests without a key, explicitly select **This server does not require authentication**.
4. Leave **Enabled** checked and select **Save provider**. The Runóza server requests the `/models` catalog. **Test saved connection** repeats the discovery request after saving. Test an actual reply in chat.
5. Close the dialog, choose **Manage models** and enable one model. Start a [chat](guide:chat/), select it by name and provider and ask for a summary of a short sample paragraph.

**For Docker Desktop.** If the API runs on your host and Runóza runs in a container, try `http://host.docker.internal:11434/v1` with your own port. Check that the API accepts connections from the container. Inside a container, `localhost` refers to that container.

**To replace a key**, choose **Edit**, enter the new key and save. Leaving it blank at the same URL keeps the encrypted key. Changing the URL requires entering the key again. Saving with the no-authentication option clears the old key. To suspend all models on the connection, clear **Enabled** and save. Model settings are retained.

## Curate the catalog

Open **Settings → Models**. Opening this section refreshes missing catalogs and those older than 24 hours. Select **Refresh** next to a provider to update immediately. If discovery fails, the previous catalog remains available. A refresh preserves previous IDs, enabled states and manual settings. New models start disabled.

![An in-house GPU and OpenRouter in the model catalog](/models-en.webp)

- **Search** matches names, IDs, groups, connections and displayed capabilities. Changing the search clears any selection.
- **The switch on the right** immediately changes availability for one model. Checkboxes on the left select rows for **Enable** and **Disable**. **Select matching** includes all matches, even outside the visible area.
- **Enable group** and **Disable group** immediately affect all matches in that group regardless of the checkboxes. With an empty search they affect the whole group.
- **Add by ID** works for APIs without model discovery. Choose a connection, copy the exact API identifier and select **Add**. Enable the new entry. If the ID already exists on this connection, click its name to edit it. Adding it again resets manual settings.

## Check the model details

Click the model name. Where available, the dialog lists supported input and output types, tool support and reference prices per million tokens, including cache rates. Check actual prices and access against your provider plan.

| Field | What to enter |
| --- | --- |
| Group | A shared name to organize catalog entries. Clear it to group automatically by provider data or model ID. |
| Model context tokens | The total input and output window. Enter the actual window for a local alias. Leave blank for the catalog or reference value. If unknown, Runóza assumes 131,072 tokens. |
| Maximum output tokens | A positive integer. Leave room for the question, history, tools and a safety margin. Reasoning may count toward the output. Clear the field to restore the catalog limit. |

If the output limit is unknown, the provider determines the response length. Runóza reserves up to 8192 tokens, at most a quarter of the window, when calculating available context. Entering a larger value cannot increase the server’s capacity.

Open **Images** to configure [generation, editing and masks](guide:images/). Image-only models may be absent from the chat picker. Save changes in the model dialog.

## Configure reasoning

Start with **Automatic**. Runóza checks provider metadata, then a built-in profile for the exact ID. Unknown levels stay hidden in chat. **Not supported** hides the control. The model may still reason internally.

For a local alias with a known API, choose **Manual configuration** and select a request format.

| Format | What the API receives |
| --- | --- |
| `openrouter` | `reasoning.effort` for a selected level or `reasoning.enabled=false` for Off. |
| `reasoning_effort` | The level name in the field of the same name. Use for compatible servers accepting this parameter. |
| `thinking_budget` | A token budget for each level except Off. Enter a whole number of at least 1024 and strictly below the output limit. For example, reserve 2048 tokens with an output limit of 8192. |
| `enable_thinking` | A `chat_template_kwargs.enable_thinking` switch. All levels except Off have the same effect. |

Check at least one supported level. Choose a **Default level**. **Provider default** leaves the choice to the server. **Off** explicitly requests disabled reasoning when supported. Save and try a reply. Switching models in chat resets the selected level. To remove the manual profile, select Automatic again and save.

## Troubleshoot a missing model

- **Empty catalog.** Check the base URL, connectivity from the Runóza server and the key. If the provider lacks `/models`, add the ID manually.
- **Listed only in the catalog.** Check both the connection and model switches. Check **Images → Show as a chat model** in the model dialog. Clear search and provider filters in chat.
- **Discovery works but replies fail.** Check key access and remaining quota. Restore automatic reasoning and compare context and output settings with the actual server limits.

Before using sensitive information, review the providers for [titles and image analysis](guide:assistant/), [auto-approval](guide:review/) and [browser checks](guide:browser/#captcha). Each may use a different provider from the chat model.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/models.md)
