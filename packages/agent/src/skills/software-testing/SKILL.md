---
name: software-testing
description: Reproduce bugs, design regression and boundary tests, diagnose failures and flaky behavior, and verify software changes.
---

# Software testing

## Pick a test that can catch the bug

1. Write one concrete prediction from the issue, public contract or existing examples. Given a specific initial state, what action should produce which observable result? Separate established behavior from assumptions.
2. Locate a nearby test for the same entry point. Reuse its fixtures and conventions. Check project scripts or CI for the exact command, working directory and build requirements. Confirm which source or compiled module the test imports.
3. Choose the smallest layer that still exercises the suspected failure. A parser can take literal input. A bug in request routing needs a request through the router. For persistence, read back through a fresh session. Replace external dependencies at their boundary and keep the path under investigation real.

## Build a discriminating case

- Start with the smallest failing input and one similar passing control. Change one dimension at a time. At a threshold, test immediately below, at and above it.
- Derive the expected value independently. For a page size of two and ordered records A, B, C, expect pages [A, B] and [C], then an empty page. Checking only the length would miss a repeated record.
- For state that may leak, run two operations on the same instance and inspect both results after the second. For rejection, assert the specific error and check that relevant state stayed intact.
- Use isolated fixtures and deterministic data. Await the actual completion signal. For races, control operation order with a barrier or deferred response. Record seeds for generated inputs.

## Interpret the run

Run the focused case before changing implementation when possible. Verify discovery, the executed test name and the first meaningful failure.

- **Unexpected pass** — check the selected file, cached build, mock behavior and whether the input reaches the suspect branch.
- **Setup failure** — distinguish collection errors, missing dependencies and service failures from a failed assertion. Resolve the first blocker or report its exact impact.
- **Intermittent failure** — compare isolated and grouped runs with the same seed. Vary order or timing separately. Preserve the failing sequence.

After a fix, repeat the same case and controls, then cover affected callers. Investigate remaining failures against an unchanged baseline where available. Report commands, observed outcomes, skipped checks and residual uncertainty. Keep assertions tied to the contract throughout.
