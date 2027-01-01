---
name: behavior-reconstruction
description: Use this skill to infer an undocumented file format or reproduce a legacy program's behavior from examples for migration or compatibility.
---

# Reconstruct a compatibility contract

Define what the replacement must preserve. A reader might need the same records, an exporter might need identical bytes, and a stateful service might need the same sequence of events. Identify the version, settings and consumer that determine success.

## Establish a baseline

- Inspect existing readers, writers, fixtures, tests and release notes where available. Trace one value from input through conversion to the consumer. Separate documented guarantees from incidental details.
- Work on copies or synthetic examples in a disposable environment. Keep originals intact. Reserve at least one independent example for the final check.
- Run the same minimal example twice. Record inputs, raw output, return status and state changes. Investigate variation such as generated IDs, time zones or prior records before comparing results.

## Test one explanation at a time

Keep a small table of observation, candidate rule, competing explanation, distinguishing input and actual result. Predict the result before running each probe.

- **Formats.** Compare changed byte ranges and align unchanged suffixes when record lengths shift. Vary one field at a time. Try empty values, repeated records and multibyte text. For example, a prefix of `01 00` before `A` could count bytes or characters. If `é` yields `02 00 c3 a9`, try 256 ASCII characters and predict `00 01` for a little-endian byte count. Check that the next record starts at the predicted position.
- **Behavior.** Compare omitted, empty and explicit default values. Probe just below, at and above observed boundaries. For stateful operations, compare A then B with B alone from a clean start, then repeat B to test whether it applies twice.

When observations disagree, minimize the differing example. Check the version and initial state before adding another rule.

## Verify the replacement

Implement the smallest supported contract. Preserve unknown fields where possible and surface unsupported cases before any lossy conversion. Check lengths against available data before reading records.

Replay the reserved example against both implementations. Compare raw outputs or agreed semantic fields and explain every ignored difference. For migrations, reconcile counts, keys, ordering and representative values. Read the new output with an independent consumer whenever possible. A round trip through your own reader and writer can hide a shared mistake.

Deliver the confirmed rules, reproducible examples, exact mismatches and remaining uncertainties. Mark untested versions explicitly.
