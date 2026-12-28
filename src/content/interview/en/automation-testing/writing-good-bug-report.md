---
title: "What does a good bug report need? How do you make it reproducible for devs right away?"
level: mid
access: pro
order: 150
subtopic: manual-basics
tags: [bug-report, manual-testing, jira]
related: [bug-life-cycle-severity-priority, sql-for-testers-verify-data]
quiz:
  question: "Which bug report helps a dev reproduce the bug fastest?"
  options:
    - "Checkout page is broken, fix urgently"
    - "Steps, test data, expected and actual result, environment, screenshots and logs"
    - "A screenshot of the error, no description needed"
    - "A 10-minute video of the whole test session"
  answer: 1
  why: "The dev needs to retrace the tester's exact path: steps, data, environment, and the gap between expected and actual. Screenshots and logs are evidence. Without them, the bug comes back as 'cannot reproduce'."
  wrong:
    - "With no steps, data or environment, the dev has to ask back or guess. Urgency does not help reproduce."
    - "A screenshot shows only the end result, not what was done or with which data to get there."
    - "The dev must watch 10 minutes to find a few seconds of bug, and still lacks the data and environment."
---

## Short answer

A good bug report is one that somebody else can follow and hit the same bug without asking you anything.

| Part | Example |
|---|---|
| Title | Applying code SAVE10 twice takes 20% off the order |
| Environment | staging, build 2.14.0, Chrome 131 |
| Steps | 1. Add shirt size M ... 3. Click Apply twice |
| Expected / Actual | 10% off / 20% off |
| Evidence | screenshot, request ID, order ORD-981 |

**3 points to say:**

1. One bug per report.
2. The title states the symptom and the condition.
3. Include the request ID so devs can find logs.

## 1. Write a clear title and steps to reproduce

The dev opens a ticket titled "Cart bug", adds an item to the cart, applies a code once, sees the right total and closes it. The bug is still there, because the ticket never said to click Apply twice.

Retitle it "Applying SAVE10 twice takes 20% off (orders over 500k)" and the dev knows what size of order to use and what to click. The body carries all the parts in the table above. The request ID leads the dev to the log lines for that exact click, so they don't have to search by time.

## 2. Check the bug again before sending the report

- Repeat it from the start at least once and note the frequency, for example 3/5 times.
- Search for an existing report of the same bug.
- Narrow the conditions: another browser, another account, an order under 500k.

Narrowing takes the longest, but knowing "only on Safari" saves the dev a lot of guessing. If you've tried for a while and can't pin it down, send it anyway and list what you tried.

## Follow-up questions

- **Bug happens only sometimes?** Note the frequency, time and request ID so devs can match the logs.
- **Should you write your guess at the cause?** Yes, on a separate "notes" line, not mixed into the actual result.
- **Trap:** Putting three defects in one ticket to keep things tidy. The dev fixes two, the ticket can't be closed, and the third is easily forgotten.
