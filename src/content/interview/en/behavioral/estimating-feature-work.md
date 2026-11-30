---
title: "How do you estimate a new feature, especially one with a lot of unknowns?"
level: mid
access: pro
order: 410
subtopic: estimation
tags: [estimation, planning]
posts: [uoc-luong-va-chia-viec]
related: [deadline-pressure-estimate-communication, onboarding-new-developer]
---

## Short answer

Split the feature into small **vertical slices** (each delivers value, a few days of work), give each a **three-point estimate**, pull unknowns out into **time-boxed spikes**, and report **a range with assumptions and risks**, not a single number. If there are too many unknowns, estimate the spike first.

## 1. What are the steps?

1. **Clarify scope**: acceptance criteria, what's out of scope.
2. **Slice vertically**: "minimal create-order API" → "add payment" → "add notifications". Don't slice by layer (DB, service, UI), because no layer ships on its own.
3. **Three-point estimate**: optimistic (O), most likely (M), pessimistic (P).
4. **Add hidden work**: review, tests, migrations, deploy, docs, on-call.
5. **Report a range**: "6–9 days, assuming the partner API is stable; the biggest risk is reconciliation."

```text
PERT = (O + 4M + P) / 6     // e.g. O=3, M=5, P=13 → 6 days
```

## 2. What is a spike?

- A task with **a specific question** and **a time box** of 1–2 days: "Can library X sign PDFs to standard Y?"
- The output is **an answer and a new estimate**, not production code.

## 3. Story points or person-days?

| | Story points | Person-days |
|---|---|---|
| Measures | Relative size | Time |
| For whom | Inside the team, comparing items | Stakeholders |
| Forecast | Via velocity | Directly |

I use points inside the team, then convert to **a range of days** based on actual velocity when talking to others.

## 4. Sample answer

> "I can't give a reliable number for the bank integration yet. Give me a two-day spike, and I'll come back with a narrower range."

## Summary

- Small vertical slices, each delivering value.
- Three-point estimates, plus hidden work.
- Unknowns get a time-boxed spike first.
- Report a range with assumptions and risks; update as you learn.

## Follow-up questions

- **Is an estimate a commitment?** It's a commitment about **the level of uncertainty**, and it should be updated as you learn more.
- **Is summing PERT across many tasks correct?** Usually too optimistic (see the fold).
- **Trap:** "Add 30% padding to be safe." Gut-feel padding doesn't say where the risk is; spelling the risks out is better.

::::deep[The limits of PERT when you add up many tasks]
Summing "most likely" estimates gives an overly optimistic number because durations are **right-skewed**: slow tasks are very slow, fast tasks are only a little fast. The tasks aren't independent either (they share an API), so risks pile up rather than cancel out. Report a percentile (say 85%), or forecast from historical data: cycle time and Monte Carlo simulation over the team's throughput.
::::
