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

## Test the connection

Start a [new conversation](guide:chat/), select your model and ask it to summarize a test paragraph. A catalog refresh only verifies discovery. A reply tests generation.

The reasoning control shows levels supported by that model. Changing models resets it. Check your provider’s handling of prompts and files before using sensitive data. Hosted APIs can charge for requests.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/models.md)
