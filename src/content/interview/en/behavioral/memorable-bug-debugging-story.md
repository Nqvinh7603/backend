---
title: "Tell me about the most memorable bug you have debugged. How did you approach it?"
level: mid
access: pro
order: 220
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
---

## Short answer

The interviewer grades **how you reason**, not how dramatic the bug was. Pick a **hard-to-reproduce** bug and tell it with **STAR**: impact with numbers → how you **narrowed it down** with data and experiments → **root cause** → the fix and **how you stopped it coming back**.

```mermaid
flowchart TD
  S["Stabilize the system"] --> D["Gather facts"]
  D --> R["Reproduce"]
  R --> N["Narrow down by experiment"]
  N --> F["Fix root cause + repro test"]
  F --> G["Alerts, guards against recurrence"]
```

**3 points to say:**

1. Pick a **hard-to-reproduce** bug (race, leak, multi-instance, time zones) where **you made the decisions**.
2. Tell it with **STAR**, with **numbers** for impact at the start and results at the end.
3. End with **preventing recurrence**: a reproducing test, a constraint, an alert.

## 1. Which bug should you pick?

- **Good**: a race condition, a memory or connection leak, a bug that only shows with several instances, a time zone bug, a cache serving stale data.
- **Bad**: a typo, a NullPointerException the stack trace pointed at, a bug someone else found.
- The bug must have **points where you made decisions**: which hypothesis, which tool, which fix.

## 2. What steps belong in "the approach"?

1. **Stabilise first**: roll back, switch off a feature flag, add resources temporarily.
2. **Collect facts**: logs by traceId, metrics around the failure, recent changes (deploys, config, data).
3. **Reproduce**: locally or on staging, with a test, with simulated load.
4. **Narrow down with experiments**: rule out half the possibilities each time (`git bisect`, disabling components one by one).
5. **Fix the root cause** with a **reproducing test**; add an alert or a guard so the next occurrence is caught early.

## 3. Sample answer

> "Our payment service occasionally charged twice, about 3 orders a day out of 200 thousand. Logs showed two requests with the same `orderId` 40 ms apart, from two pods. I suspected client retries on timeout. I rebuilt it on staging by setting the gateway timeout to 1 second and slowing the DB down: it reproduced within 10 minutes. The code checked 'already paid?' and then wrote, and both pods saw 'not yet'. I added a unique constraint on `idempotency_key` and turned the duplicate error into returning the earlier result, with a test firing requests in parallel. Double charges went to 0, and I added an alert counting duplicate-key hits so we notice clients retrying abnormally."

## Follow-up questions

- **What if you could not reproduce it?** Add targeted logs or metrics around the hypothesis, deploy, wait for the next occurrence; say that you did so.
- **What would you do differently?** A real lesson: idempotency should have been in the design, the DB metrics should have been read earlier.
- **Trap:** "I fixed it in 5 minutes." The listener concludes the bug was easy or you guessed; they need to see the elimination process.

::::deep[Tools worth naming in the story (accurate for Java/Spring)]
- **Logs and traces**: search by traceId in Kibana/Loki, look at slow spans in Tempo/Jaeger.
- **JVM**: `jcmd <pid> Thread.print` when it hangs, `jcmd <pid> GC.heap_dump` when you suspect a leak, Java Flight Recorder (`jcmd <pid> JFR.start duration=60s`) when CPU is high.
- **Database**: `EXPLAIN ANALYZE`, `pg_stat_activity` (transactions stuck `idle in transaction`), `SHOW ENGINE INNODB STATUS` (latest deadlock).
- **Git**: `git bisect start; git bisect bad; git bisect good v1.4.0` to find the commit that broke it; `git bisect run ./test.sh` to automate.
- **Reproducing races**: a test with many threads released together by a `CountDownLatch`, repeated hundreds of times; Testcontainers for a real DB instead of H2.

Naming concrete tools shows you actually did the work, but only name what you can handle when asked to go deeper.
::::
