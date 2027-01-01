---
name: bug-fix
description: Use this skill to reproduce a reported software bug, isolate its cause, fix the code and verify the original failure is gone.
---

# Fix a reported bug

## Establish the contract

Identify a failing input, the expected result and one nearby behavior to preserve.
Use the report, local API docs and existing assertions. For structured output,
check what a consumer reads at the affected position. Specify the complete
expected value and the surrounding structure. A substring match can pass even
when a value is duplicated or attached to the wrong field.

Check repository guidance and local changes. Locate the responsible code and a
nearby test. Compare an analogous implementation if the contract is ambiguous.
Prefer current sources over repository history. State any remaining assumption
that changes public behavior.

## Reproduce and isolate

Add the smallest meaningful regression test at the public entry point.
Run it against the original implementation. Confirm it fails for the reported
reason and that the test imports the code you will edit. A setup error or an
empty test selection leaves the reproduction unresolved.

Find the first point where the failing and working inputs should diverge.
For intermittent failures, control event order, time or shared state. When
stuck, make a prediction that distinguishes two possible causes and run the
cheapest check. Revisit a file only with a new question.

## Fix and finish

Change the rule that caused the failure. Preserve unrelated work, public
interfaces, deliberate differences between callers and existing assertions.
Avoid hardcoding the example. Follow local style and keep the diff focused.

Run the regression, the working control and relevant neighboring tests. A
single focused suite can cover all three. Inspect the final diff once for
unrelated edits. When these checks pass and the requested behavior is covered,
report the cause, change, evidence and any remaining limits. Stop there.
Reopen investigation only for a concrete failure, a missing requirement or
new evidence that contradicts the fix.
