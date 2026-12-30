---
title: Plan a pilot deployment
sidebar:
  label: Pilot deployment
---

Start with one task, such as finding a renewal date in a contract. Prepare a sample contract with fictional details as a TXT, Markdown or text-based PDF file. Use the same release, `{{release}}`, for the server and desktop app.

## Trace each data path

| Action | What to check |
| --- | --- |
| Chat | The selected provider can receive branch history, project instructions and attachment contents. When switching providers for public work, start a new conversation outside the private project. |
| Titles and images | In [Assistant](guide:assistant/), check who receives the start of the first message (possibly including attachment text or excerpts of edits) and which models handle analysis, generation and editing. |
| [Dictation](guide:dictation/) | The transcription provider receives the complete recording after **Done**. Check any proxy routing too. |
| Document search | Retrieved passages enter the model context. Check the provider before your first query. |
| Action review | Reviewers receive task and action details. If a second reviewer is configured, check both models. |
| Desktop work | File contents read by tools and command output pass through the server. Screenshots may reach the image analysis model. |
| External tools | Search and MCP connect to their own services. For an internal deployment, restrict outbound connections at the infrastructure level and verify the routes with test data. |

Runóza connects to an existing inference API. For local use, serve a model on your hardware and provide an endpoint the Runóza server can reach. [Configure a model](guide:models/)

## Test access with separate accounts

1. [Start the server](guide:install/) and configure HTTPS with the exact URL in `PUBLIC_ORIGIN`. A browser is sufficient for the first sign-in.
2. [Connect a chat model](guide:models/) and enable project document search in **Administration → Available features**. Create separate accounts for an editor and a viewer. [OIDC sign-in](guide:team/) is optional and does not grant project access.
3. Create a [test project](guide:projects/), upload the contract and send a first message in a project chat. Grant both accounts their respective project roles. Check that a viewer can download the contract and read the shared conversation, while an editor can change project content. Verify that a nonmember cannot see project materials.
4. As the editor, choose **Make searchable** on the contract and wait for indexing. In the project chat, choose **+ → Search project files** and ask for the renewal deadline with a citation. Compare the passage and its surrounding text with the original.

## Before introducing real data

- Enable only the tools your pilot needs. Review actions manually before testing [automatic approval](guide:review/) on sample tasks.
- The standard server terminal shares resources across users and assumes a trusted team. Local commands run with the user’s operating system permissions. [Choose a workspace](guide:workspace/)
- Desktop archives for this release lack a production signature. If your policy requires signed applications, use the web client. The agent’s embedded browser and window access require the desktop app.
- Practise [restoring a backup](guide:upgrades/) in an isolated environment. Verify chats, files and model connections after restoring.
