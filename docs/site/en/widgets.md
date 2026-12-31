---
title: Interactive answers
---

## Ask about a chart, table or form

Ask “Show January 100, February 120 and March 84 orders as an interactive chart.” By default, the agent decides when a widget is useful. Open **+ → Interactive answers** to choose **Widgets on request** or **Text only**. Your choice is saved on this device for this conversation only. Every new conversation starts with automatic widgets. The model needs tool support. A reply can have several widgets between paragraphs.

If the model has little context space left, Runóza shortens the widget tool descriptions. If they still do not fit, the agent can answer in text. Try a model with a larger context window for more complex views.

If you already have data in a conversation file, ask the agent to use the file. It can take a snapshot of a self-contained HTML page or a JSON array of panels. Later edits to the file do not change past replies. For a table, you can ask for a correction to just one cell.

![Select a bar to ask about that week. Update the chart in the next reply or publish a private copy.](/widgets-en.webp)

For a single value, click a point or choose a cell under **View data**. Never enter passwords in widgets.

Choose **Select multiple** or hold Ctrl (⌘ on Mac) while clicking to add or remove individual bars or rows. Shift selects a range in the displayed order, up to 100 rows. Choose **Ask about this** to attach the selection. The question mark shows help for this widget.

A form prepares a message with the values and action. Check the draft, edit it if needed and press **Send**. Publish the resulting report. A standalone artifact cannot call the chat agent. **Original version** starts from the displayed revision’s defaults. **Publish current view** applies the filters, sort order and supported controls to the copy.

Changing a slider, checkbox or list in a self-contained HTML widget adds a short preview of the controls and displayed numbers to the draft. Check it or remove it before sending. Select a region and attach a screenshot for details the preview misses. Comments are visible to everyone with [project access](guide:projects/). Viewers can read them. Owners and editors can reply.

## Revise or discuss

Ask “Change March to 96 and keep the other months.” The next reply holds a new version. The original still shows 84. Use the version buttons to compare. Filters and form state are personal. In a shared project, editors can leave a comment on the selection, reply or resolve the thread. Add it to a question explicitly to ask the agent.

## Copy or publish

Copy the message for Markdown with the original summary and small tables. Long tables are shortened. The widget menu exports the current view, including CSV for data and SVG for charts. For HTML, image export depends on the content. Use **Publish as artifact** to prepare a request, review the version and values, then send in Code mode with MCP enabled. Follow the [artifact access rules](guide:artifacts/). Custom HTML runs in an isolated frame. External MCP apps require a compatible self-contained view. They export a summary only.
