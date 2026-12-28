---
title: Workspace, terminal and rollback
---

Ask an administrator to enable **Administration → Available features → Code**. Start with a disposable copy of a project without live secrets. In a new conversation choose **Work in** before the first run. Start a separate conversation to change locations later.

## Choose a location

- **Runóza server** works from the browser and desktop. Standard Compose includes a shared Linux terminal. Each user has a persistent home directory and each conversation has a folder. Editors in a shared project conversation use the conversation owner’s terminal account. This container shares a kernel, network and resources. Use it with trusted teammates.
- **Local → Choose folder** requires the [desktop app](guide:desktop/). Keep the device connected. Commands run with your OS permissions. In either location the shell can access other paths available to its account.

Start with [Ask me](guide:permissions/). Try “Read the failing test, explain the cause and propose a fix before editing.” To review multiple steps first, choose [Plan mode](guide:agents/).

## Use files and terminals

1. Open **Files & terminal** in the conversation header. Choose **Start environment** if prompted. Check the path at the top.
2. Open **Files**, navigate to the directory and select **New folder** or **New file**. Enter a name without a path. Open a text file, edit it and choose **Save changes**. If the disk version changed, compare it before writing again.
3. Select **Upload files** or drop them into the upload area. Each file can be up to 10 MiB. On a name conflict, the existing file stays intact. Rename the incoming file and retry. Choose **Download file** to get a result without publishing it to chat.
4. Open **Terminal → New terminal**. Switch between up to two terminals. In a Linux shell run `pwd` and compare the path with the conversation folder. If disconnected, try **Reconnect**. Check the previous command’s outcome before repeating it.
5. Close a terminal individually or choose **Stop environment** to end commands and terminals. Restarting in this conversation preserves files. Closing the panel alone leaves work running.

If the server environment is unavailable, check the [terminal services](guide:server/). For local work, check device status and the folder grant.

## Get files in a reply

Workspace uploads are available to scripts. Use [attachments](guide:projects/) to send material to a model or ask it to read a specific path. To process an attachment, ask the agent to copy it to the workspace, for example “Use Python to make a thumbnail of the attached photo and return a PNG.” Normal transfer and command approvals apply.

In a reply, follow the file link or select **Download**. Each path shows its latest version first. Expand **Previous versions** for earlier results. Identical copies are grouped. A personal persistent workspace can keep a checksum-protected link to the original. If it changed, download the current version under **Files**. A local link requires the connected computer.

## Discuss specific lines

1. Open **File changes** in an action card. Choose **All run changes** and select a path. Check whether the write was confirmed. Shell observations can be incomplete and may not establish authorship.
2. Click a line number in the saved diff and Shift-click the end of the range. Alternatively choose **Before** or **After** and enter line numbers. Select **Discuss selection**.
3. Add a question beside the reference. Each message accepts up to four references of up to 100 lines and 16 KiB each. Each excerpt comes from a saved revision. Ask the agent to reread the file to check its current state.

## Preview and apply rollback

Both stages are [disabled by default on the server](guide:server/). After the run ends, the workspace owner can choose **Preview rollback of entire run**. Preview leaves files unchanged. Verify the folder, paths, before and after revisions and the current disk state.

Rollback supports confirmed replacements of existing UTF-8 text files with an intact chain of saved revisions. Newer edits, file creation or deletion, shell effects and missing versions can prevent a whole-run rollback. Back up the current files and resolve conflicts manually.

When all checks pass and application is enabled, choose **Apply rollback** and confirm the listed files. Versions are checked again. Closing the dialog does not cancel the operation. Open the **Rollback journal** to stop remaining writes or check individual outcomes. For partial or unknown results compare files before retrying. Chat history and external effects remain. Keep a separate [backup](guide:upgrades/).
