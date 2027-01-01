---
name: image-processing
description: Use this skill to crop or resize existing images, add exact text or composite transparent layers while keeping the original scene intact.
---

# Precise image edits

Use a script when layout, exact lettering, repeatability or preserving the source matters. For a caption on a previously generated image, start from that image. Check the selected version against the user's request, especially when attachments include references.

## Prepare the source

In Code mode use an existing workspace image directly. For a chat image call `files_export` with its exact `exportPath` and a fresh destination, for example `{"path":"attachment:<imageId>","destination":"source.png","expectedHash":null}`. Substitute the actual ID. The destination directory must exist. Export copies bytes without converting formats. Check the result before using `execute`.

Use Pillow in the workspace environment. Inspect format, size, mode, color profile and frame count. For a single frame, apply `ImageOps.exif_transpose` before measuring coordinates. Preserve animation timing and disposal if processing multiple frames. Handle high bit depth and CMYK separately before using this 8-bit RGB workflow.

## Choose the transformation

- For text alone keep the original dimensions. Measure an unobstructed area away from faces and important details. Use a font file with glyphs for the exact text. Check shaping support for complex scripts. Preserve punctuation, case, spacing and line breaks.
- For a crop validate `0 <= left < right <= width` and the corresponding vertical bounds. Right and bottom are exclusive. Convert preview coordinates to oriented source pixels, accounting for padding and scale.
- For a target box use `ImageOps.contain` to fit the whole source or `ImageOps.fit` to fill with cropping. Choose centering to protect the subject. Resample once with `Image.Resampling.LANCZOS` before drawing text.

## Fit a caption

Pass the exact string as data. Use a box inset from the canvas edges. This function centers the measured ink, including its outline and font offsets.

```python
from PIL import Image, ImageDraw, ImageFont

def caption(image, text, font_path, box, max_px, min_px):
    base = image.convert("RGBA")
    layer = Image.new("RGBA", base.size)
    draw = ImageDraw.Draw(layer)
    x, y, right, bottom = box
    for px in range(max_px, min_px - 1, -1):
        opts = dict(font=ImageFont.truetype(font_path, px),
                    align="center", spacing=px // 5, stroke_width=max(1, px // 32))
        l, t, r, b = draw.multiline_textbbox((0, 0), text, **opts)
        dx, dy = right - x - (r - l), bottom - y - (b - t)
        if min(dx, dy) >= 0:
            pos = (x + dx // 2 - l, y + dy // 2 - t)
            draw.multiline_text(pos, text, fill="white", stroke_fill="black", **opts)
            return Image.alpha_composite(base, layer)
    raise ValueError("Choose a larger box or adjust the line breaks")
```

## Verify and deliver

Save to a new persistent path. Prefer PNG for transparency and lettering. For JPEG, composite over an explicit opaque background before converting to RGB. Keep a compatible ICC profile and omit stale orientation metadata. Reopen the output, check dimensions and alpha, and compare unchanged regions against the oriented baseline for lossless edits. Inspect legibility, clipping and missing glyphs at delivery size when possible. For a requested chat deliverable, call `publish_file` once with its relative `path` and use the returned Markdown.
