---
title: Chats, queue and context
sidebar:
  label: Chat and context
---

## Send a first request

1. Select **New conversation** in the sidebar. Only you can access a personal conversation. To collaborate, start in a [project](guide:projects/). Sidebar search matches conversation and project names.
2. Open the model picker beside the message. Filter by provider, name or ID. If the list is empty, ask an administrator to [enable a chat model](guide:models/). When switching providers, remember that the selected model receives context from this branch.
3. If **Reasoning effort** is available, start with the default. Increase it for demanding tasks, allowing for more time and tokens. Changing models resets effort. For commands, choose the [workspace](guide:workspace/) and [approval mode](guide:permissions/) first.
4. Type a question and press **Enter** or the send button. **Shift + Enter** adds a line. Messages can contain up to 32,000 characters. If the chat does not exist yet, the first message creates it. You can switch between chats and return to each draft in the same window until you reload or close it.

New chats remember your last model, reasoning effort and approval mode. Existing conversations keep their own settings.

Select an image in a reply to enlarge or save it. HTML opens in the embedded desktop browser or a new web tab. Right-click to download or choose a browser on desktop. Preview supports standalone HTML files up to 16 MiB. It excludes neighboring files and external resources. Web previews also disable scripts.

On wide screens, expand the sidebar to see search. Search covers the loaded list of up to 200 most recently updated chats and 200 most recently created projects. Select a project folder to expand or collapse its chats. Use the new chat icon beside its name to start a conversation. Each folder initially lists up to five chats. Choose **Show all** for the rest. During search, folders expand to show all matching chats in the loaded list. If the project name matches, you see all its loaded chats. **Recent chats** includes personal and project conversations in order of last update. The sidebar’s compact state is remembered on this device. On macOS desktop, use **Back** and **Forward** in the title bar or `⌘ + [` and `⌘ + ]` to revisit recent pages.

The **+** menu also offers [attachments and project search](guide:projects/), [skills](guide:skills/) and [MCP](guide:extensions/). Remove unwanted chips before sending. Type `/` and choose an available skill to start with saved instructions.

Every new conversation starts in automatic mode. The agent decides when to show a widget. Change the mode in **+ → Interactive answers**. [Ask about a chart, table or form](guide:widgets/)

## Dictate a message

Select **Dictate** beside Send and allow microphone access. Wait for the timer, say a phrase and select **Done**. Review the draft before sending it. Select the cross to cancel recording.

[How dictation works](guide:dictation/) · [Enable for your organization](guide:dictation/#organization-setup) · [Troubleshoot the microphone](guide:dictation/#troubleshooting)

## Clarify a task or queue a request

While the agent works, send a clarification such as “Flag contracts with no end date separately.” The person who started the run can send a text-only update between steps with the same model, settings and tools. Attachments, change references, project search and model changes require a separate run. Updates cannot skip earlier requests in the queue. If the agent is waiting for an answer or approval, respond in its card.

- Open **Pending messages** and expand **Request settings**. Check the model, mode, location, attachments, skills, MCP connections and change references. In a project, members can read the queue. Only the author with write access can edit an entry. Project owners and editors can remove entries or pause the queue. The queue accepts up to 100 pending requests. Pausing holds upcoming requests, including updates. After a cancellation or failure, check whether the queue paused. Use the separate stop button to interrupt the current run.
- If an entry needs attention, choose **Edit**. **Save and revalidate** keeps its existing settings. To change models, select one in chat and choose **Save with composer settings**. This also applies the current reasoning effort, mode, skills and MCP connections. The entry keeps its attachments, search scope and references. Remove unwanted entries and resume the queue.
- If the connection drops during submission, use **Check receipt** first. If it was not accepted, choose **Retry same submission** to avoid a duplicate.

## Compare answers

Hover over a message or Tab to its actions. For long prompts choose **Expand request** to read the full text. **Copy Markdown** copies the entire original message, including a collapsed prompt. A check mark confirms the copy. The copy button inside a code block copies only that block.

| Action | Result |
| --- | --- |
| Generate another answer | Get an alternative to the same question. Selecting a version below the reply changes the active branch for everyone in the chat. The next message continues from that version. |
| Edit and branch | Start a new branch with an edited prompt. Earlier history remains available. |
| Branch in new chat | Copy the message path and attachments into the same space up to this point. A selected question opens as a draft with its change references. Reattach files and reselect search for that question. Processes and the workspace stay behind. |

Use the title menu to rename the conversation or delete it with all branches. Stop active work before deletion. Closing the browser tab lets server work continue. Keep the desktop app connected for local commands.

## Check usage and free up context

Open **Conversation information** in the header to see the last response model, message and run counts, main agent steps, calls and token usage reported by providers. A dash means information is unavailable.

Open **Context** beside the composer to inspect instructions, tool definitions, messages and results. The estimate covers a prepared request and excludes the current draft. Provider figures and estimated cache reuse may differ.

Choose **Compact context** or send `/compaction Keep deadlines, section numbers and unresolved questions`. The first 2,000 characters of instructions after the command are used. During a run, compaction waits for a step boundary. It also runs automatically near the limit. The model receives a summary while history and complete tool results remain available. Verify quotations against originals. Compaction keeps the message count unchanged. Once the chat has 1,000 messages across all branches, start a new one and bring over a short summary. If the request is still too large, remove unnecessary attachments and tools or start a new conversation.

[Plans, activity and recovery](guide:agents/)

## Share photos

Use **+ → Attachments**, drop files on the composer or paste from the clipboard. Uploaded images appear in the draft immediately. Review their order and remove extra files before sending. A message accepts up to ten files. Use PNG, JPEG or still WebP up to 10 MiB and 20 megapixels per image.

Try “Create a living room with the table from the first photo and the sofa from the second.” For a replacement, attach the original and a sample. Try “Replace the jacket in the first photo with the jacket from the second. Keep the face and background.” To edit a previous result in this branch, refer to that answer and attach the new sample.

To compare a result with its sample, ask “Compare the jacket in the latest answer with the second photo. Check the color, cut and pockets.” For a side-by-side comparison, [configure image analysis](guide:images/) with a model that accepts both images in one request. During editing, the agent can also compare a draft with the original inputs and a previous version if they fit together. Enabling **Use masks** for a compatible editor lets the agent target a specific region. To specify an exact region, attach a [mask](guide:images/) and identify it by name. When replacing an object, specify the scene to keep and the photo to take the object from.

For precise lettering, ask “Use Python to add Happy New Year! to the last poster and return a PNG.” With code execution enabled, the assistant can copy the image into the [workspace](guide:workspace/) for processing. The usual write and command approvals apply.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/chat.md)

[Personal and project memory](guide:memory/)
