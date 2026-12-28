---
title: Chats, queue and context
---

## Send a first request

1. Select **New conversation** in the sidebar. Only you can access a personal conversation. To collaborate, start in a [project](guide:projects/). Sidebar search matches conversation and project names.
2. Open the model picker beside the message. Filter by provider, name or ID. If the list is empty, ask an administrator to [enable a chat model](guide:models/). When switching providers, remember that the selected model receives context from this branch.
3. If **Reasoning effort** is available, start with the default. Increase it for demanding tasks, allowing for more time and tokens. Changing models resets effort. For commands, choose the [workspace](guide:workspace/) and [approval mode](guide:permissions/) first.
4. Type a question and press **Enter** or the send button. **Shift + Enter** adds a line. Messages can contain up to 32,000 characters. The first message creates the chat. Each chat keeps a separate draft when you switch.

The **+** menu also offers [attachments and project search](guide:projects/), [skills](guide:skills/) and [MCP](guide:extensions/). Remove unwanted chips before sending. Type `/` and choose an available skill to start with saved instructions.

## Clarify a task or queue a request

While the agent works, send a clarification such as “Flag contracts with no end date separately.” Compatible follow-ups reach the agent between steps. A request with different settings waits for a new run. If the agent is waiting for an answer or approval, respond in its card.

- Open **Pending messages** and expand **Request settings**. Check the model, mode, location, attachments, skills, MCP connections and change references. Pausing the queue holds upcoming requests. Use the separate stop button to interrupt the current run.
- If an entry needs attention, choose **Edit**. **Save and revalidate** keeps its existing settings. To switch to an available model, select it in chat first and save the entry with composer settings. Remove unwanted entries and resume the queue.
- If the connection drops during submission, use **Check receipt** first. If it was not accepted, choose **Retry same submission** to avoid a duplicate.

## Compare answers

Hover over a message or Tab to its actions. Copy Markdown, expand run details or choose how to proceed.

| Action | Result |
| --- | --- |
| Generate another answer | Get an alternative to the same question. Switch versions below the reply. |
| Edit and branch | Start a new branch with an edited prompt. Earlier history remains available. |
| Branch in new chat | Copy the message path and attachments into the same space up to this point. A selected question opens as a draft. Processes and the workspace stay behind. |

Use the title menu to rename the conversation or delete it with all branches. Stop active work before deletion. Closing the browser tab lets server work continue. Keep the desktop app connected for local commands.

## Check usage and free up context

Open **Conversation information** in the header to see the last response model, message and run counts, main agent steps, calls and token usage reported by providers. A dash means information is unavailable.

Open **Context** beside the composer to inspect instructions, tool definitions, messages and results. The estimate covers a prepared request and excludes the current draft. Provider figures and estimated cache reuse may differ.

Choose **Compact context** or send `/compaction Keep deadlines, section numbers and unresolved questions`. During a run, compaction waits for a step boundary. It also runs automatically near the limit. The model receives a summary while history and complete tool results remain available. Verify quotations against originals. If the request is still too large, remove unnecessary attachments and tools or start a new conversation.

[Plans, activity and recovery](guide:agents/)

## Share photos

Use **+ → Attachments**, drop files on the composer or paste from the clipboard. Uploaded images appear in the draft immediately. Review their order and remove extra files before sending. A message accepts up to ten files. Use PNG, JPEG or still WebP up to 10 MiB and 20 megapixels per image.

Try “Create a living room with the table from the first photo and the sofa from the second.” For a replacement, attach the original and a sample. Try “Replace the jacket in the first photo with the jacket from the second. Keep the face and background.” To edit a previous result in this branch, refer to that answer and attach the new sample.

To compare a result with its sample, ask “Compare the jacket in the latest answer with the second photo. Check the color, cut and pockets.” The image analysis model receives both images together. When revising an image, the analysis model compares the new draft with the original inputs and the strongest previous version if they fit in one request. When **Use masks** is enabled for the editor, the agent can select a region, compare a draft with the request and refine the edit. To specify an exact region, attach a [mask](guide:images/) and identify it by name. When replacing an object, specify the scene to keep and the photo to take the object from.

For precise lettering, ask “Use Python to add Happy New Year! to the last poster and return a PNG.” With code execution enabled, the assistant can copy the image into the [workspace](guide:workspace/) for processing. The usual write and command approvals apply.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/chat.md)
