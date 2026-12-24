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
  question: "Asked about the most memorable bug you debugged, which story scores best per the page?"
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

The interviewer scores **how you reason**, not how exotic the bug was. Pick a **hard-to-reproduce** bug and tell it with **STAR**: impact with numbers, **narrowing down** with evidence, the **root cause**, the fix, and **preventing recurrence**.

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

## 1. What is STAR?

Like presenting a medical case: symptoms, which tests, how it was diagnosed, the treatment and how relapse is prevented.
- **S**ituation, **T**ask (your responsibility), **A**ction (what you did), **R**esult (with numbers).

## 2. A sample story?

- **S**: about 0.5% of orders were charged twice, only at peak hours.
- **T**: I owned the payment flow and had to stop the losses and find the cause.
- **A**: turned off automatic retries to stabilise first. Logs showed two requests with the same `orderId` 30 ms apart. Reproduced with a concurrent test: it happened when the payment gateway exceeded the timeout and the client resent. Root cause: no idempotency key.
- **R**: added an idempotency key + unique constraint; duplicates dropped to 0; added a concurrency test and an alert on duplicate transactions.

## 3. Where do you score?

- Each step is based on **evidence**, not guessing.
- **Stabilise first**, fix second.
- Fix the **root**, not just the symptom, and add something that **stops it recurring**.

## Follow-up questions

- **What would you do differently?** Be honest: e.g. we should have had a duplicate-transaction metric from the start.
- **A bug someone else caused?** Tell it without blame, focused on the system.
- **Trap:** narrating every line of code you tried, with no numbers, root cause or lesson.
