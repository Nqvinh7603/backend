---
title: "Tell me about the most memorable bug you have debugged. How did you approach it?"
level: mid
access: pro
order: 260
subtopic: project-stories
tags: [debugging, behavioral, star]
posts: [loi-thuong-gap-spring-boot-va-cach-debug, transaction-gay-hai-va-cach-tim]
related: [incident-response-first-15-minutes, blameless-postmortem-action-items, ramp-up-on-existing-codebase]
quiz:
  question: "Asked about the most memorable bug you debugged, which story scores best?"
  options:
    - "The wildest bug, told line by line through everything you tried"
    - "A bug someone else caused, stressing how fast you fixed it"
    - "A hard-to-reproduce bug, told in STAR with numbers and how you prevented recurrence"
    - "A simple bug fixed in 5 minutes to show you are fast"
  answer: 2
  why: "Interviewers grade your reasoning: narrowing down with evidence, finding the root cause, then preventing recurrence, with numbers. How wild the bug was or how fast you fixed it shows none of that."
  wrong:
    - "Going line by line loses the listener in detail and hides how you narrowed down the cause."
    - "Stressing someone else's mistake sounds like blame, and a fast fix does not show how you reason."
    - "A 5-minute bug has nothing to investigate, so it does not show how you debug hard problems."
---

## Short answer

Pick a bug that was hard to reproduce and tell it with STAR: impact in numbers, how you narrowed it down, the root cause, the fix. They are scoring how you reason.

```mermaid
flowchart TD
  S["Stabilize the system"] --> D["Gather facts"]
  D --> R["Reproduce"]
  R --> N["Narrow down by experiment"]
  N --> F["Fix root cause + repro test"]
  F --> G["Alerts, guards against recurrence"]
```

**3 points to say:**

1. STAR, with numbers.
2. Narrow down by experiment.
3. End with preventing recurrence.

## 1. A sample answer: orders charged twice

A sample that follows STAR (situation, task, action, result):

> About 0.5% of orders were charged twice, only at peak hours. I owned the payment flow, so I had to stop the losses first, by turning off automatic retries. The logs showed two requests with the same `orderId` for every bad order, the second arriving just as the first timed out. I wrote a test with a fake payment gateway that answered slower than the timeout, and there it was: the client assumed a failure and resent, and with no idempotency key the server charged again. With a key and a unique constraint in place, duplicates dropped to 0.

## 2. Narrow down the cause with logs and tests

The interviewer listens hardest to the middle. A bug that only shows under load hints at slowness. The logs narrow it to requests that were resent. The fake gateway confirms it, because the bug appears with the delay on and goes away with it off.

Each step has a fact that leads to the next. If this part of your story is "I tried many things and it went away", choose another bug.

## 3. Prevent recurrence with a test and an alert

Turn retries back on, now safe because of the key. Keep the reproducing test in the suite, so CI goes red if someone drops the key. Add an alert for any `orderId` with two charges.

## Follow-up questions

- **What would you do differently?** Be honest: e.g. we should have had a duplicate-transaction metric from the start.
- **A bug someone else caused?** Tell it without blame, focused on the system.
- **Trap:** Going through every line of code you tried uses up five minutes, and the listener still doesn't know the root cause.
