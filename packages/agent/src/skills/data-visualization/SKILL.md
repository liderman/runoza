---
name: data-visualization
description: Turn tables into accessible charts, choose honest scales, verify aggregates and deliver reproducible plots with source values.
---

# Visualize a table

When available, prefer widget_create for an interactive answer in the conversation. Use native charts and a linked table for exact point selection. For revisions read the current data and use widget_update. Keep reproducible file exports when requested.

## Decide what the viewer should learn

Identify the comparison, audience and output size. State what one row represents, the period, units, filters and source. Inspect missing values, duplicates, extreme values and category counts before charting. Reconcile grouped counts with the selected rows. For a pooled rate, sum events and exposures separately before dividing. Show group sizes and flag small samples.

- Compare categories with sorted horizontal bars starting at zero. Preserve meaningful order for stages and ranges.
- Show a trend with dates at their actual intervals. Leave gaps where observations are missing. Distinguish partial periods and forecasts.
- Use a scatter plot for paired measurements, with transparency or bins for crowded areas. Describe association cautiously.
- Compare distributions with common histogram boundaries or aligned quantiles. Show uncertainty when available and define the interval.

## Build a readable figure

Write a specific title and label units. Use high contrast, direct labels, and markers or line styles that survive grayscale. Keep scales consistent across comparable panels. When categories overflow, split into panels or disclose the selection and provide the complete table.

For example, plot validated, disjoint rows of integer counts as an accessible SVG with Python's standard library. The common track spans 0–100%. Groups with zero trials appear in the table as unavailable.

```python
from collections import Counter
import xml.etree.ElementTree as ET

def chart(rows):
    hits, trials = Counter(), Counter()
    for name, h, n in rows:
        if not name.strip() or not (0 <= h <= n):
            raise ValueError((name, h, n))
        hits[name] += h
        trials[name] += n
    rates = {k: hits[k] / n for k, n in trials.items() if n}
    if not rates:
        raise ValueError("No trials")
    svg = ET.Element("svg", xmlns="http://www.w3.org/2000/svg",
                     viewBox=f"0 0 760 {68 + 36 * len(rates)}", role="img")
    add = ET.SubElement
    title = "Success rate by group (0–100%)"
    add(svg, "title").text = title
    add(svg, "rect", width="100%", height="100%", fill="white")
    def label(x, y, text):
        add(svg, "text", x=str(x), y=str(y), fill="#192532",
            style="font:16px sans-serif").text = text
    label(16, 29, title)
    for i, k in enumerate(sorted(rates, key=lambda k: (-rates[k], k))):
        y = 52 + i * 36
        label(16, y + 15, k)
        for width, color in [(360, "#e5e9ef"), (360 * rates[k], "#185597")]:
            add(svg, "rect", x="180", y=str(y), width=str(width),
                height="20", fill=color)
        label(554, y + 15, f"{rates[k]:.1%} ({hits[k]}/{trials[k]})")
    return ET.tostring(svg, encoding="utf-8"), hits, trials
```

Save the returned bytes to an SVG file. Inspect at delivery size, widening columns or wrapping long labels as needed. Verify extrema and a middle value against raw records. Supply a short text takeaway including exceptions, the underlying values, and the script or transformation steps for reproduction.
