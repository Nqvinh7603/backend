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

The default scheduler has 1 thread, so one slow job delays all the others. Exceptions are only logged, missed runs are not caught up, and without `zone` the job follows the machine's clock.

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

## 1. Raising `pool.size` so a slow job stops blocking others

Job A exports a report in 5 minutes, job B scans orders every minute. If A starts at 9:00, B gets no thread until 9:05. Set `spring.task.scheduling.pool.size=5` and they stop waiting for each other.

`spring.threads.virtual.enabled=true` also works, but behavior then depends on the schedule type. Each `cron` or `fixedRate` run gets its own virtual thread, so a long job can overlap itself. `fixedDelay` jobs still share one thread, and `pool.size` no longer applies.

## 2. Catching up missed days with state in the DB

`@Scheduled` keeps its schedule in memory. If the app is being deployed at 2 a.m., that run is gone. An important job should ask the DB which day it last processed:

```java
@Scheduled(cron = "0 0 2 * * *", zone = "Asia/Ho_Chi_Minh")
void reconcile() {
    LocalDate last = repo.lastProcessedDate();
    for (LocalDate d = last.plusDays(1); d.isBefore(today()); d = d.plusDays(1)) process(d);
}   // miss a night and the next night catches up
```

## 3. Exceptions that stay in the log, cron in the wrong timezone

When a job throws, Spring logs it and waits for the next run, and nobody is told. Keep a metric for the last successful run and alert when it gets too old.

On a UTC server without `zone`, a 2 a.m. cron fires at 9 a.m. in Vietnam. In zones with daylight saving, a 2:30 job may also be skipped or run twice, so it has to be idempotent.

## Follow-up questions

- **What about several instances?** Each instance runs the job once; you need ShedLock or a Quartz cluster.
- **When do you drop `@Scheduled`?** When you need dynamic schedules, catch-up or run history; use Quartz or JobRunr.
- **Trap:** Many people assume each `@Scheduled` has its own thread, so when a job runs late they go looking for a mistake in the cron expression.
