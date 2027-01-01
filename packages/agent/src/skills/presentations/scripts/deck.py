"""Local generator for the presentations skill.

Copy the complete file with skills_copy (path scripts/deck.py, destination deck.py,
expectedHash null) and run python3 deck.py plan.json talk.html. For multiple
formats use python3 deck.py plan.json talk.html talk.pdf talk.pptx.
"""
import argparse
import base64
import io
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
import zipfile
from functools import lru_cache
from html import escape
from html.parser import HTMLParser
from pathlib import Path

W, H = 1280, 720
THEMES = {
    "paper": ("#FAF8F1", "#172D32", "#A63814", "Georgia"),
    "night": ("#101829", "#F1F6FF", "#63E8CA", "Arial"),
    "studio": ("#F6F8FF", "#112341", "#314DDD", "Arial"),
    "press": ("#FFFFFF", "#161616", "#B01242", "Georgia"),
}
LIMIT = 64 * 1024 * 1024


def require(ok, message):
    if not ok:
        raise ValueError(message)


def color(value):
    require(re.fullmatch(r"#[a-fA-F0-9]{6}", str(value)), f"Expected #RRGGBB, got {value!r}")
    return value.upper()


def font_name(value):
    require(re.fullmatch(r"[\w .-]{1,64}", value), "Use a plain font family name")
    return value


def theme(deck):
    name = deck.get("theme", "studio")
    require(name in THEMES, "Choose " + ", ".join(THEMES) + " or override individual colors")
    result = dict(zip(("background", "ink", "accent", "font"), THEMES[name]))
    for key in result:
        result[key] = (font_name if key == "font" else color)(deck.get(key, result[key]))
    return result


def image_data(blob):
    from PIL import Image, ImageOps

    with Image.open(io.BytesIO(blob)) as img:
        require(img.width * img.height <= 32_000_000, "Downscale this image first")
        img = ImageOps.exif_transpose(img)
        img.thumbnail((2400, 2400))
        data = io.BytesIO()
        img.convert("RGBA" if "A" in img.getbands() or "transparency" in img.info else "RGB").save(data, "PNG")
        return "data:image/png;base64," + base64.b64encode(data.getvalue()).decode()


def image_bytes(value):
    require(value.startswith("data:image/png;base64,"), "Expected an embedded PNG")
    return base64.b64decode(value.split(",", 1)[1], validate=True)


def read_image(value, root):
    if value.startswith("data:image/png;base64,"):
        return image_data(image_bytes(value))
    require(root is not None, "Imported slides cannot reference files")
    source = (root / value).resolve()
    require(not Path(value).is_absolute() and root in source.parents and source.is_file()
            and source.stat().st_size <= LIMIT, "Use a local image next to the JSON or in a subfolder")
    return image_data(source.read_bytes())


def fallback(name):
    if name.lower() in ("georgia", "times new roman", "garamond", "palatino", "serif"):
        return "serif"
    if name.lower() in ("courier new", "menlo", "monospace"):
        return "monospace"
    return "sans-serif"


@lru_cache(maxsize=64)
def face(name, bold):
    try:
        from PIL import ImageFont
        if shutil.which("fc-match"):
            path = subprocess.check_output(
                ["fc-match", "-f", "%{file}", "--", name + "," + fallback(name) + (":bold" if bold else "")], timeout=5
            ).decode()
            return ImageFont.truetype(path, 100)
    except (ImportError, OSError, subprocess.SubprocessError):
        pass
    return None


def wrap(text, width, size, name, bold):
    font = face(name, bold)

    def fits(line):
        if font:
            # Browser fallback fonts can be wider than a missing-glyph box.
            wide = sum(unicodedata.east_asian_width(c) in "WF" for c in line)
            if wide:
                rest = "".join(c for c in line if unicodedata.east_asian_width(c) not in "WF")
                units = wide + font.getlength(rest) / 100
            else:
                units = font.getlength(line) / 100
        else:
            units = sum(1 if unicodedata.east_asian_width(c) in "WF" else
                        .38 if c in " iIlt.,:!" else .86 if c.isupper() or c in "wm" else .66
                        for c in line)
        return units * size <= width * .94

    lines = []
    for paragraph in text.split("\n"):
        line = ""
        for word in paragraph.split():
            candidate = (line + " " + word).lstrip()
            if fits(candidate):
                line = candidate
                continue
            if line:
                lines.append(line)
            line = ""
            for char in word:
                require(fits(char), "Text column too narrow")
                if line and not fits(line + char):
                    lines.append(line)
                    line = ""
                line += char
        lines.append(line)
    return "\n".join(lines)


def box(x, y, w, h, **attrs):
    return dict(x=x, y=y, w=w, h=h, **attrs)


def layout(slide, index, total):
    """Expand optional templates into editable text, rectangles and pictures."""
    if "elements" in slide:
        return slide["elements"]
    title = slide.get("title")
    require(isinstance(title, str) and title.strip(), "Add a title")
    items, bars = slide.get("items", []), slide.get("bars", [])
    body, metric = slide.get("body", ""), slide.get("metric", "")
    photo = slide.get("image")
    require(sum(bool(v) for v in (items, bars, photo)) + (metric != "") <= 1,
            "Choose one of items, bars, metric or image per slide, or use elements")
    kind = slide.get("layout", "cover" if not (items or bars or metric or photo) else "content")
    require(kind in ("cover", "content", "steps", "quote"), "Use cover, content, steps or quote")
    out = []

    def text(value, x, y, w, h, size, bold=False, fill="ink"):
        if value != "" and value is not None:
            out.append(box(x, y, w, h, text=str(value), size=size, bold=bold, color=fill))

    def rect(x, y, w, h, fill="accent"):
        out.append(box(x, y, w, h, fill=fill))

    rect(68, 51, 42, 6)
    text(slide.get("label", ""), 128, 40, 1000, 32, 20, True, "accent")
    text(slide.get("source", ""), 68, 651, 965, 42, 16)
    text(f"{index:02} / {total:02}", 1100, 651, 120, 32, 18, True)
    if photo:
        out.append(box(694, 90, 518, 530, image=photo, alt=slide.get("alt", "")))
        text(title, 68, 132, 586, 212, 56, True)
        text(body, 68, 375, 586, 223, 30)
    elif metric != "":
        text(title, 68, 110, 1144, 146, 54, True)
        text(metric, 62, 270, 1144, 192, 148, True, "accent")
        text(body, 68, 492, 1090, 130, 32)
    elif bars or items:
        text(title, 68, 98, 1144, 130, 50, True)
        text(body, 68, 231, 1144, 80, 28)
        start = 322 if body else 255
        data = bars or items
        require(isinstance(data, list) and 1 <= len(data) <= 6, "Use 1 to 6 rows or split the slide")
        row = (622 - start) / len(data)
        if bars:
            require(all(isinstance(pair, list) and len(pair) == 2 and isinstance(pair[1], (int, float))
                        and math.isfinite(pair[1]) and pair[1] >= 0 for pair in bars),
                    "Use bars like [[\"May\",12],[\"June\",19]] with nonnegative numbers")
            maximum = max(pair[1] for pair in bars) or 1
            for i, (label, value) in enumerate(bars):
                y = start + i * row + row / 2
                text(label, 68, y - 19, 278, 42, 26)
                if value:
                    rect(362, y - 12, 618 * value / maximum, 24,
                         "accent" if value == maximum else "ink")
                text(value, 1004, y - 19, 208, 42, 27, True, "accent")
        else:
            for i, item in enumerate(items):
                y = start + row * i
                text(f"{i + 1:02}" if kind == "steps" else "—", 68, y, 72, row - 4, 30, True, "accent")
                text(item, 156, y, 1056, row - 4, 34)
    else:
        rect(1128, 142, 20, 416)
        rect(1165, 142, 42, 416, "ink")
        text(title, 68, 150, 1024, 268 if body else 430, 82, True,
             "accent" if kind == "quote" else "ink")
        text(body, 70, 434, 985, 170, 34)
    return out


def prepare(deck, root):
    slides = deck["slides"]
    require(isinstance(slides, list) and 1 <= len(slides) <= 150, "Use 1 to 150 slides")
    style = theme(deck)
    result = []
    for i, slide in enumerate(slides, 1):
        try:
            page = {"background": slide.get("background", "background"), "elements": []}
            if slide.get("notes"):
                page["notes"] = str(slide["notes"])
            color(style.get(page["background"], page["background"]))
            elements = layout(slide, i, len(slides))
            require(0 < len(elements) <= 300, "Use 1 to 300 elements")
            for e in elements:
                x, y, w, h = [float(e[k]) for k in ("x", "y", "w", "h")]
                require(0 <= x < x + w <= W + .01 and 0 <= y < y + h <= H + .01,
                        "Element outside 1280 by 720 canvas")
                item = box(x, y, w, h)
                require(sum(k in e for k in ("text", "image", "fill")) == 1,
                        "Each element needs text, fill or image")
                if "image" in e:
                    item.update(image=read_image(e["image"], root), alt=str(e.get("alt", "")))
                elif "fill" in e:
                    color(style.get(e["fill"], e["fill"]))
                    item["fill"] = e["fill"]
                else:
                    value = str(e["text"])
                    require(len(value) <= 4000, "Split a long text block")
                    require(not re.search(r"[\x00-\x08\x0b-\x1f]", value), "Remove control characters")
                    size = int(e.get("size", 32))
                    require(10 <= size <= 320, "Text sizes must be between 10 and 320")
                    name = font_name(e.get("font", style["font"]))
                    bold = bool(e.get("bold"))
                    minimum = min(size, 19)
                    low, high = minimum, size
                    best = None
                    while low <= high:
                        n = high if high == size else (low + high) // 2
                        lines = wrap(value, w, n, name, bold)
                        if (lines.count("\n") + 1) * n * 1.21 <= h:
                            best = (n, lines)
                            low = n + 1
                        else:
                            high = n - 1
                    require(best, f"Shorten or split overflowing text {value[:40]!r}")
                    n, lines = best
                    tone = e.get("color", "ink")
                    color(style.get(tone, tone))
                    item.update(text=lines, color=tone, bold=bold, size=n)
                    if "font" in e:
                        item["font"] = name
                page["elements"].append(item)
            result.append(page)
        except (ValueError, KeyError, TypeError) as error:
            raise ValueError(f"Slide {i}: {error}") from error
    return dict(style, slides=result, title=str(deck.get("title") or slides[0].get("title") or "Slides"))


CSS = """
*{box-sizing:border-box}
html,body{margin:0;background:#101217}
main,section{width:1280px;height:720px}
section{position:relative;overflow:hidden}
section>*{position:absolute;margin:0;white-space:pre;line-height:1.2}
img{object-fit:contain}
@media screen{
  main{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%) scale(var(--scale,1))}
  body{overflow:hidden}
  .player section:not(.current){display:none}
  html:not(.player) body{overflow:auto}
  html:not(.player) main{position:static;transform:none;width:100%;height:auto;container-type:inline-size}
  html:not(.player) section{width:100%;height:auto;aspect-ratio:16/9;margin-bottom:8px}
  html:not(.player) main p{font-size:var(--fluid)!important}
  html:not(.player) nav{display:none}
  nav{position:fixed;bottom:4px;right:5px;display:flex;align-items:center;
    font:13px system-ui;color:white;background:#101217dd;border-radius:10px}
  button{font:22px system-ui;background:none;border:0;color:white;cursor:pointer;width:42px;height:40px}
  button:focus-visible{outline:2px solid currentColor}
  button:disabled{opacity:.35}
}
@media screen and (prefers-reduced-motion:no-preference){
  .current{animation:appear .24s ease-out}
  @keyframes appear{from{opacity:.35}to{opacity:1}}
}
p[dir=rtl]{direction:rtl;text-align:right}
@page{size:1280px 720px;margin:0}
@media print{
  nav{display:none}
  main{height:auto}
  section{break-after:page;print-color-adjust:exact;-webkit-print-color-adjust:exact}
  section:last-child{break-after:auto}
}
"""
PLAYER = """
document.documentElement.classList.add('player');
const pages=Array.from(document.querySelectorAll('section'));
const [prev,next]=document.querySelectorAll('button');
const resize=()=>document.documentElement.style.setProperty('--scale',
  Math.min(innerWidth/1280,Math.max(1,innerHeight-88)/720));
let index=0, touch;
function show(i){
  index=Math.max(0,Math.min(pages.length-1,i));
  pages.forEach((p,j)=>p.classList.toggle('current',j===index));
  document.querySelector('output').textContent=(index+1)+' / '+pages.length;
  prev.disabled=index===0; next.disabled=index===pages.length-1;
}
function go(i){show(i);location.hash=String(index+1)}
const follow=()=>show((parseInt(location.hash.slice(1),10)||1)-1);
prev.onclick=()=>go(index-1);next.onclick=()=>go(index+1);
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||(e.key===' '&&e.target.tagName==='BUTTON'))return;
  const target={ArrowRight:index+1,ArrowLeft:index-1,PageDown:index+1,PageUp:index-1,
    ' ':index+1,Home:0,End:pages.length-1}[e.key];
  if(typeof target==='number'){e.preventDefault();go(target)}
});
addEventListener('touchstart',e=>{touch=e.touches[0].clientX},{passive:true});
addEventListener('touchend',e=>{
  const delta=e.changedTouches[0].clientX-touch;
  if(Math.abs(delta)>48)go(index-Math.sign(delta));
});
addEventListener('resize',resize);addEventListener('hashchange',follow);resize();follow();
"""


def metadata(data):
    return escape(json.dumps(data, ensure_ascii=False, separators=(",", ":")))


def text_direction(value):
    for char in value:
        direction = unicodedata.bidirectional(char)
        if direction in ("R", "AL"):
            return "rtl"
        if direction == "L":
            break
    return "ltr"


def as_html(deck, printing=False):
    style = theme(deck)
    parts = ['<!doctype html><meta charset="utf-8">',
             '<meta name="viewport" content="width=device-width,initial-scale=1">',
             '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; '
             'img-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'">',
             f'<title>{escape(deck["title"])}</title><style>{CSS}</style>',
             f'<main data-theme="{metadata(style)}">']
    for i, page in enumerate(deck["slides"]):
        bg = page["background"]
        parts.append(f'<section class="{"current" if not i else ""}" data-bg="{escape(bg)}" '
                     f'style="background:{style.get(bg, bg)}">')
        for e in page["elements"]:
            data = metadata({k: v for k, v in e.items() if k not in ("text", "image", "alt")})
            pos = (f'left:{e["x"] * 100/W}%;top:{e["y"] * 100/H}%;'
                   f'width:{e["w"] * 100/W}%;height:{e["h"] * 100/H}%;')
            if "image" in e:
                parts.append(f'<img data-box="{data}" style="{pos}" alt="{escape(e["alt"])}" src="{e["image"]}">')
            elif "fill" in e:
                fill = style.get(e["fill"], e["fill"])
                parts.append(f'<div data-box="{data}" style="{pos}background:{fill}"></div>')
            else:
                ink = style.get(e["color"], e["color"])
                face_name = e.get("font", style["font"])
                font = f'font:{700 if e["bold"] else 400} {e["size"]}px/1.2 \'{face_name}\',{fallback(face_name)};'
                direction = text_direction(e["text"])
                parts.append(f'<p dir="{direction}" data-box="{data}" style="{pos}{font}color:{ink};'
                             f'--fluid:{e["size"]*100/W}cqw">{escape(e["text"])}</p>')
        parts.append("</section>")
    parts.append("</main>")
    if not printing:
        parts.append('<nav><button aria-label="Previous slide">‹</button><output aria-live="polite"></output>'
                     '<button aria-label="Next slide">›</button></nav><script>' + PLAYER + '</script>')
    return "".join(parts)


def as_pdf(deck):
    from weasyprint import HTML
    from pypdf import PdfReader

    # Only feed our own markup with validated colors, font names and inline PNGs to the renderer.
    data = HTML(string=as_html(deck, printing=True)).write_pdf()
    require(len(PdfReader(io.BytesIO(data)).pages) == len(deck["slides"]), "PDF page count changed")
    return data


def as_pptx(deck):
    from pptx import Presentation
    from pptx.dml.color import RGBColor
    from pptx.enum.shapes import MSO_SHAPE
    from pptx.enum.text import MSO_AUTO_SIZE, MSO_ANCHOR, PP_ALIGN
    from pptx.util import Pt

    def unit(px):
        return Pt(px * .75)

    style = theme(deck)

    def rgb(key):
        return RGBColor.from_string(style.get(key, key)[1:].upper())

    ppt = Presentation()
    ppt.slide_width, ppt.slide_height = unit(W), unit(H)
    ppt.core_properties.title = deck["title"][:255]
    for page in deck["slides"]:
        slide = ppt.slides.add_slide(ppt.slide_layouts[6])
        slide.background.fill.solid()
        slide.background.fill.fore_color.rgb = rgb(page["background"])
        if page.get("notes"):
            slide.notes_slide.notes_text_frame.text = page["notes"]
        for e in page["elements"]:
            x, y, w, h = [unit(e[k]) for k in ("x", "y", "w", "h")]
            if "image" in e:
                from PIL import Image
                stream = io.BytesIO(image_bytes(e["image"]))
                iw, ih = Image.open(stream).size
                scale = min(w / iw, h / ih)
                pw, ph = round(iw * scale), round(ih * scale)
                pic = slide.shapes.add_picture(stream, x + (w - pw) // 2, y + (h - ph) // 2, pw, ph)
                pic._element.nvPicPr.cNvPr.set("descr", e["alt"])
            elif "fill" in e:
                rect = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, x, y, w, h)
                rect.line.fill.background()
                rect.fill.solid()
                rect.fill.fore_color.rgb = rgb(e["fill"])
                rect.shadow.inherit = False
            else:
                frame = slide.shapes.add_textbox(x, y, w, h).text_frame
                frame.margin_top = frame.margin_left = frame.margin_right = frame.margin_bottom = 0
                frame.vertical_anchor = MSO_ANCHOR.TOP
                frame.word_wrap = False
                frame.auto_size = MSO_AUTO_SIZE.NONE
                frame.text = e["text"]
                for p in frame.paragraphs:
                    if text_direction(p.text) == "rtl":
                        p._p.get_or_add_pPr().set("rtl", "1")
                        p.alignment = PP_ALIGN.RIGHT
                    p.space_before = p.space_after = Pt(0)
                    p.line_spacing = unit(e["size"] * 1.2)
                    p.font.name = e.get("font", style["font"])
                    p.font.size = unit(e["size"])
                    p.font.bold = e["bold"]
                    p.font.color.rgb = rgb(e["color"])
    stream = io.BytesIO()
    ppt.save(stream)
    stream.seek(0)
    require(len(Presentation(stream).slides) == len(deck["slides"]), "PPTX slide count changed")
    require(zipfile.ZipFile(stream).testzip() is None, "Damaged PPTX")
    return stream.getvalue()


class SlideReader(HTMLParser):
    """Read visible text and our typed geometry. Do not execute code or load URLs."""
    def __init__(self):
        super().__init__()
        self.deck = {"slides": []}
        self.skip = False
        self.title = False
        self.slide = self.node = None
        self.blocks = []
        self.pending = ""

    def flush(self):
        if self.pending.strip():
            self.blocks.append(" ".join(self.pending.split()))
        self.pending = ""

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag in ("script", "style", "template", "nav"):
            self.skip = True
        if self.skip:
            return
        if tag == "title":
            self.title = True
        if tag == "main" and "data-theme" in values:
            style = json.loads(values["data-theme"])
            self.deck.update(theme(style))
        if tag == "section":
            require(self.slide is None, "Flatten nested sections before import")
            self.slide = {"elements": [], "background": values.get("data-bg", "background")}
            self.blocks = []
            self.pending = ""
        if self.slide is None:
            return
        if tag in ("p", "div", "img") and "data-box" in values:
            node = json.loads(values["data-box"])
            require(not ({"text", "image"} & node.keys()), "Invalid element")
            self.slide["elements"].append(node)
            if tag == "img":
                node.update(image=values["src"], alt=values.get("alt", ""))
            elif tag == "p":
                node["text"] = ""
                self.node = node
        elif tag in ("br", "p", "li", "h1", "h2", "h3", "div"):
            self.flush()

    def handle_data(self, data):
        if self.skip:
            return
        if self.title:
            self.deck["title"] = data
        elif self.node is not None:
            self.node["text"] += data
        elif self.slide is not None:
            self.pending += data

    def handle_endtag(self, tag):
        if tag in ("script", "style", "template", "nav"):
            self.skip = False
        if self.skip:
            return
        if tag == "title":
            self.title = False
        if tag == "p":
            self.node = None
        if tag in ("p", "li", "h1", "h2", "h3", "div"):
            self.flush()
        if tag == "section" and self.slide is not None:
            self.flush()
            if not self.slide["elements"]:
                require(self.blocks, "No readable text in this HTML section")
                self.slide = text_slide(self.blocks)
                warn("Rebuilt HTML section from text only. Review images, notes, scripts and CSS separately.")
            self.deck["slides"].append(self.slide)
            self.slide = self.node = None


def text_slide(blocks):
    return {"title": blocks[0], "body": " ".join(blocks[1:])}


def from_pdf(path, editable):
    from pypdf import PdfReader

    doc = PdfReader(path)
    require(not doc.is_encrypted and 1 <= len(doc.pages) <= 150, "Use an unlocked PDF with 1 to 150 pages")
    pages = []
    if editable:
        warn("Rebuilt PDF from extracted text. Review reading order, charts and pictures.")
    else:
        warn("PDF pages are images. Text is not editable. Use --text for a text rebuild.")
    with tempfile.TemporaryDirectory() as tmp:
        for i, page in enumerate(doc.pages, 1):
            if editable:
                rows = [s.strip() for s in (page.extract_text() or "").splitlines() if s.strip()]
                require(rows, f"Page {i} has no text. Use image mode or OCR.")
                pages.append(text_slide(rows))
            else:
                if shutil.which("pdftoppm"):
                    subprocess.run(["pdftoppm", "-scale-to", "1800", "-png", "-singlefile",
                                    "-f", str(i), "-l", str(i), str(path.resolve()), tmp + "/page"],
                                   check=True, timeout=40)
                    data = Path(tmp, "page.png").read_bytes()
                else:
                    import pypdfium2
                    with pypdfium2.PdfDocument(path) as pdf:
                        p = pdf[i - 1]
                        stream = io.BytesIO()
                        p.render(scale=1800 / max(p.get_size())).to_pil().save(stream, "PNG")
                        data = stream.getvalue()
                pages.append({"elements": [box(0, 0, W, H, image=image_data(data), alt=f"Page {i}")]})
    return {"slides": pages}


def from_pptx(path):
    from pptx import Presentation
    from pptx.enum.dml import MSO_COLOR_TYPE, MSO_FILL_TYPE
    from pptx.enum.shapes import MSO_SHAPE_TYPE

    with zipfile.ZipFile(path) as archive:
        require(sum(f.file_size for f in archive.infolist()) <= 3 * LIMIT, "PPTX too large")
    doc = Presentation(path)
    require(1 <= len(doc.slides) <= 150, "Use 1 to 150 slides")
    warn("PPTX reconstruction. Check masters, fonts, effects, crops, reading order and unsupported objects.")

    def rgb(value, default):
        return "#" + str(value.rgb) if value.type == MSO_COLOR_TYPE.RGB else default

    def fill(obj, default):
        return rgb(obj.fore_color, default) if obj.type == MSO_FILL_TYPE.SOLID else default

    pages = []
    scale = min(W / doc.slide_width, H / doc.slide_height)
    dx, dy = (W - doc.slide_width * scale) / 2, (H - doc.slide_height * scale) / 2
    for i, slide in enumerate(doc.slides, 1):
        objects = []
        bg = fill(slide.background.fill, "#FFFFFF")
        page = {"background": bg, "elements": objects}
        if slide.has_notes_slide:
            notes = slide.notes_slide.notes_text_frame
            if notes:
                page["notes"] = notes.text
        for shape in slide.shapes:
            x, y = dx + shape.left * scale, dy + shape.top * scale
            w, h = shape.width * scale, shape.height * scale
            if x < 0 or y < 0 or not w or not h or x + w > W + .01 or y + h > H + .01:
                warn(f"Slide {i}: omitted an off-canvas or empty shape")
                continue
            obj = box(x, y, w, h)
            if shape.shape_type == MSO_SHAPE_TYPE.PICTURE:
                objects.append(dict(obj, image=image_data(shape.image.blob),
                                    alt=shape._element.nvPicPr.cNvPr.get("descr", "")))
                continue
            if shape.has_table:
                value = "\n".join("    ".join(c.text for c in r.cells) for r in shape.table.rows)
                warn(f"Slide {i}: flattened table to text")
            elif shape.has_chart:
                chart = shape.chart
                labels = [str(c.label) for c in chart.plots[0].categories]
                value = "\n".join(str(s.name) + "   " + "   ".join(
                    (labels[j] + " " if j < len(labels) else "") + str(v)
                    for j, v in enumerate(s.values)) for s in chart.series)
                warn(f"Slide {i}: flattened chart data to text")
            elif shape.has_text_frame:
                background = fill(shape.fill, None)
                if background:
                    objects.append(dict(obj, fill=background))
                value = shape.text.replace("\v", "\n")
                if not value.strip():
                    if not background:
                        warn(f"Slide {i}: omitted an unfilled shape")
                    continue
                p = shape.text_frame.paragraphs[0]
                run = p.runs[0].font if p.runs else p.font
                size = run.size or p.font.size
                obj.update(size=max(10, round(size * scale)) if size else 30,
                           bold=run.bold if run.bold is not None else bool(p.font.bold),
                           color=rgb(run.color, rgb(p.font.color, "ink")))
                if run.name or p.font.name:
                    obj["font"] = run.name or p.font.name
            else:
                warn(f"Slide {i}: omitted unsupported {shape.shape_type}")
                continue
            objects.append(dict(obj, text=value))
        require(objects, f"Slide {i}: no supported objects, inspect with the pptx skill")
        pages.append(page)
    return {"title": doc.core_properties.title, "slides": pages}


warnings = set()


def warn(message):
    if message not in warnings:
        print("Review:", message, file=sys.stderr)
        warnings.add(message)


def load(path, editable=False):
    require(path.is_file() and path.stat().st_size <= LIMIT, "Use a source file up to 64 MiB")
    kind = path.suffix.lower()
    if kind == ".json":
        return json.loads(path.read_text(encoding="utf-8-sig"))
    if kind in (".html", ".htm"):
        reader = SlideReader()
        reader.feed(path.read_text(encoding="utf-8-sig"))
        reader.close()
        require(reader.slide is None and reader.deck["slides"], "Use one closed section per slide")
        return reader.deck
    if kind == ".pdf":
        return from_pdf(path, editable)
    if kind == ".pptx":
        return from_pptx(path)
    raise ValueError("Choose .json, .html, .pptx or .pdf")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("outputs", nargs="+", type=Path)
    parser.add_argument("--text", action="store_true", help="Rebuild PDF slides from text instead of images")
    parser.add_argument("--theme", choices=THEMES)
    for key in ("background", "ink", "accent", "font"):
        parser.add_argument("--" + key)
    args = parser.parse_args()
    require(len(set(p.resolve() for p in args.outputs)) == len(args.outputs), "Choose distinct files")
    for path in args.outputs:
        require(path.suffix.lower() in (".json", ".html", ".pptx", ".pdf"), "Unknown output extension")
        require(path.parent.is_dir() and not path.exists() and not path.is_symlink(),
                f"Choose a fresh output in an existing folder: {path}")
    deck = load(args.input, args.text)
    if args.theme:
        deck["theme"] = args.theme
        for key in theme({}):
            deck.pop(key, None)
    for key in theme({}):
        if getattr(args, key):
            deck[key] = getattr(args, key)
    root = args.input.resolve().parent if args.input.suffix.lower() == ".json" else None
    prepared = prepare(deck, root)
    outputs = {}
    for path in args.outputs:
        kind = path.suffix.lower()
        if kind == ".json":
            data = json.dumps(prepared, ensure_ascii=False, indent=2).encode()
        elif kind == ".html":
            data = as_html(prepared).encode()
        elif kind == ".pdf":
            data = as_pdf(prepared)
        else:
            data = as_pptx(prepared)
        outputs[path] = data
    for path, data in outputs.items():
        with path.open("xb") as file:
            file.write(data)
        print(f"{path}: {len(prepared['slides'])} slides, {len(data)} bytes")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        sys.exit(f"Deck error: {error}")
