---
title: "Cron jobs: cron expressions and @Scheduled in Spring Boot"
description: "How Unix, Spring and Quartz cron syntax differ, fixedRate vs fixedDelay, and the traps in @Scheduled: one shared thread, swallowed exceptions, no catch-up, multiple instances with ShedLock, time zones and DST."
date: 2026-11-17
area: spring
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [cron-expression, scheduled, shedlock, quartz, idempotency]
---

> **Cron jobs** series: **1. Cron expressions and @Scheduled** · [2. Deleting old data safely](/en/posts/xoa-du-lieu-cu-an-toan)

:::summary
```mermaid
sequenceDiagram
  participant A as Pod A
  participant B as Pod B
  participant L as shedlock table
  A->>L: UPDATE ... WHERE lock_until has passed
  L-->>A: 1 row: lock taken, run the job
  B->>L: same UPDATE
  L-->>B: 0 rows: skip
```

- Three cron dialects: Unix 5 fields, Spring 6 (with seconds, **no year**), Quartz 6-7 with **1 = Sunday**.
- `fixedRate` measures between starts, `fixedDelay` from the end of the previous run; by default neither **overlaps**.
- By default every `@Scheduled` shares **one thread**; exceptions are logged and swallowed; missed slots are **lost**, not caught up.
- 3 pods run the job 3 times: use ShedLock (or a Kubernetes CronJob) and still keep the job **idempotent**.
- Always set `zone`; with DST, a 02:30 job can be skipped or run twice.

**Read on if:** you're about to write a cleanup, email or reconciliation job in a multi-pod Spring Boot service.
:::

::::sheet
### What a cron job is
A **cron job** is a task that runs **on a schedule** or at a set time: cleaning old data, morning emails, end-of-day reconciliation. The name comes from Unix's `cron` daemon.

- Hard-delete rows `INACTIVE` for over X months
- Send a report at 7 a.m. Monday to Friday
- Delete expired refresh tokens every night

### Three cron dialects
There is no single cron standard, so expressions **don't copy** between systems. Use **day names** (`MON`, `FRI`), not numbers.

| | Unix | Spring | Quartz |
| --- | --- | --- | --- |
| Fields | 5 | 6, with seconds | 6–7, with year |
| Numeric weekday | 0–7, 0 = Sun | 0–7, 1 = MON | 1–7, 1 = Sun |
| Day + weekday | OR | AND | Not allowed |

### Scheduling with @Scheduled
Enable `@EnableScheduling` and put `@Scheduled` on a no-arg `void` method. **`fixedRate`** measures between starts, **`fixedDelay`** from the end of the previous run.

```java
@Scheduled(fixedRate = 60_000)
void refreshRates() { ... }

@Scheduled(cron = "0 0 7 * * MON-FRI",
           zone = "Asia/Ho_Chi_Minh")
void sendDailySummary() { ... }
```

### Running on several pods
`@Scheduled` knows nothing about clusters: 3 pods run the job 3 times. **ShedLock** uses a DB row as a lock; whichever pod grabs it runs the job.

```mermaid
sequenceDiagram
  participant A as Pod A
  participant B as Pod B
  participant L as shedlock table
  A->>L: UPDATE lock_until, if lock expired
  L-->>A: 1 row: run the job
  B->>L: same UPDATE
  L-->>B: 0 rows: skip
```

### Default traps of @Scheduled
`@Scheduled` is simple but **keeps no state**. You handle threads, error monitoring, idempotency and time zones yourself.

- All jobs share **one thread**: raise `pool.size`
- Exceptions are logged and swallowed: add metrics, alerts
- Missed runs are lost, never caught up
- DST: a 02:30 job is skipped or runs twice

### Remember
- `5L` is Friday in Spring, Thursday in Quartz.
- Always set `zone`; don't rely on the JVM time zone.
- `lockAtMostFor` must exceed the real run time.
- Delete by condition, not by a precomputed id list.
### Interview points
- `fixedRate` vs `fixedDelay`? → fixedRate from start, fixedDelay from end.
- Job runs on every pod? → ShedLock, Quartz cluster or Kubernetes CronJob.
- With a lock, still need idempotency? → Yes: locks expire, retries, manual runs.
### Common mistakes
- Pasting a 6-field Spring expression into crontab.guru.
- A heavy job hogs the only thread; the per-minute job waits 40 minutes.
- Enabling virtual threads and assuming `fixedRate` still never overlaps.
::::

## 1. The problem

A summary email job `@Scheduled(cron = "0 0 7 * * *")` works fine on a dev machine. In production on 3 pods, customers get the email **three times**, at 14:00 instead of 7:00 because the container runs in UTC. The same week, a 40-minute cleanup job makes the every-minute OTP expiry job wait 40 minutes.

## 2. Key idea

A **cron job** runs periodically or at a set time. `@Scheduled` keeps no state and knows nothing about clusters: threads, errors, duplicate runs and time zones are your job.

| | Unix crontab / Kubernetes CronJob | Spring | Quartz |
| --- | --- | --- | --- |
| Fields | 5 | 6, seconds first | 6 or 7, year last |
| Numeric weekday | 0-7 (0, 7 = Sun) | 0-7, 1 = MON | **1-7, 1 = Sun** |
| Both day-of-month and weekday | OR | AND | not allowed |

Use weekday **names** (`MON`, `FRI`): `5L` in Spring is the last Friday of the month, in Quartz the last **Thursday**. Spring example: `0 0/5 * * * *` is every 5 minutes.

### 2.1 How do you prevent duplicate runs across pods?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| **ShedLock** | most jobs: one pod runs, the others skip | you need catch-up runs or work split across workers |
| Kubernetes CronJob, `concurrencyPolicy: Forbid` | you run on Kubernetes and want it separate from the app | you don't run on Kubernetes |
| Quartz cluster | you need misfire policies, a real distributed scheduler | simple jobs: too heavy |
| A queue (Kafka, a job table) | many small units with per-unit retries | a single task per day |

Locks can still expire, and there are retries and manual runs, so jobs must be **idempotent**: delete by condition (`updated_at < cutoff`), write results by a natural key with UNIQUE, store a "sent" record.

## 3. In Java

```java
@Component
class ReportJobs {
    @Scheduled(cron = "0 0 7 * * *", zone = "Asia/Ho_Chi_Minh")   // no zone: 7:00 UTC = 14:00 in Vietnam
    @SchedulerLock(name = "dailySummary", lockAtMostFor = "PT30M", lockAtLeastFor = "PT1M")
    void dailySummary() {
        try {
            summaries.sendForDate(LocalDate.now(clock));   // skips users with a "sent" record
        } catch (Exception e) {
            log.error("dailySummary failed", e);           // Spring's default logs and swallows
            meter.counter("job.failed", "job", "dailySummary").increment();
        }
    }
}
// application.yml
// spring.task.scheduling.pool.size: 4      (default is 1 thread for every job)
```

`lockAtMostFor` must be **longer** than the real run time, or another pod runs in parallel. Other languages: Go typically uses `robfig/cron` with a DB lock; Node.js has `node-cron`, with the same multi-instance trap.

::::deep[fixedRate, fixedDelay, catch-up and daylight saving]
- `fixedRate = 60_000`: every 60 s from the **start** of the previous run. `fixedDelay`: 60 s after the previous run **ends**.
- With the default scheduler, `fixedRate` runs late rather than overlapping; `cron` skips missed slots. Adding `@Async` or enabling virtual threads (`spring.threads.virtual.enabled=true`) makes `fixedRate` and `cron` **able to overlap**.
- No catch-up: if the app is deploying at 00:00, that run is lost. Fix: run often (hourly) with a data-based condition ("no report for yesterday yet").
- DST: in zones with daylight saving, 02:30 doesn't exist on one day and happens twice on another. Schedule outside 01:00–03:00, or run in UTC.
- Heavy jobs belong on a separate bounded executor; the scheduler only "keeps time". Use `-` as the expression to disable a job via config.
::::

## 4. Working with AI

**Hand to AI:** translating a business schedule into a cron expression in the right dialect, generating a test that prints the next 10 runs with `CronExpression.next()`, configuring ShedLock.

**Check yourself in AI-written code:**

- [ ] The expression is the right dialect (Spring, 6 fields), with weekday names rather than numbers.
- [ ] Every `cron` has a `zone`.
- [ ] With multiple instances there's ShedLock or equivalent; `lockAtMostFor` exceeds the real run time.
- [ ] The job is idempotent: two runs for the same slot don't send or write twice.
- [ ] There's a metric or alert when the job fails or doesn't run (last successful run time).

## 5. Exercises

### Exercise 1: Review an AI-written reconciliation job

The AI wrote the job below and says "runs at 1 a.m. daily, safe when scaling". The service runs 4 pods in UTC containers. Find the bugs and fix them.

```java
@Scheduled(cron = "0 1 * * *")
void reconcile() {
    List<Long> ids = payments.findUnreconciledIdsOfYesterday();
    for (Long id : ids) ledger.insert(new Entry(id, LocalDate.now().minusDays(1)));
}
```

::::deep[Solution 1]
- **Wrong dialect**: 5 fields is Unix; Spring needs 6, so the app won't start. Correct: `0 0 1 * * *`.
- **No `zone`**: 1 a.m. UTC is 8 a.m. in Vietnam; "yesterday" is computed in UTC too.
- **4 pods run it 4 times**: every payment lands in the ledger 4 times. Add ShedLock.
- **Not idempotent**: add UNIQUE `(payment_id)` on `ledger` and upsert, so retries or manual runs don't duplicate.
- Also: inject a `Clock` instead of `LocalDate.now()`; a slot missed during deploy is lost, so check "has day X been reconciled" on the next run.
::::

### Exercise 2: Choose how to run a job on Kubernetes

A report export job runs 2 hours nightly and needs 3 GB of RAM. The web service runs 6 pods of 1 GB each. The AI proposes `@Scheduled` + ShedLock inside the web service. Choose between that and a Kubernetes CronJob, and explain.

::::deep[Solution 2]
Pick the **Kubernetes CronJob**: the job needs 3 GB and web pods have 1 GB, so running it there means OOMKilled pods or slowed real requests. A CronJob gets its own resources, `concurrencyPolicy: Forbid` against duplicates, `backoffLimit` for retries, and isn't lost when the web service deploys.

Keep `@Scheduled` + ShedLock for light jobs of seconds to minutes that share the service's code and config.
::::

## Summary

- Unix 5 fields, Spring 6, Quartz 6-7 with 1 = Sunday; use weekday names.
- One thread for all jobs by default; exceptions are swallowed; missed slots aren't caught up.
- Multiple pods run the job multiple times: ShedLock or a Kubernetes CronJob.
- Jobs must be idempotent, even with a lock.
- Always set `zone`; avoid the DST hours.

Further reading: [Deleting old data safely](/en/posts/xoa-du-lieu-cu-an-toan).

## Useful phrases for interviews

- "Spring's cron has six fields starting with seconds, and unlike Quartz it has no year field."
- "I always use weekday names instead of numbers, because Quartz counts Sunday as one."
- "By default every scheduled method shares a single thread, so one slow job can starve the rest."
- "With multiple replicas, I put a ShedLock on the job and still make it idempotent."
- "Spring's scheduler doesn't catch up on missed runs, so I prefer jobs that run often with a data-driven condition."
- "I set the zone explicitly, because containers usually run in UTC."
- "`fixedRate` is measured from the start of each run and `fixedDelay` from the end, and with the default scheduler neither one overlaps."
- "I unit test the cron expression itself with `CronExpression.next` instead of waiting for the clock."
