---
title: "When should you automate tests and when should you keep them manual, and how do you calculate the benefit of automation?"
level: senior
access: pro
order: 640
subtopic: strategy
tags: [test-automation, manual-testing, roi, test-strategy]
posts: [lo-trinh-automation-test-java]
related: [rest-assured-api-vs-ui-tests, smoke-sanity-regression-testing, exploratory-testing-sessions]
quiz:
  question: "Which test case should be automated first?"
  options:
    - "The checkout flow rerun on every build, with a stable UI"
    - "A new screen whose design changes every week"
    - "Judging whether colors and layout look good"
    - "A script run only once during a data migration"
  answer: 0
  why: "Automation pays off when a case runs many times, is stable and has a clear pass/fail. A changing UI breaks tests constantly; aesthetics need humans; for a one-off task, writing a script costs more than doing it by hand."
  wrong:
    - "With the design changing weekly the tests break weekly, and upkeep costs more than it saves."
    - "Looking good is a subjective call; there is no clear pass or fail for a machine to check."
    - "A single run leaves no repeat runs to pay back the cost of writing the script."
---

## Short answer

Automate cases that are **repeated often, stable and clearly pass/fail**. Keep **manual** for what needs humans: exploration, experience, features still changing.

| Automated | Manual |
|---|---|
| Regression, smoke | Exploratory |
| Many data sets | Experience, aesthetics |
| Checks via API | Features still changing |
| Runs every build | One-off tasks |

**3 points to say:**

1. Automate what is repeated and stable.
2. Cost includes maintenance, not just writing.
3. Manual is still needed for exploration.

## 1. Calculating the benefit

Like buying a dishwasher: worth it if you wash daily, wasted if you cook once a month.

Benefit ≈ (manual time × number of runs) − (writing + maintenance time). A 20-minute regression case run daily pays off within weeks. A case that breaks on every UI change may never pay off.

## 2. Order of work

- Automated smoke on every deploy.
- Business logic via API.
- A few of the most important UI flows.
- The rest: manual by risk, automated gradually once stable.

## Follow-up questions

- **A "100% automated" goal?** Unrealistic; measure feedback time and escaped bugs, not percentages.
- **Who maintains automated tests?** The whole team; a red test blocks the merge, so whoever changed the code fixes it.
- **Trap:** automating a bad manual process. Automating a messy process only produces messy results faster.
