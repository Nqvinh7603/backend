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
  question: "The PM demands a firm completion date while the work still has many unknowns. Which answer does the page recommend?"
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

Don't promise a firm date, and don't refuse either: give **a range with confidence and assumptions**, propose **cutting scope or moving the date**. If wrong, **say so early**.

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

## 1. How do you answer the PM?

Like a weather forecast: "80% chance of rain this afternoon" is more useful than "it will definitely rain at 3".

Sample line: "With the current scope I'm **85% confident we finish in 5–7 weeks**, assuming the payment API is stable and requirements don't change. If 15 March is a must, I suggest leaving reports out of the first release."

## 2. What if the date is fixed?

Ask: **is the date fixed or the scope fixed?** You can't fix both while unknowns remain.
- Fixed date: rank features by priority and cut from the bottom.
- More people only help if the work splits and newcomers don't need much ramp-up.

## 3. What if the estimate was badly wrong?

- **Raise it immediately** when you see the drift, not at the deadline: "We've used 60% of the time and done 30% of the work."
- Give the **cause** (the partner API differs from its docs) and **options** (cut, delay, add people).
- Afterwards, learn from it: record estimates against actuals to get closer next time.

## Follow-up questions

- **The PM still insists on a date?** Give the high-confidence date (the end of the range) and write the assumptions down.
- **Does raising it early make you look weak?** The opposite; raising it late is what loses trust.
- **Trap:** giving a date to reassure the PM and then quietly slipping, or doubling your estimate without stating assumptions.
