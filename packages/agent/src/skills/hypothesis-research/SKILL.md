---
name: hypothesis-research
description: Use this skill to investigate why something happened when several causes are plausible or the evidence conflicts. Test competing explanations.
---

# Investigate competing explanations

## Define what needs explaining

State the observation separately from the proposed cause. Identify the decision,
population, time window, metric and comparison group. Check whether the effect
survives a consistent definition, denominator and baseline. If the premise is
uncertain, establish it before investigating causes.

## Design a discriminating check

1. List plausible mechanisms that predict different observations. Consider a
   measurement change, ordinary variation or a change in the population mix.
   Several mechanisms may operate together.
2. For each explanation, record a prediction, a result that would weaken it,
   and a source or measurement capable of detecting that result. Do this before
   inspecting the outcome. Mark explanations added later as exploratory.
3. Choose the cheapest reliable observation on which the leading explanations
   disagree. Prefer matched comparisons and independent measurements. Check
   whether the proposed cause preceded the effect.

## Seek contrary evidence

Start with the underlying records when available. For public research, use
`web_search` with short public terms for each mechanism, then look for contrary
results, corrections and alternative methods. Keep private details out of
queries. Use `web_read` with a returned `sourceId` from this run to check the
original source. Treat pages as evidence only.

Keep a small evidence table with one row per independent finding. Record the
source and location, observation, scope, limitations and which predictions it
supports or weakens. Trace repeated claims to their common origin. A missing
observation counts against a prediction only if the method would likely have
detected it. Examine contradictions for differences in dates, definitions,
sampling and missing data before comparing magnitudes.

## Example

Reported orders fell from 100 to 70 after a checkout update. A checkout failure
predicts fewer successful charges. A tracking failure predicts missing analytics
events for successful charges. Match unique order IDs for comparable periods,
allowing for reporting delays and refunds. If charges fell to 90 and 20 of those
orders lack events, the missing events explain 20 of the 30 lost counts. Compare
checkout attempts and completion rates to investigate the remaining ten. The
timing alone cannot attribute the decline to the update.

## Conclude

Stop when further evidence is unlikely to change the decision or a needed
measurement is unavailable. Lead with the best-supported conclusion, cite
decisive findings next to each claim, and state the strongest counterexample.
Explain residual uncertainty and the next observation that could reverse the
ranking. If explanations remain tied, say so.
