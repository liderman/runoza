---
name: xlsx
description: Use this skill to inspect, create or update Excel workbooks with formulas, tables, data validation or charts and verify totals in XLSX files.
---

# Work with Excel files

Use Python with `openpyxl` 3.1+ in the working environment. No office application is required. Work on a copy and write to a fresh path. Inspect the actual format first. Legacy binary XLS, encrypted files and XLSB need other readers.

## Understand the workbook

- Identify the output question, row grain, key columns, units, currency, date convention and expected totals. Inspect sheet names, hidden tabs, headings, representative rows, formulas and footers. A formatted blank row can inflate `max_row`. Find boundaries using table references or meaningful key values.
- For large reads, use `load_workbook(path, read_only=True, data_only=False)`, stream `ws.iter_rows(values_only=True)` once and close the workbook. Aggregate by key in one pass. Check duplicates and unmatched keys before joining. Keep zero, missing and invalid values distinct.
- Inspect cached results separately with `data_only=True`. Caches can be stale or absent. **Never save that view over a formula workbook.** Openpyxl writes formulas without evaluating them and saving can clear cached results. Compute control totals independently in Python. If immediate values matter, include a clearly dated static summary alongside live formulas.

## Build a usable model

Separate source data, editable assumptions and outputs. Store IDs with leading zeros or over 15 digits as text. For literal imported strings beginning with `=`, assign the string then set `cell.data_type = "s"`. Write real numbers and dates with display formats. Use English function names, commas and quoted sheet references. Anchor shared assumptions with absolute references. Specify rounding per line or at the total according to the task.

```python
from openpyxl import Workbook, load_workbook
from openpyxl.worksheet.table import Table, TableStyleInfo
from openpyxl.worksheet.datavalidation import DataValidation

book = Workbook()
ws = book.active
ws.title = "Orders"
ws.append(["Item", "Quantity", "Unit price", "Amount"])
for i, row in enumerate([("001", 2, 3.50), ("002", 1, 8.25)], 2):
    ws.append([*row, f"=ROUND(B{i}*C{i},2)"])
    for cell in ws[i][2:4]:
        cell.number_format = "#,##0.00"
last = ws.max_row
table = Table(displayName="OrderLines", ref=f"A1:D{last}")
table.tableStyleInfo = TableStyleInfo(name="TableStyleMedium2", showRowStripes=True)
ws.add_table(table)
qty = DataValidation(type="whole", operator="greaterThan", formula1="0")
qty.showErrorMessage = True
qty.error = "Enter a positive whole number."
ws.add_data_validation(qty)
qty.add(f"B2:B{last}")
ws.freeze_panes = "B2"
for col in "ABCD":
    ws.column_dimensions[col].width = 16
book.create_sheet("Summary")["A1"] = "=SUM(OrderLines[Amount])"
book.save("orders.xlsx")
```

For charts, use explicit categories, series and units. Check first and last points against the data, exclude subtotal rows and reserve empty space for the chart. Use a unique table name and distinct string headers. For very large new exports use `Workbook(write_only=True)`, configure panes before appending, and save once.

## Edit and verify

Load normally for edits. Target rows by stable keys and reject ambiguous matches. Write to the top-left cell of a merged range. Copy style components with `copy.copy`. When filling formulas use `openpyxl.formula.translate.Translator` for relative A1 references. Inserting rows can leave table ranges, names, charts, validations and dependent formulas stale. Update each affected range explicitly.

```python
from decimal import Decimal
from zipfile import ZipFile

book = load_workbook("orders.xlsx", data_only=False)
ws = book["Orders"]
matches = [row for row in ws.iter_rows(min_row=2) if row[0].value == "001"]
assert len(matches) == 1
matches[0][1].value = 3
book.save("revised.xlsx")
with ZipFile("revised.xlsx") as archive:
    assert archive.testzip() is None
check = load_workbook("revised.xlsx")
ws = check["Orders"]
assert ws.tables["OrderLines"].ref == "A1:D3"
assert ws["D2"].value == "=ROUND(B2*C2,2)"
assert check["Summary"]["A1"].value == "=SUM(OrderLines[Amount])"
total = sum(q * Decimal(str(p)) for q, p in
            ws.iter_rows(min_row=2, min_col=2, max_col=3, values_only=True))
assert total == Decimal("18.75")
```

Compare untouched sheets, row counts, formula patterns and error cells with the original. For XLSM keep the extension and set `keep_vba=True`. Drawings, slicers, signatures and other specialized parts can be lost. Compare ZIP members and relationships before delivery. If fidelity is uncertain, preserve the original and provide a separate analysis. Report what was verified and which results still need recalculation.
