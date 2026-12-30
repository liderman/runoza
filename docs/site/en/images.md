---
title: Generating and editing images
sidebar:
  label: Working with images
---

Runóza can describe a photo, generate an image from text or edit an existing image. A system administrator assigns a model to each operation separately. Editing works without image analysis. Automatic draft checks require an analysis model too.

[Provide source images](#3-prepare-the-inputs) · [Limit the edit area](#4-restrict-the-edit-area-if-needed) · [Compare APIs](guide:capabilities/#connection-matrix)

## 1. Check model capabilities

Under **Settings → Models**, refresh the [catalog](guide:models/), enable the model, click its name and expand **Images**. Start with **Auto**. If the catalog is incomplete, check with your provider and override only verified capabilities.

- **Image protocol.** Choose **OpenAI Images · LiteLLM** for `/images/generations` and `/images/edits`. For an API using `/images`, choose **OpenRouter Images**. If your server uses `/chat/completions` with `modalities`, choose **Chat Completions · modalities**.
- **Text to image** makes the model eligible as a generator. Enable it when the model creates images from text alone.
- **Instruction editing** is needed for input images. If LiteLLM reports generation alone but you have also tested editing, select **Yes**. Additional editor options appear. Selecting **No** clears mask settings.
- **Maximum input images** includes the first image and all references. Replacing an object in a scene with one from another photo needs at least two slots. Runóza allows up to 16. Providers may accept fewer. A separate mask does not take a slot. Check the input range shown below the settings. Some editors require multiple inputs.
- **Pixel dimensions** should be enabled if the API accepts explicit dimensions. This field is hidden for Chat Completions. Available aspect ratios, resolutions, quality levels and backgrounds depend on the model.
- Leave **Show as a chat model** off for image-only output. Chat and analysis require text responses. With **Auto**, a model configured for generation or editing is hidden from chat unless the catalog lists it as a chat model.

**Reset image settings** clears the manual overrides in this section, including mask usage. Save the model dialog to apply changes.

## 2. Assign tools

Open **Settings → Administration → Assistant**. Select the models and choose **Save**. You can use one model for multiple roles if it supports the corresponding operations. **Off** disables only that tool.

| Setting | What the provider receives | How to test in a new chat |
| --- | --- | --- |
| Image analysis | Images from attachments, workspace files, MCP or screenshots for analysis. Chat receives text. | Attach a sample chart and ask for the labels. |
| Image generation model | The description and output options. | Ask for a red teapot on a white table. |
| Image editing model | Instructions, selected input images and a mask if the API accepts it. | Ask to turn the teapot blue while preserving the background. The reply includes a new file and the original stays in chat. |

If a list is empty, check that [both connection and model are enabled](guide:models/). For analysis, list the model in chat and verify that it accepts image input. For editing, check **Instruction editing**. Turn off read-only **Plan mode** before generating or editing images.

## 3. Prepare the inputs

Add files using **+**, drop them on the composer or paste them. Check the order and explain how to use each file. For example, “Keep the room in the first photo and replace the chair with the chair from the second photo.” For comparison, ask “Compare the result with the first photo and list changes to the background.”

Use PNG, JPEG or still WebP. Each file can be up to 10 MiB and 20 megapixels, with a maximum of 16,384 pixels per side. Attach up to 10 files in one message. You can also refer to images in previous messages. For editing, keep all inputs including the mask within 32 MiB.

For analysis, you can ask for a close-up of a region on the first image, with up to 4× zoom. Reference images stay whole. A comparison supports one main image and up to 16 distinct references, with a total limit of 32 MiB both before and after preparation. If the text is hard to read, ask about a smaller area or compare fewer files.

For fine print, the agent can first ask the model to locate a target. If the model identifies its center and orientation, the agent sends both the full view and an enlarged crop of the original in a second request. To read rotated labels or instrument displays, the agent can show the same image or crop at four orientations in one request. The provider must support multiple images. This may use more tokens. Verify uncertain readings against a scale or another photo.

## 4. Restrict the edit area if needed

Masks start off. Try the instructions and source images first. If the editor changes too much, enable **Images → Use masks** in the model dialog and save. This lets the agent and its children select a region. For precise boundaries, attach a PNG mask matching the dimensions of the first image and identify it by name. Transparent pixels indicate the edit area. The mask must contain at least one fully transparent pixel. Keep the output aspect ratio the same as the first image.

**API accepts a PNG mask** is available for OpenAI Images. With masks enabled, choose **Yes** if the API accepts a separate PNG. Runóza sends the selection to the editor. With **No**, OpenRouter Images or Chat Completions, Runóza applies the mask locally after editing. Switching away from OpenAI Images clears the manual API mask setting. Switching to Chat Completions also clears the pixel dimensions setting.

In both cases Runóza restores the original pixels outside the selection. An object moving outside the boundary may be clipped. Expand the selection or turn off masks for changes to the whole composition.

## Drafts and costs

In [Assistant settings](guide:assistant/), set a shared generation and edit attempt limit for the agent and its children. The default is six per run. A dispatched attempt counts even on timeout. Mask preparation and analysis do not use this budget.

With analysis enabled, the analysis model can receive the user request, draft, source images and best previous version for comparison when they fit in the request. Each generation, edit and analysis call may be billed separately. Images selected for the final reply are saved in chat. Other drafts are temporary.
