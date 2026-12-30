---
title: Artifacts
---

## Publish from a conversation

In **Code** mode, ask “Use the artifacts skill to publish a private dashboard named Sky with index.html, a stylesheet, a script and a logo. Return the link.” Code and MCP must be enabled. The [skill](guide:skills/) pins six built-in tools. No external MCP connection is needed. Normal [approval rules](guide:permissions/) apply.

Open **Artifacts** to search by title, description or author and see creation and update times. To update an app, paste its link or `/a/name-hash/` in the chat and describe the changes. The live version stays available while you edit. Publishing again keeps the URL.

In a personal server chat the [reviewer](guide:review/) can approve publishing an app that only you can access. Include the link when asking for an update. Shared apps, changes to access and drafts with edits from another session need your confirmation.

## Decide who can open the link

Owners choose **Share**, select an audience and save. **Only me** is the default. **My organization** gives signed-in members read access. **Anyone with the link** requires no sign-in. For restricted links, sign in to the same server in the browser opening the link.

Enter a member’s email and grant **Viewer** to read published files or **Editor** to edit drafts and publish too. Only the owner can manage access or delete the whole app. Invitations survive changes to general access. Revoke them individually or explicitly ask the agent to make the app owner-only and revoke all invitations. The agent can enable organization access. Anonymous access is enabled in the UI.

## Prepare files

Use `index.html` at the root and relative paths. Include scripts, styles, images and fonts locally. The sandbox blocks external requests, form submissions, workers and local storage. Reload the original link if private assets expire after an hour. Store no secrets in published files.

The agent uses `artifact_list`, `artifact_create`, `artifact_read`, `artifact_upload`, `artifact_publish` and `artifact_visibility`. Upload up to 64 changes per batch and 256 files totaling 64 MiB per draft. The server stores files in S3 and checks access on each request. Allow up to 1,000 apps and 1 GiB of artifact files per organization, including drafts.
