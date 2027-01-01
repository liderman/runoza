---
name: code-research
description: Use this skill to trace how a feature works in a repository, find the code behind a result or identify which callers a change affects.
---

# Trace a behavior through code

Choose one concrete question. For example, “Where does an explicit page size of zero become the default?” Record the input, the expected result and the observed result. Mark missing facts as unknown. Keep a research request read-only.

## Find the active path

1. Check repository instructions and the closest package manifest. Identify the entry point used by the relevant command, screen or test. If several implementations coexist, check which one the build, platform and configuration select.
2. Start from the most distinctive clue available. Search for a public function, route, error fragment or field name. Look for an existing test or working sibling in parallel. With workspace tools, try a literal search such as `workspace_search({"path":".","query":"pageSize","context":3})`. Narrow noisy results by directory. Check exclusions, unreadable files and remaining pages before claiming a symbol is absent.
3. Read the enclosing function and its caller. Use `read_file` with `path`, `startLine` and inclusive `endLine` for missing context. Resolve imports, aliases and re-exports. For callbacks or queued work, match registration to dispatch using the event name or payload type.

## Locate the decision

Follow one value from input to output. Keep a short record of each relevant step with its file, symbol, incoming value, branch and outgoing value. For a long path, inspect a midpoint to decide which half still needs tracing. If a search stalls, switch direction from the observed output back toward its producer.

Compare a nearby working input. For example, a parser might preserve both zero and five, while a later truthiness check replaces only zero. Check the documented meaning of zero and the omitted case before recommending a change. A matching string alone cannot establish that the branch runs.

## Hand off the evidence

Stop when you can identify the decision, explain its effect and name a check that distinguishes it from the nearest competing explanation. Trace other callers of any shared helper before proposing a change there. Report the answer first, cite verified paths and symbols, and distinguish observed runtime behavior from source-based predictions. If a link is unresolved, identify the missing evidence and the smallest useful next observation.
