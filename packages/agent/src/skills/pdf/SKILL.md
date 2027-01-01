---
name: pdf
description: Use this skill to create or edit PDF pages, extract text and tables, fill forms, add overlays or verify the layout for printing.
---

# Work with PDFs

Use Python libraries in the workspace. Start with `pypdf` for inspecting and assembling files, `reportlab` for typesetting, and optionally `pypdfium2` for rendering. Preserve originals and choose fresh output names. Identify what must survive the edit, including links, selectable text, forms, bookmarks and page labels. Rewriting a signed PDF can invalidate its signatures.

## Inspect before choosing a method

- Open with `reader = PdfReader(path)`. Record the file, page count, printed labels and 1-based page numbers alongside extracted evidence. Python page indices start at zero. Inspect `page.cropbox`, `page.mediabox`, `page.rotation`, `reader.outline` and `reader.get_fields()` as needed.
- Read pages incrementally with `page.extract_text() or ""`. Compare with `extraction_mode="layout"` on aligned material. Check a rendered sample for missing glyphs, mixed columns, headers and reading order. An empty text layer can indicate scans or outlined letters. For scans, render only relevant regions, use available OCR or vision, and flag uncertain digits.
- For difficult tables, use `pdfplumber` on cropped regions. Try line boundaries for ruled grids and word alignment for borderless columns. Keep provenance per row. Check split rows across page breaks, repeated headings, decimal conventions and units against the page. Reconcile subtotals before exporting.

## Generate a flowing report

Size tables to the usable width. Wrap long cells with Paragraph, escape variable text and repeat headers across page breaks. For non-Latin text, register an embeddable TrueType font with matching glyph coverage and apply it to every style and table cell. Check shaping visually.

```python
from xml.sax.saxutils import escape
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Table

doc = SimpleDocTemplate("report.pdf", pagesize=A4)
styles = getSampleStyleSheet()
items = [(f"Part {i} & fittings", i) for i in range(1, 81)]
rows = [["Item", "Units"]] + [
    [Paragraph(escape(label), styles["BodyText"]), qty] for label, qty in items
]
table = Table(rows, colWidths=[doc.width - 80, 80], repeatRows=1, style=[
    ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey),
    ("ALIGN", (1, 0), (1, -1), "RIGHT"),
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
])
doc.build([Paragraph("Inventory", styles["Title"]), table])
```

## Edit while preserving the original page

Clone the document for local changes. This example adds a footer in a reserved margin on ordinary, unrotated pages with matching boxes and a zero origin. Coordinates are points from the bottom left at the standard page scale.

```python
from io import BytesIO
from pypdf import PdfReader, PdfWriter
from reportlab.pdfgen.canvas import Canvas

source = PdfReader("report.pdf")
writer = PdfWriter(clone_from=source)
for n, page in enumerate(writer.pages, 1):
    box = page.cropbox
    assert page.rotation == 0 and box == page.mediabox
    assert box.lower_left == (0, 0) and page.user_unit == 1
    w, h = float(box.width), float(box.height)
    layer = BytesIO()
    canvas = Canvas(layer, pagesize=(w, h))
    canvas.drawRightString(w - 72, 36, f"Page {n}")
    canvas.save()
    layer.seek(0)
    page.merge_page(PdfReader(layer).pages[0])
writer.write("numbered.pdf")

result = PdfReader("numbered.pdf")
assert len(result.pages) == len(source.pages)
for n, page in enumerate(result.pages, 1):
    text = page.extract_text()
    assert "Item" in text and f"Page {n}" in text
```

- For rotated or offset pages, map the overlay to the visible crop and rotation, then verify placement. For page selection use a fresh writer and `writer.append(reader, pages=[2, 0])` to take page three then page one. Recheck destinations and labels.
- For AcroForms, inspect actual field names and allowed values. On the cloned writer call `writer.update_page_form_field_values(writer.pages[i], values, auto_regenerate=False)` for relevant pages. Reopen to check stored values and render to check appearances.
- For reflow or substantial text changes, edit the source or reconstruct the affected layout. Painting over text leaves the original accessible. Never present an overlay as redaction.

## Check the deliverable

Render changed pages and adjacent page breaks. With `pypdfium2`, open `pdf = pypdfium2.PdfDocument(path)` and use `pdf[i].render(scale=1.5).to_pil().save("preview.png")`. Inspect clipping, overlap and text legibility. Verify expected content, page order, totals and interactive features independently. State which checks actually ran and identify any unverified details.
