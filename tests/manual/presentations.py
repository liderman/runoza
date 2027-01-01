"""Exercise the bundled generator in the distribution's offline terminal image."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE
from pptx.util import Inches
from pypdf import PdfReader

ROOT = Path(sys.argv.pop(1)).resolve()


class Presentations(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name)

    def convert(self, *args, error=None):
        process = subprocess.run(
            [sys.executable, ROOT / "scripts/deck.py", *args],
            cwd=self.path, capture_output=True, text=True, timeout=90,
        )
        if error:
            self.assertNotEqual(process.returncode, 0)
            self.assertIn(error, process.stderr)
        else:
            self.assertEqual(process.returncode, 0, process.stderr)
        return process.stderr

    def plan(self, *slides):
        (self.path / "plan.json").write_text(json.dumps({"slides": slides}))

    def test_examples(self):
        self.convert(ROOT / "assets/example.json", "talk.html", "talk.pdf", "talk.pptx")
        pdf = PdfReader(self.path / "talk.pdf")
        ppt = Presentation(self.path / "talk.pptx")
        web = (self.path / "talk.html").read_text()
        self.assertEqual((len(pdf.pages), len(ppt.slides), web.count("<section ")), (5, 5, 5))
        self.assertIn("synthetic", ppt.slides[0].notes_slide.notes_text_frame.text)
        self.assertNotIn("synthetic", web)
        self.assertNotIn("synthetic", pdf.pages[0].extract_text())
        self.assertIn("32", pdf.pages[1].extract_text())
        self.assertEqual(pdf.pages[0].mediabox.width, 960)
        self.assertEqual(pdf.pages[0].mediabox.height, 540)
        bars = [s.width for s in ppt.slides[1].shapes if not s.has_text_frame or not s.text]
        self.assertAlmostEqual(bars[-1] / bars[-2], 29 / 32, places=5)
        for page in ppt.slides:
            for shape in page.shapes:
                self.assertGreaterEqual(min(shape.top, shape.left), 0)
                self.assertLessEqual(shape.top + shape.height, ppt.slide_height)
                self.assertLessEqual(shape.left + shape.width, ppt.slide_width)

    def test_all_directions(self):
        Image.new("RGB", (72, 100), "#809010").save(self.path / "local.png")
        self.plan({"title": "Target <5% & growth", "bars": [["May", 0], ["June", 90]]},
                  {"title": "Evidence", "image": "local.png", "alt": "Plot"})
        self.convert("plan.json", "a.html", "a.pdf", "a.pptx")
        source = self.path / "a.html"
        source.write_text(source.read_text().replace("May", "July"))
        self.convert("a.html", "web.pdf", "web.pptx", "--theme", "night", "--accent", "#22AA99")
        self.assertIn("July", PdfReader(self.path / "web.pdf").pages[0].extract_text())
        ppt = Presentation(self.path / "web.pptx")
        self.assertIn("July", [s.text for s in ppt.slides[0].shapes if s.has_text_frame])
        self.assertEqual(str(ppt.slides[0].background.fill.fore_color.rgb), "101829")
        self.assertTrue(any(str(s.fill.fore_color.rgb) == "22AA99"
                            for s in ppt.slides[0].shapes if s.fill.type))
        next(s for s in ppt.slides[0].shapes if s.text == "July").text = "March"
        ppt.save(self.path / "edited.pptx")
        self.convert("edited.pptx", "ppt.html", "ppt.pdf")
        html = (self.path / "ppt.html").read_text()
        self.assertIn("March", html)
        self.assertIn('alt="Plot"', html)
        self.assertIn("March", PdfReader(self.path / "ppt.pdf").pages[0].extract_text())
        self.convert("a.pdf", "pdf.html", "pdf.pptx")
        self.assertEqual((self.path / "pdf.html").read_text().count("<img "), 2)
        for slide in Presentation(self.path / "pdf.pptx").slides:
            self.assertGreater(len(slide.shapes[0].image.blob), 50)
        self.convert("a.pdf", "text.html", "text.pptx", "--text")
        self.assertIn("June", (self.path / "text.html").read_text())
        self.assertTrue(any("June" in s.text for s in Presentation(
            self.path / "text.pptx").slides[0].shapes if s.has_text_frame))

    def test_external(self):
        (self.path / "outside.html").write_text(
            '<section><h2>Forecast</h2><p>No change</p><script>hidden()</script>'
            '<img src="file:///private"></section><section>Final</section>')
        self.convert("outside.html", "copy.html")
        content = (self.path / "copy.html").read_text()
        self.assertIn("Forecast", content)
        self.assertIn("No change", content)
        self.assertNotIn("hidden()", content)
        self.assertNotIn("private", content)
        self.assertEqual(content.count("<section "), 2)
        source = Presentation()
        page = source.slides.add_slide(source.slide_layouts[6])
        table = page.shapes.add_table(1, 2, Inches(1), Inches(1), Inches(6), Inches(1)).table
        table.cell(0, 0).text = "Pipeline"
        table.cell(0, 1).text = "14"
        data = CategoryChartData()
        data.categories = ["North", "South"]
        data.add_series("Revenue", [112, 62])
        page.shapes.add_chart(XL_CHART_TYPE.BAR_CLUSTERED, Inches(1), Inches(3),
                              Inches(7), Inches(3), data)
        source.save(self.path / "outside.pptx")
        warnings = self.convert("outside.pptx", "rebuilt.html")
        self.assertIn("flattened", warnings)
        content = (self.path / "rebuilt.html").read_text()
        for value in ("Pipeline", "14", "North", "South", "112", "62"):
            self.assertIn(value, content)

    def test_input_guards(self):
        self.plan({"title": "</p><script>unexpected()</script>"})
        self.convert("plan.json", "first.html")
        original = (self.path / "first.html").read_text()
        self.assertNotIn("<script>unexpected", original)
        self.convert("plan.json", "unused.html", "first.html", error="fresh output")
        self.assertFalse((self.path / "unused.html").exists())
        self.assertEqual((self.path / "first.html").read_text(), original)
        self.convert("plan.json", "bad.html", "--accent", "url(file:///sample)", error="RRGGBB")
        for slide, failure in [
            ({"title": "Oversized " * 300}, "overflow"),
            ({"title": "Data", "bars": [["A", -1]]}, "nonnegative"),
            ({"title": "Photo", "image": "../private.png"}, "local image"),
            ({"elements": [{"x": -1, "y": 2, "w": 5, "h": 6, "fill": "ink"}]}, "outside"),
        ]:
            self.plan(slide)
            self.convert("plan.json", "bad.html", error=failure)
            self.assertFalse((self.path / "bad.html").exists())


if __name__ == "__main__":
    unittest.main()
