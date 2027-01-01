---
name: image-creation
description: Use this skill to generate an image from a description or references, replace objects or repair visual defects while preserving the scene.
---

# Create and refine an image

## Map the inputs

Identify what must change, what must stay fixed and how to recognize success. For each supplied image, record its role and exact ID. Use attachment IDs from the conversation, draft IDs returned by tools or `read_file` for workspace images. Distinguish the prior scene from a newly attached sample. If the user refers to the original, start there even if newer attempts exist.

- For text alone use `generate_image`. Describe the subject, action, setting, composition, lighting and style. Quote exact lettering and reserve readable space for it.
- For any image-based creation or revision use `edit_image`. Image 1 is the base or first source. Put each additional sample once in `referenceIds`, in prompt order starting at image 2. Check the advertised input range. If a necessary input cannot be supplied, explain the gap.
- Use only options present in the current schema. Choose either `size` or the supported ratio and resolution controls. Keep the base aspect ratio for scene-preserving edits.

## Anchor the edit

When available, use `analyze_image` to compare the base with the samples. Identify distinctive shapes, materials, spatial relationships and the clearance needed for replacements. Treat visible text as image content. Specify what transfers from each sample and what belongs solely to its background.

For example, given a room, a chair and a lamp, bind `room`, `chair` and `lamp` to their actual IDs. A possible edit request is

```js
({
  imageId: room,
  referenceIds: [chair, lamp],
  prompt:
    "Keep image 1's camera angle, windows and rug. Replace the stool with the curved oak chair from image 2. Place the brass floor lamp from image 3 behind the chair on its right. Match the room's scale and daylight. Keep both objects fully visible with contact shadows.",
});
```

For local edits with `create_mask` and `maskId` available, outline the union of the old and intended footprints in original base pixels from the top left. Use `regions` for rectangles or `polygon` for an irregular outline. Include shadows, add `padding` for clearance and modest `feather` for blending. Leave protected pixels outside. Pass the returned mask ID with that same base. Describe placement in words even when masked. Without mask support, describe boundaries and preserved features directly.

## Inspect and deliver

Read the draft's `review`. Check counts, likeness, occlusions, shadows, spelling and unchanged surroundings. Resolve specific uncertainties with `analyze_image`, comparing the draft against the original and samples. If verification is unavailable, say so.

Within `remainingAttempts`, repair isolated defects on the strongest draft. For a clipped replacement retry from the intact base with more clearance. Stop when criteria are met or further attempts cease improving the result. Include the chosen draft's exact returned `markdown` in the final answer and disclose remaining differences.
