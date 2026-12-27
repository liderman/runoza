---
title: Conversations
---

Choose **New conversation**, pick an enabled model and send your first prompt. Start inside a project to use its instructions and share the conversation with members. A personal conversation stays private.

## Share photos

Use **+ → Attachments**, drop files on the composer or paste from the clipboard. Uploaded images appear in the draft immediately. Review their order and remove extra files before sending. A message accepts up to ten files. Use PNG, JPEG or still WebP up to 10 MiB and 20 megapixels per image.

Try “Create a living room with the table from the first photo and the sofa from the second.” For a replacement, attach the original and a sample. Try “Replace the jacket in the first photo with the jacket from the second. Keep the face and background.” To edit a previous result in this branch, refer to that answer and attach the new sample.

To compare a result with its sample, ask “Compare the jacket in the latest answer with the second photo. Check the color, cut and pockets.” The image analysis model receives both images together. When revising an image, the analysis model compares the new draft with the original inputs and the strongest previous version if they fit in one request. When **Use masks** is enabled for the editor, the agent can select a region, compare a draft with the request and refine the edit. To specify an exact region, attach a [mask](guide:models/) and identify it by name. When replacing an object, specify the scene to keep and the photo to take the object from.

For precise lettering, ask “Use Python to add Happy New Year! to the last poster and return a PNG.” With code execution enabled, the assistant can copy the image into the [workspace](guide:workspace/) for processing. The usual write and command approvals apply.

## Explore alternatives

- Retry an answer to generate a second version. Switch between responses to compare them.
- Edit an earlier question to create a branch while keeping the original history.
- Fork from a message to open a separate conversation in the same project.

## Long tasks

Closing the browser tab lets the server worker continue. Use **Stop** to interrupt generation. For a long discussion, compact the context to carry a summary into the next request. Keep exact source material in [project files](guide:projects/) for later reference.

[Technical reference on GitHub](https://github.com/liderman/runoza/blob/main/docs/chat.md)
