---
name: software-architecture
description: Use this skill to design software components, compare implementation trade-offs or plan a compatible migration with checks and rollback.
---

# Software architecture

Start with the behavior a caller needs. Match the depth of the design to the cost of reversing it. A local change may need only a short decision and one example.

## Ground the decision

1. Write one concrete scenario with inputs and observable results. Identify what must remain true even when a step fails. Distinguish requirements from assumptions about scale, latency, or deployment.
2. Trace one representative request through the entry point, business logic, persistence, and response. Record where state changes, who owns it, and which callers depend on that behavior. Cite the relevant files and symbols. For a new system, label the proposed flow explicitly.
3. Find the first place the current design cannot satisfy the scenario. Check for an existing abstraction or convention there. Identify any missing fact that could reverse the decision and the cheapest way to learn it.

## Choose a boundary

Compare the smallest viable change with a credible alternative using the same scenario. For each, consider correctness, compatibility, failure recovery, runtime cost, and who will operate it. Discard options that violate a requirement. Describe the tradeoff that decides the choice and what future observation would justify revisiting it.

Give each state transition a single owner. Define what crosses each changed boundary, including data shape, ordering, error behavior, and relevant access checks. Trace a failed or repeated request through the proposed flow. Identify any interval where two components could disagree.

For example, consider retrying an order after a response is lost. Two workers can both find no prior order. A unique constraint on customer and request ID can settle that race in the existing database. Store the request fingerprint and result together, return the existing result on an identical retry, and reject conflicting reuse. External effects need their own duplicate handling.

## Deliver in safe increments

- Identify the smallest end-to-end change that demonstrates the decision. For implementation requests, make and check that change before expanding scope.
- For persistent formats, support old and new readers during rollout. Introduce compatible writes, migrate existing records in resumable batches, and verify counts and representative values before retiring old paths. State which versions can still read newly written data.
- Pair each important invariant with an observable check. Include a failure case, a signal to halt rollout, and how to recover already-written data. Separate checks performed from checks still needed.
