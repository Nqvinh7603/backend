---
title: "How do you estimate a new feature, especially one with a lot of unknowns?"
level: mid
access: pro
order: 510
subtopic: estimation
tags: [estimation, planning]
posts: [uoc-luong-va-chia-viec]
related: [deadline-pressure-estimate-communication, onboarding-new-developer]
quiz:
  question: "A feature includes integrating a third-party API you have never used. How does the page say to estimate it?"
  options:
    - "Give one lump number and add a 20% buffer"
    - "Split by layer (DB, service, UI) and add the parts up"
    - "Timeboxed spike for the unknown part, then a range with assumptions"
    - "Skip estimating; just build it and report when done"
  answer: 2
  why: "For unknowns, do a timeboxed spike first, then report a range with assumptions and risks. Splitting by technical layer is not a value-delivering vertical slice and does not remove the unknown."
---

## Short answer

Split the feature into small **vertical slices**, give each slice a **three-point estimate**, turn unknowns into a **time-boxed spike**, then report **a range with assumptions and risks**, not a single number.

```mermaid
flowchart TD
  S["Clarify scope"] --> V["Split into vertical slices"]
  V --> U{"Big unknowns left?"}
  U -->|"Yes"| K["Spike, 1–2 days"]
  K --> V
  U -->|"No"| E["Three-point O, M, P + hidden work"]
  E --> B["Report range: 6–9 days"]
```

**3 points to say:**

1. Split into **vertical slices** that each deliver value, not by layer (DB, service, UI).
2. **Three-point estimates** (PERT = (O + 4M + P) / 6), plus **hidden work**: review, tests, migration, deploy.
3. For unknowns, run a **time-boxed spike** first; report **a range with assumptions and risks**, update it as you learn.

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

## Follow-up questions

- **Is an estimate a commitment?** It's a commitment about **the level of uncertainty**, and it should be updated as you learn more.
- **Is summing PERT across many tasks correct?** Usually too optimistic (see the fold).
- **Trap:** "Add 30% padding to be safe." Gut-feel padding doesn't say where the risk is; spelling the risks out is better.

::::deep[The limits of PERT when you add up many tasks]
Summing "most likely" estimates gives an overly optimistic number because durations are **right-skewed**: slow tasks are very slow, fast tasks are only a little fast. The tasks aren't independent either (they share an API), so risks pile up rather than cancel out. Report a percentile (say 85%), or forecast from historical data: cycle time and Monte Carlo simulation over the team's throughput.
::::
