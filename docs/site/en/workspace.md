---
title: Workspace, terminal and change history
sidebar:
  label: Files and terminal
---

Ask an administrator to enable **Administration → Available features → Code**. Start with a disposable copy of a project without live secrets. In a new conversation choose **Work in** before the first run. Start a separate conversation to change locations later.

## Choose a location

- **Runóza server** works from the browser and desktop. Standard Compose includes a shared Linux terminal. Each user has a persistent home directory and each conversation has a folder. Editors in a shared project conversation use the conversation owner’s terminal account. This container shares a kernel, network and resources. Use it with trusted teammates.
- **Local · choose folder…** requires the [desktop app](guide:desktop/). Keep the device connected. Even in a shared project, only the device owner can start a new request in a conversation linked to a local folder. Commands run with your OS permissions. In either location the shell can access other paths available to its account.

Start with [Ask me](guide:permissions/). Try “Read the failing test, explain the cause and propose a fix before editing.” To review multiple steps first, choose [Plan mode](guide:agents/).

## Use files and terminals

1. Open **Files & terminal** in the conversation header. Choose **Start environment** if prompted. Check the local path or the label **Runóza server · this conversation’s files** at the top.
2. Open **Files**, navigate to the directory and select **New folder** or **New file**. Enter a name without a path. Edit a text file within the 60,000-byte UTF-8 limit and choose **Save changes**. If the disk version changed, compare it before writing again.
3. Select **Upload files** or drop them into the upload area. Each file can be up to 10 MiB. On a name conflict, the existing file stays intact. Rename the incoming file and retry. Choose **Download file** to get a result without publishing it to chat.
4. Open **Terminal → New terminal**. For a local terminal, approve opening it on your computer. Commands you type run immediately on either target. Switch between up to two terminals. In Linux, create a test file under **Files** and use `ls` to check that you see it. The `/workspace/` label may differ from the actual path shown by `pwd`. If disconnected, try **Reconnect**. Check the previous command’s outcome before repeating it.
5. Close a terminal individually or choose **Stop environment** to end commands and terminals. Restarting in this conversation preserves files. Closing the panel alone leaves work running. Server environments stop after inactivity. Check **Environment active until** when shown, especially before lengthy work.

If the server environment is unavailable, check the [terminal services](guide:server/). For local work, check device status and the folder grant.

## Get files in a reply

Workspace uploads are available to scripts. Use [attachments](guide:projects/) to send material to a model or ask it to read a specific path. The agent can copy image attachments from this branch into the workspace. Upload other originals directly under **Files**. For a photo, try “Use Python to make a thumbnail of the attached photo and return a PNG.” Normal transfer and command approvals apply.

In a reply, follow the file link or select **Download**. Each path shows its latest version first. Expand **Previous versions** for earlier results. Identical copies are grouped. A personal persistent workspace can keep a checksum-protected link to the original. If it changed, download the current version under **Files**. A local link requires the connected computer.

## Discuss specific lines

New edits retain paths and checksums. Only older entries with saved text versions support full comparisons and line references. For recent edits, inspect **Files** or use your version control history.

1. Open **File changes → All run changes** in an action card and select a path. If the latest run used code, you can also open its journal under **Files & terminal → File changes**. Check whether the write was confirmed. Shell observations can be incomplete and may not establish authorship.
2. Click a line number in the saved diff and Shift-click the end of the range. Alternatively choose **Before** or **After** and enter the first and last line numbers from 1 to 4,000 inclusive. For one line, enter its number twice. Changing sides clears the range. Select **Discuss selection**.
3. Add a question beside the reference. Each message accepts up to four references of up to 100 lines and 16 KiB each. Each excerpt comes from a saved revision. Ask the agent to reread the file to check its current state.

If the content is available, choose **Download saved revisions (JSON)**. You can also use this when the comparison is too large to display. After 30 days, server cleanup may remove saved revisions, making the comparison and rollback unavailable. Keep copies you need in advance.

## Restore a file

For recent edits, use a backup or your project’s version control history. Save the current file separately and compare revisions to preserve colleagues’ work. Restoring a file leaves external effects such as messages already sent in place.

### For API integrations

The Runóza interface has no rollback button. Older entries with stored revisions may qualify for the [server API](guide:server/). Both stages default to off. Only confirmed replacements of existing UTF-8 text with a continuous revision history are supported. New files, shell effects, subsequent edits or missing versions can prevent rollback of the entire run.

1. Keep the environment active, wait for work to finish and close terminals. Workspace write access is required. Local folders require the owner’s connected device.
2. Request a check with `POST /api/v1/runs/{id}/rollback-preview` and a unique UUID in `requestId`. Read the result with `GET` at the same path with `/{requestId}` appended. Preview leaves files unchanged. Limits are 25 files, 50 changes and 8 MiB. Verify the workspace, paths and checksums. Confirmation expires after 60 seconds.
3. Only after all checks pass and the restore has been approved can an integration submit `POST /api/v1/runs/{id}/rollbacks` with a new `requestId`, the preview ID in `previewId` and the returned `confirmation`. Send `GET` to the same path. It returns your last 50 operations for this run. Find the `id` returned by `POST` in `operations` and check each file in `items`. For partial results compare current files before taking further action.

[Backups and upgrades](guide:upgrades/)
