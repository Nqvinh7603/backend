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

Automate cases that run often, stay stable and have a clear pass or fail. Keep manual testing for work that needs a person's eyes and judgment.

| Automated | Manual |
|---|---|
| Regression, smoke | Exploratory |
| Many data sets | Experience, aesthetics |
| Checks via API | Features still changing |
| Runs every build | One-off tasks |

**3 points to say:**

1. Automate what is repeated and stable.
2. Cost is writing plus maintenance.
3. Manual is still needed for exploration.

## 1. Calculate how many runs automation needs to break even

Suppose the checkout case takes 20 minutes by hand, the script takes 6 hours to write, and maintenance works out to 2 minutes per run. Each automated run saves 18 minutes, and 360 minutes of writing divided by 18 is 20 runs. Run it every working day and you break even in about a month.

The general formula: benefit ≈ (manual time × number of runs) − (writing + maintenance time). Put in your own team's numbers.

## 2. Don't automate while the UI is still changing

Take the same 20-minute case, run 5 times a week, saving 100 minutes. If you spend 2 hours every week repairing the test because buttons moved, you lose 20 minutes a week before counting the time to write it. Do it by hand and think again when the UI settles.

## 3. What to automate first when starting from scratch

1. Smoke, run after every deploy.
2. Business logic, checked through the API.
3. A few of the most important UI flows.
4. The rest by hand according to risk, automated as it settles.

## Follow-up questions

- **A "100% automated" goal?** Unrealistic; measure feedback time and escaped bugs instead of a percentage.
- **Who maintains automated tests?** The whole team; a red test blocks the merge, so whoever changed the code fixes it.
- **Trap:** Scripting a messy set of manual cases as it stands. The duplicates and the cases with no clear expected result are still there, and now they need maintenance too.
