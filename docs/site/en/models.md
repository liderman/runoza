---
title: Connect a model
---

The administrator sets up a provider and chooses which models the team can use.

## Add a connection

1. Open **Settings → Model Providers**. Use `https://openrouter.ai/api/v1` for OpenRouter or enter your OpenAI-compatible base URL, including `/v1`. Supply the provider key if required.
2. Save. The server queries `/models`. On Docker Desktop use `host.docker.internal` for a model running on the host. In a container, localhost points back to the container.
3. Open **Settings → Models**, find the model and enable it. If discovery is unavailable, choose **Add by ID** and enable the new entry.

## Curate the catalog

New models start disabled. Search by name, ID, group or connection. Group actions affect only matches, including results on other pages. Refreshing the list preserves your selections and manual overrides.

![An in-house GPU and OpenRouter in the model catalog](/models-en.webp)

Click a model name to edit its group and reasoning settings. In chat, filter the list by provider. For instance, pick your own GPU for internal meeting notes and a hosted API for translating a public announcement.

For sensitive work, also check the models used for [auto-approval](guide:review/), visual analysis and [browser checks](guide:browser/#captcha). Each call can send some data to another provider.

## Generate and edit images

1. Under **Models**, refresh the catalog, enable the model and click its name. Expand **Images**.
2. Check the detected capabilities. If LiteLLM reports generation alone and you have verified that the endpoint also edits images, set **Instruction editing** to **Yes**. Check the input count and PNG mask support. For standard `/images/generations` and `/images/edits` endpoints, select OpenAI Images. For OpenRouter, leave the protocol on automatic. Save your changes.
3. In the administration panel, open **Assistant behavior**. Choose the generation and editing models independently and save. You can use one model for both operations. Setting either selector to **Off** removes that tool on the next request. Image analysis has its own setting.

Try asking for an image of a red teapot, then ask the assistant to turn it blue. The editor receives the selected image and your instructions. The original stays in the conversation and the next reply includes a new version. Check the selected provider before sending personal photos.

For creation from photos, select an editor with enough input slots. The first picture counts toward that limit. An optional PNG mask must match the first picture's size. Transparent pixels indicate where to edit. Mask support depends on the provider and protocol. For OpenRouter choose a model with image inputs. The mask field is available only for compatible OpenAI Images editors. All inputs including the mask must fit in 32 MiB.

## Test the connection

Start a [new conversation](guide:chat/), select your model and ask it to summarize a test paragraph. A catalog refresh only verifies discovery. A reply tests generation.

The reasoning control shows levels supported by that model. Changing models resets it. Check your provider’s handling of prompts and files before using sensitive data. Hosted APIs can charge for requests.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/models.md)
