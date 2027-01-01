---
name: code-review
description: Use this skill to review a patch or pull request for bugs and regressions, verify failure cases and rank findings by impact.
---

# Review a change

Identify defects a maintainer can act on. Keep the checkout intact unless the user also asked for edits.

## Establish scope

- Identify the intended behavior, the base revision and the change under review. For a branch, compare from its merge base with the target. For local work, check staged, unstaged and relevant new files. For a supplied patch, flag any missing context that limits the review.
- Scan changed paths and tests once. Group related hunks by behavior. Start with changes that affect stored state, shared interfaces or many callers. For a large diff, keep a short checklist of paths still uncovered.

## Trace the behavior

1. For each changed decision, find the caller that supplies the value and the consumer that relies on the result. Read the surrounding guards, defaults and error handling. Use documentation, fixtures and existing assertions to establish the contract.
2. Pick a realistic trigger. Try the closest boundary on either side of a changed comparison, a missing value versus an explicit zero, an older saved record, or two operations completing in reverse order. Choose cases that fit the change.
3. Trace the same input through both versions. Locate the first divergent value or side effect. Follow it to an observable outcome. Check whether a caller filters the input, a later step repairs the state or the change intentionally revises the contract.
4. Challenge the finding with a nearby passing case. When practical, run a small isolated reproduction against both versions with identical inputs. Verify that a failing check reaches the changed branch. If execution is unavailable, give the exact static path and label it as such.

## Report

Lead with the most consequential confirmed issue. Give each distinct root cause one entry with a short title, changed file and line, trigger, expected and actual outcomes, impact, and the smallest regression check that would catch it. Explain priority using severity, likelihood and recoverability. Confirm line numbers against the reviewed revision.

Separate open questions and pre-existing failures from regressions. Omit cosmetic preferences unless requested. If nothing actionable remains, say so and identify any important unverified paths. Mention which checks actually ran and their results.
