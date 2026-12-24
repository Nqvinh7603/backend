---
title: "How do you estimate a new feature, especially one with a lot of unknowns?"
level: mid
access: pro
order: 520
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
  wrong:
    - "A 20% buffer is a guess for a part you know nothing about. An unfamiliar API can cost several times more."
    - "Splitting by layer does not shrink the third-party API unknown, and a single layer delivers no value alone."
    - "The team and PM cannot plan. The interviewer hears you dodging commitment instead of reducing the unknown."
---

## Short answer

Split the feature into small **vertical slices**, give each a **three-point estimate**, turn unknowns into **timeboxed spikes**, then report **a range with assumptions**, not a single number.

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

1. Small vertical slices.
2. Spike the unknowns first.
3. Report a range with assumptions.

## 1. What is a vertical slice?

Like a layer cake: cut a slice from top to bottom and every piece has all the flavours; peel it layer by layer and you can't eat until it's all done.

A vertical slice is a small piece that works end to end (API, logic, DB) and delivers value, e.g. "users can see their order history". Don't split by layer: "DB, then service, then UI".

## 2. How do you estimate each slice?

- **Three points**: optimistic (O), most likely (M), pessimistic (P). E.g. 2, 3, 6 days.
- Add **easily forgotten work**: tests, review, migrations, logging, docs, deploys.
- Unknowns (a third-party API you've never used): **a 1–2 day spike** to try it out, then re-estimate.

## 3. How do you report?

"About **6–9 days**, assuming the partner API matches its docs. The biggest risk is the sync part; we'll know more after Wednesday's spike." While working, compare actuals with the estimate and update early if they drift.

## Follow-up questions

- **Story points or days?** Up to the team; what matters is comparing with actuals to calibrate.
- **Estimating as a team?** Estimate together (planning poker); big disagreements signal hidden unknowns.
- **Trap:** giving one number plus 20% buffer for comfort; unknowns don't disappear thanks to a buffer.
