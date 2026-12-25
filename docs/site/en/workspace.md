---
title: Code and terminal
---

Ask the administrator to enable code execution for the organization. Choose a workspace before the first run.

## Server or local folder

The standard Compose stack includes Open Terminal. Each user has a persistent Linux home and each conversation has a folder. A shared project chat runs under the owner's terminal account. The container shares a kernel, network and resources. Use it with trusted teammates.

For local work, connect the [desktop client](guide:desktop/) and select a disposable project folder. Commands run with your OS permissions. A working directory does not isolate a shell.

## Upload a file

Open **Files**, navigate to the destination and choose **Upload files** or drop files into the upload area. Each file can be up to 10 MiB. If a name is taken, the existing file stays intact. Rename the incoming file and retry. **New file** creates an empty text file.

Files here are available to scripts in the workspace. To use a picture in the chat editor, [attach it](guide:chat/) or tell the assistant its workspace path.

## Review a change

Start with **Ask me**. Try “Read the failing test, explain the cause and propose a fix before editing.” Review the proposed command, then inspect the diff and test output. **Approve for me** requires a configured reviewer. **Full access** allows actions without routine approval in the selected workspace.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/server-code.md)
