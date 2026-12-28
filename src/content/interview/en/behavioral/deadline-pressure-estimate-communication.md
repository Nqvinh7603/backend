---
title: "A PM wants a firm deadline, or your estimate turned out badly wrong. How do you handle it?"
level: senior
access: pro
order: 530
subtopic: estimation
tags: [estimation, stakeholder, trade-off]
posts: [uoc-luong-va-chia-viec]
related: [estimating-feature-work, handling-technical-disagreement]
quiz:
  question: "The PM demands a firm completion date while the work still has many unknowns. What is the best answer?"
  options:
    - "Give a specific date to reassure the PM, explain later if late"
    - "Give a range with confidence and assumptions, like 85% done in 5–7 weeks"
    - "Refuse to estimate until all unknowns are gone"
    - "Double your own estimate and report a single date"
  answer: 1
  why: "A range with confidence and assumptions gives the PM real information to decide. A firm number without a basis is an empty promise; refusing helps nobody plan."
  wrong:
    - "That is a promise with no basis. When it slips, the PM has already committed to others and you lose credibility."
    - "The PM still has to plan now. Unknowns rarely vanish, so refusing just pushes the risk onto them."
    - "Doubling is still a guess with no stated assumptions or confidence, so the PM cannot see where the risk is."
---

## Short answer

Give a range with your confidence and assumptions, then offer to cut scope or move the date. When you see the work drifting, say so that day.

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

1. Give a range, not a date.
2. Fixed date: cut scope.
3. Running late: say so early.

## 1. Give a range with a confidence level

The PM writes: "15 March, for sure?" Nobody on the team has called the payment API yet, so a yes would be an empty promise. Refusing to answer is no better, because the PM still has to plan today. You could reply:

> With the current scope I'm 85% confident we finish in 5–7 weeks, assuming the payment API is stable and requirements don't change. If 15 March is a must, I suggest leaving reports out of the first release.

## 2. If the date is fixed, cut scope

Ask which one truly can't change, the date or the scope. Holding both while there are unknowns ends in rushed work or a late release. If the date is fixed, rank the features and cut from the bottom. If it can move, keep the full scope and give the date as a range.

More people only help when the work splits and newcomers need little ramp-up.

## 3. Tell the PM as soon as work slips

If 60% of the time is gone and 30% of the work is done, the job will take twice the planned time. Tell the PM the day you see that number. Bring the cause, for example a partner API that behaves differently from its docs, and the ways out: cut something, move the date, or add people.

Once it's over, write the estimate next to the actual time so the next guess lands closer.

## Follow-up questions

- **The PM still insists on a date?** Give the end of the range and put the assumptions in writing.
- **Does raising it early make you look weak?** No. A PM who still has time to react trusts you more; late news is what loses trust.
- **Trap:** Quietly doubling your estimate feels safe, but the PM can't see where the risk is, and next time will halve whatever you say.
