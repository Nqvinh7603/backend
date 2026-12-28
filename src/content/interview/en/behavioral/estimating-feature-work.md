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
  question: "A feature includes integrating a third-party API you have never used. How should you estimate it?"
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

Split the feature into small vertical slices and give each a three-point estimate. Where you don't know enough, run a timeboxed spike before you report.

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

## 1. Split the feature into vertical slices

Take an order history screen. Split it by layer and you build the DB table, then the service, then the UI, with nothing to click until the last step.

With vertical slices, the first one is "users can see their list of orders". It runs from API through logic to DB and is usable right away. The next adds filters, and the one after syncs orders from a partner. Small slices are easier to guess, and finishing the first already shows how far off you were.

## 2. Three-point estimates with the PERT formula

For each slice, write the days it takes if all goes well (O), normally (M) and if it goes badly (P). For 2, 3 and 6 days, the PERT formula (O + 4M + P) / 6 gives about 3.3 days. A P far from O means something in that slice is still unclear.

Then add the work people forget: tests, review, migrations, logging, docs, deploys.

## 3. Run a spike for an unfamiliar API

If nobody on the team has called the partner API, any number you write down is a guess. Spend 1–2 days calling it for real (a spike), stop when the time is up, then split and estimate again with what you learned. Now you can say:

> About 6–9 days, assuming the partner API matches its docs. The biggest risk is the sync part, because the spike only used sample data.

## Follow-up questions

- **Story points or days?** Up to the team; what matters is comparing with actuals to calibrate.
- **Estimating as a team?** Estimate together (planning poker); big disagreements signal hidden unknowns.
- **Trap:** A guess plus a 20% buffer is still a guess. An unfamiliar API can take several times longer, and 20% won't cover that.
