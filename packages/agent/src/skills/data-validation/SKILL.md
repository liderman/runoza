---
name: data-validation
description: Use this skill to clean, join or reconcile tables and investigate mismatched totals, duplicate rows, missing values or inconsistent units.
---

# Reconcile tables

## Establish the contract

- Identify what one row represents in each source, the reporting period, the intended output and the expected relationship between keys. Order lines and order totals have different granularity. Compare totals after grouping lines by order and currency.
- Preserve the original inputs. Assign every row a source and record number before sorting or filtering. Keep raw and normalized fields side by side until reconciliation is complete.
- Inspect headers for duplicates, encoding, delimiters, quoting, row widths and trailing summaries. Use a CSV parser with `newline=""` for quoted multiline cells. Count malformed rows and isolate them with reasons.

## Normalize deliberately

Read identifiers as strings. Preserve leading zeros, punctuation and case unless a documented rule allows changes. Check whether distinct raw identifiers collapse onto one normalized key. If a spreadsheet already discarded significant digits, flag the loss.

Define missing markers per column. Separate absent, invalid, zero and intentionally blank values. Resolve decimal separators, date order and time zones from source conventions. Keep ambiguous values for review. Convert compatible quantities to one unit before comparison. Use decimal arithmetic for exact amounts, reject nonfinite values and round only at the agreed precision and stage.

## Match without multiplying rows

Count key frequencies on each side before joining. Separate missing keys first. For a key present on both sides, an ordinary join produces the product of the two counts. Investigate unexpected multiplicity before aggregating. Distinguish repeated copies from legitimate events and conflicting records. Track discarded copies if a deduplication rule is agreed.

For a one-to-one comparison of validated `(identifier, mass, unit)` records, Python's standard library suffices.

```python
from collections import defaultdict
from decimal import Decimal

def index(rows):
    groups, missing = defaultdict(list), []
    for i, (key, mass, unit) in enumerate(rows, 1):
        if key is None or not key.strip():
            missing.append(i)
            continue
        grams = Decimal(mass) * {"kg": 1000, "g": 1}[unit]
        groups[key].append((i, grams))
    return groups, missing

def compare(left, right):
    for key in sorted(left.keys() | right.keys()):
        a, b = left.get(key, []), right.get(key, [])
        if len(a) > 1 or len(b) > 1:
            status = "ambiguous"
        elif not a or not b:
            status = "right only" if b else "left only"
        else:
            status = "equal" if a[0][1] == b[0][1] else "changed"
        yield key, status, a, b
```

## Verify the result

Reconcile input row counts separately for each source against all output groups, rejected rows and exclusions. Compare sums by unit and period. Inspect changed pairs and boundary cases. Reopen exported files to check identifiers, row counts and precision. Report matching rules, counts by outcome, unresolved differences and the location of detailed exceptions.
