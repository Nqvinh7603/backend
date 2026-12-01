---
title: "What are the common @Scheduled pitfalls: slow jobs delaying others, exceptions, missed runs and timezones?"
level: mid
access: pro
order: 530
subtopic: jobs-ops
tags: [scheduling, thread-pool, timezone]
posts: [cron-job]
related: [spring-scheduled-cron-fixedrate-fixeddelay, distributed-scheduled-jobs-quartz-shedlock, micrometer-metrics-cardinality-alerting]
quiz:
  question: "Spring Boot with default settings has job A (runs 5 minutes) and job B (every minute). While A is running, what happens to B?"
  options:
    - "B runs in parallel on another thread as usual"
    - "B has to wait, because the default scheduler has only 1 thread"
    - "B is cancelled for good and never runs again"
    - "B still runs, and A is paused to free the thread"
  answer: 1
  why: "`spring.task.scheduling.pool.size` defaults to 1, so a slow job blocks every other job. Raise the pool size or enable virtual threads so jobs do not wait on each other."
---

## Short answer

Spring Boot's default scheduler has **1 thread**: one slow job delays every other job. Exceptions are **logged and ignored**, missed runs are **never caught up**, and cron without a `zone` gets hit by **DST**.

```mermaid
flowchart TD
  S["Default scheduler<br/>1 thread"] --> A["Job A runs slow"]
  A -->|"holds the only thread"| B["Job B is delayed"]
  S -->|"pool.size = 5<br/>or virtual threads"| F["Jobs run in parallel"]
```

**3 points to say:**

1. **1 thread** by default: raise **`spring.task.scheduling.pool.size`** or enable virtual threads (Java 21+).
2. Exceptions are swallowed: add logs, metrics, an **`ErrorHandler`**; Spring **doesn't catch up**, so jobs must be **state-driven**.
3. Set **`zone`**, watch out for **DST** (a run skipped or run twice), keep jobs **idempotent**.

## 1. A slow job delays the others: how do you fix it?

- Grow the pool: `spring.task.scheduling.pool.size=5`.
- Or have heavy jobs hand work to their own executor (`@Async`, `TaskExecutor`); the scheduler thread only kicks it off.
- With `spring.threads.virtual.enabled=true` (Java 21+), Boot uses a scheduler that creates a **virtual thread** per run.

## 2. How do you handle exceptions?

Don't let a job die silently:

- try/catch with logging and an **error metric**;
- or configure an `ErrorHandler` on the scheduler;
- track each job's `duration` and `last_success`.

## 3. What if a run is missed?

`@Scheduled` lives only in memory; a missed run is gone. Important jobs (end-of-day reconciliation) should be **state-based** rather than time-based:

```java
@Scheduled(cron = "0 0 2 * * *", zone = "Asia/Ho_Chi_Minh")
void reconcile() {
    LocalDate last = repo.lastProcessedDate();         // stored in the DB
    for (LocalDate d = last.plusDays(1); d.isBefore(today()); d = d.plusDays(1)) process(d);
}   // miss one night and the next night catches up
```

## 4. What do timezones and DST cause?

Where DST applies, `0 30 2 * * *` **doesn't run** on spring-forward day (2:30 doesn't exist) or **runs twice** on fall-back day. Vietnam has no DST, but systems serving customers abroad do.

- Set `zone` explicitly.
- Avoid schedules between 1 and 3 a.m. in DST regions.
- Make jobs **idempotent** (safe to rerun).

## Follow-up questions

- **Do two different jobs run in parallel?** Only when the pool is larger than 1.
- **A long job killed halfway?** It needs checkpoints so it can resume.
- **When do you drop `@Scheduled`?** When you need user-defined schedules, catch-up, run history, retries, or load-balanced multi-node runs: Quartz (JDBC job store, clustering), JobRunr, db-scheduler, or a Kubernetes CronJob for standalone batches.
- **Trap:** "Each `@Scheduled` method gets its own thread." By default they all share one.
