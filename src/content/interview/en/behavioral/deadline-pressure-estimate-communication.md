---
title: "A PM wants a firm deadline, or your estimate turned out badly wrong. How do you handle it?"
level: senior
access: pro
order: 520
subtopic: estimation
tags: [estimation, stakeholder, trade-off]
posts: [uoc-luong-va-chia-viec]
related: [estimating-feature-work, handling-technical-disagreement]
quiz:
  question: "The PM demands a firm completion date while the work still has many unknowns. Which answer does the page recommend?"
  options:
    - "Give a specific date to reassure the PM, explain later if late"
    - "Give a range with confidence and assumptions, like 85% done in 5–7 weeks"
    - "Refuse to estimate until all unknowns are gone"
    - "Double your own estimate and report a single date"
  answer: 1
  why: "A range with confidence and assumptions gives the PM real information to decide. A firm number without a basis is an empty promise; refusing helps nobody plan."
---

## Short answer

I don't give a firm number without a basis, but I don't refuse either: I give **a range with a confidence level** and **assumptions**, then propose **levers** (cut scope, add the right people, move the date). When an estimate is badly off, I **raise it early** with the cause and the options.

```mermaid
flowchart TD
  A["PM wants a firm date"] --> R["Range, confidence, assumptions"]
  R --> F{"Is the date fixed?"}
  F -->|"Yes"| S["Cut scope"]
  F -->|"No"| D["Full scope, date as range"]
  S --> P["PM picks an option"]
  D --> P
```

**3 points to say:**

1. Give **a range with confidence** ("85% sure it's done in 5–7 weeks") and assumptions, never a single number.
2. **Fixed date means flexible scope**; the PM decides, my job is to make the trade-offs **transparent**.
3. When it slips, **report the same day** with cause and options; improve estimates through retros, historical data, smaller tasks.

## 1. How do you discuss trade-offs with the PM?

- "With the current scope, I'm **85%** confident we finish in **5–7 weeks**."
- "If 1 March is a must, the first release has card payments only; e-wallets come next."
- Lay out a table of **option, scope, date, risk** for the PM to choose from.

The PM decides; my job is to make the trade-offs **transparent**.

## 2. When an estimate is badly off (STAR)

- **Situation**: inventory sync estimated at 2 weeks, only 20% done after week one.
- **Task**: flag it early and get back on track.
- **Action**: told the PM that same day instead of waiting for sprint review. Cause: the partner API's pagination was unstable. Two options: full scope with 2 more weeks, or nightly sync first and real-time later. The team chose option two.
- **Result**: nightly sync shipped on time; the team added a mandatory **spike** (a short experiment) for every external integration.

## 3. How do you help the team estimate better over time?

- Compare estimates with actuals in retros and find **the kinds of work that drift**.
- Forecast with **historical data** (cycle time, throughput), not just gut feeling.
- Split work smaller: smaller items, smaller error.
- Write down the **hidden work** people forget: migrations, reconciliation, security sign-off.

## Follow-up questions

- **The PM pushes for a shorter commitment?** Write down the risks, propose cutting scope; never silently cut tests.
- **What makes the answer stand out?** Owning your part in the bad estimate instead of blaming others.
- **Trap:** "Adding people finishes sooner." Adding people late usually slows things down (Brooks's law).

::::deep[Brooks's law and why late additions slow things down]
Brooks's law: adding people to a late software project makes it later. Newcomers need onboarding, existing members spend time helping, and communication channels grow as n(n−1)/2. Adding people helps only when the work splits into independent parts and the newcomers already know the codebase.
::::
