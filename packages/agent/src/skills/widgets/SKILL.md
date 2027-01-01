---
name: widgets
description: Use this skill to create or update interactive charts, tables, forms or HTML in chat, answer questions about selections or export a widget as an artifact.
allowed-tools: widget_create widget_read widget_update artifact_create artifact_upload artifact_publish
---

# Interactive answers

Prefer a short text answer for simple facts. For a comparison or trend call widget_create with a title, plain summary and panels. A bar or line panel takes columns and rows such as [["Jan",100],["Feb",120]]. Use exact units, identify the source, distinguish missing data from zero, and reconcile totals. Link panels via the same group and category key. Provide filters as column indices. Use fields with short ASCII names for a form. Never collect secrets.

For a prepared JSON array of panels or a standalone HTML file in runoza-files/, pass file directly. Confirm the file is intended for this conversation before displaying its contents. Use edits to change a few cells by original row and column, starting at zero. Update the summary to match. Never replace a complete table with one page from widget_read.

For custom interaction use self-contained HTML with accessible controls, labels, light and dark colors, no external dependencies and no hidden operations. window.runoza.ask(text) requests a visible editable draft. Keep local calculations local.

Place each returned marker alone on its own line outside code at the appropriate position. For follow-up questions use the exact selection and revision. Read data with widget_read. Do not invent causes. Update the latest key with widget_update, preserving untouched values. If an error repeats, provide an accessible text alternative.

Only publish on request in code mode. Use the artifacts skill with source widget:<key> mapped to index.html. External apps export a summary only. Check current audience and revision. Never imply that a display, local input or draft performed an external action.
