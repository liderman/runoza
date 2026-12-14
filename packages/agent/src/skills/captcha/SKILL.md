---
name: captcha
description: Request manual verification in the visible browser tab.
---

# Captcha (CAPTCHA)

## Description
A script that helps an agent pass human‑verification challenges (captcha) by using a browser and computer tools. It determines what action is required on the page—clicking a button, dragging a puzzle piece, or typing a code—and decides how to bypass the specific protection.

## Prerequisites
- Python installed with `pytesseract` and `Pillow` for OCR of images.  
- A browser must be running in the current tab (`browser_navigate`, `browser_tab_open`, …).  
- Access to computer tools: `computer_request_access(app, purpose)`, `computer_snapshot()`, `computer_view`.  
- An image snapshot of the page or the captcha itself (obtainable via `browser_snapshot()` or by taking a screenshot).

## Tools

### Browser tools
- `browser_navigate(url)` – open the page.  
- `browser_snapshot()` – get the current page image (and optionally save it).  
- `browser_click(ref)` – click an element.  
- `browser_fill(snapshot, ref, text)` – fill a field.  
- `browser_press(snapshot, ref, key)` – press a key (e.g., Enter).  
- `browser_scroll(direction, pixels)` – scroll the page.  
- `browser_wait(condition, value, timeoutMs)` – wait for load, text appearance, or control visibility.  
- `browser_screenshot()` – capture a screenshot of the viewport.

### Computer tools
- `computer_request_access(app, purpose)` – ask the Mac to launch the requested app (e.g., Chrome, Firefox).  
- `computer_snapshot()` – take a snapshot after the computer is started.  
- `computer_view` – open the page inside the computer’s browser.

### Image analysis (Python)
```python
from PIL import Image
import pytesseract

image_path = "path/to/snapshot.png"
image = Image.open(image_path)
text = pytesseract.image_to_string(image)
print(text)
pytesseract.image_to_string() converts the image to raw text.
Pillow is needed to load the image.
General Algorithm
Open the URL – browser_navigate(url).
Wait for load – browser_wait(condition="load", value="", timeoutMs=5000).
Check HTTP status
403 → the server will usually retry; if the retry is also 403, expect a 200 (or another response).
200 may be an intermediate page; after the page loads, examine the content (text, images, forms).
Determine the needed action
If the page image contains a character/object → run OCR (Python).
Locate the “Not a bot” button/field (browser_click on the ref that contains the phrase “Not a bot”).
If a puzzle piece is needed → drag it: browser_drag(fromRef, toRef).
Enter the code → browser_fill(snapshot, ref, code) or press Enter (browser_press).
Submit – click the “Continue” / submit button (browser_click on the appropriate element).
Common patterns across captcha implementations
OpenCode / ZCode / Kimi Code / Qwen Code – many of them first return a 403, then on a later request return 200 with the page text. Read the final page to confirm success.
Intermediate 200 page – the load alone does not guarantee the target content; verify page text/OCR.
Puzzle pieces – sometimes a piece must be dragged into the correct spot; look for visual markers or use browser_drag.
Bot‑checkbox – many sites show a “Я не бот” (Not a bot) checkbox; tick it by clicking or checking the box.
Form fields – the captcha may require filling a hidden field; use browser_fill with the correct ref.
Step‑by‑step example
1. browser_navigate("https://example.com/login")
2. browser_wait(condition="load", timeoutMs=5000)
3. curl/HTTP status → 403 → wait for a retry; if still 403, wait for 200.
4. Run OCR on the snapshot image (if text is present on the image):
   python OCR script above.
5. Find the “Not a bot” checkbox/button: browser_click(reference containing “Not a bot”).
6. If a puzzle piece is required: browser_drag(fromRef, toRef).
7. Enter the code: browser_fill(snapshot, ref, code) or browser_press(Enter).
8. Submit the form: browser_click(submit button or “Continue”).
Tips for flexibility
Different captchas may hide the same element in different places; always search by text “Not a bot” or by the visual pattern.
If the captcha changes format (e.g., from a logo to an image with characters), OCR is the most reliable way to extract the needed string.
For intermediate 200 pages, do not assume the page is the final result; read the page content and confirm the target text or object.
Use browser_snapshot() before OCR to capture the exact image; save it to a local file and run pytesseract.image_to_string on it.
With this skill you can handle any standard human‑verification challenge by automatically deciding whether to click, drag, fill, or type, and by leveraging OCR when the challenge is image‑based.


Just replace the file at the path above with the content (the text is already in English and universal).
