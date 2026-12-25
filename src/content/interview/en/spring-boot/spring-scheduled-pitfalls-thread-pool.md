---
title: "What are the common @Scheduled pitfalls: slow jobs delaying others, exceptions, missed runs and timezones?"
level: mid
access: pro_only
order: 530
subtopic: jobs-ops
tier: extended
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
  why: "`spring.task.scheduling.pool.size` defaults to 1, so a slow job blocks every other job. Raise the pool size so jobs do not wait on each other; virtual threads also work, except that `fixedDelay` jobs still share one thread."
  wrong:
    - "Running in parallel needs a pool with more than 1 thread. `spring.task.scheduling.pool.size` defaults to 1."
    - "B is only delayed, not cancelled: once A finishes and the thread is free, B runs again on schedule."
    - "Spring does not pause a running job. The single thread runs A to the end before it picks up B."
---

## Short answer

The default scheduler has only **1 thread**: one slow job blocks all others. Exceptions are **logged and dropped**, missed runs are **not caught up**, and no `zone` means daylight-saving surprises.

```mermaid
flowchart TD
  S["Default scheduler<br/>1 thread"] --> A["Job A runs slow"]
  A -->|"holds the only thread"| B["Job B is delayed"]
  S -->|"pool.size = 5<br/>or virtual threads"| F["Jobs run in parallel"]
```


**3 points to say:**

1. 1 thread by default; raise the pool size.
2. Missed runs are not caught up.
3. Set `zone`, keep jobs idempotent.

## 1. A slow job delays others, how to fix?

Like one employee doing every task: while on a 5-minute report, the 1-minute task waits.

- Raise the pool: `spring.task.scheduling.pool.size=5`.
- Or hand heavy work to a separate executor (`@Async`).
- Enable `spring.threads.virtual.enabled=true`: each `cron` or `fixedRate` run gets a virtual thread, so a job can **overlap itself**. `fixedDelay` jobs **still share one thread**, and `pool.size` no longer applies.

## 2. What if a run is missed?

`@Scheduled` lives only in memory; a miss is gone. Important jobs should be **state-based**, with state stored in the DB:

```java
@Scheduled(cron = "0 0 2 * * *", zone = "Asia/Ho_Chi_Minh")
void reconcile() {
    LocalDate last = repo.lastProcessedDate();
    for (LocalDate d = last.plusDays(1); d.isBefore(today()); d = d.plusDays(1)) process(d);
}   // miss a night and the next night catches up
```

## 3. What do exceptions and clock changes cause?

- **Exceptions** get swallowed: add logs, an error metric, track the last successful run.
- **Daylight saving** (foreign customers): a 2:30 a.m. job may skip or run twice; set `zone`, keep the job **idempotent**.

## Follow-up questions

- **Several instances?** Each instance runs it once; you need ShedLock or a Quartz cluster.
- **When to drop `@Scheduled`?** Dynamic schedules, catch-up, run history: use Quartz, JobRunr.
- **Trap:** "Each `@Scheduled` gets its own thread." By default they all share one.
