---
title: "Cron jobs: cron expressions and @Scheduled in Spring Boot"
description: "A summary email set for 7 a.m. reaches customers three times at 2 p.m. Fix the mistakes one by one to understand Spring's cron expressions, time zones, running on several pods with ShedLock, and why one slow job makes the others wait."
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
All `@Scheduled` knows is when to ring. It doesn't know which time zone your customers live in, or that other pods are running the same job, and if a run is missed it won't mention it. Set `zone`, add a lock when there are several pods, and write the job so that running it twice gives the same result.
:::

::::sheet
### What a cron job is
A **cron job** is a task that runs on a schedule or at a set time. The name comes from Unix's `cron` daemon.

- Delete rows that have been `INACTIVE` for over X months
- Send a report at 7 a.m. Monday to Friday
- Delete expired refresh tokens every night

### Cron expressions in Unix, Spring and Quartz
Each system has its own cron syntax. Write day names (`MON`, `FRI`) instead of numbers.

| | Unix | Spring | Quartz |
| --- | --- | --- | --- |
| Fields | 5 | 6, with seconds | 6–7, with seconds |
| Numeric weekday | 0–7, 1 = Monday | 0–7, 1 = Monday | 1–7, 1 = Sunday |
| Day and weekday both set | Either one matches | Both must match | Not allowed |

### Scheduling with @Scheduled in Spring Boot
Add `@EnableScheduling` and put `@Scheduled` on a no-argument `void` method. `fixedRate` counts from the last start, `fixedDelay` from the last end.

```java
@Scheduled(fixedRate = 60_000)
void refreshRates() { ... }

@Scheduled(cron = "0 0 7 * * MON-FRI",
           zone = "Asia/Ho_Chi_Minh")
void sendDailySummary() { ... }
```

### ShedLock prevents duplicate runs on several pods
Each pod runs `@Scheduled` itself, so 3 pods run the job 3 times. **ShedLock** uses a database row as a lock, and only its holder runs the job.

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

### Default limits of @Scheduled
`@Scheduled` keeps no run history, so you must track failures yourself.

- All jobs share one thread, so raise `pool.size`
- Spring only logs a failed job, so add metrics and alerts
- Missed runs are not made up later
- A 02:30 job may be skipped or repeated when clocks change

### Remember
- `5L` is the month's last Friday in Spring, last Thursday in Quartz.
- Always set `zone`; don't rely on the JVM time zone.
- `lockAtMostFor` must be longer than the longest run.
- Delete by condition so a cleanup job can be rerun safely.
### Interview points
- How do `fixedRate` and `fixedDelay` differ? → `fixedRate` counts from the last start, `fixedDelay` from the last end.
- How do you avoid duplicate runs across pods? → Use ShedLock, a Quartz cluster or Kubernetes CronJob.
- Does a locked job still need to be idempotent? → Yes, because locks can expire.
### Common mistakes
- Checking a 6-field Spring expression on crontab.guru, which only knows 5.
- Letting a heavy job hold the only thread, so other jobs wait.
- Enabling virtual threads without knowing `fixedRate` runs can then overlap.
::::

You write a job that emails a daily summary, set `@Scheduled(cron = "0 0 7 * * *")`, try it on your own machine, and the email arrives at 7 every morning. In production, on 3 pods, customers call to ask why they got three identical emails at 2 in the afternoon.

There are two mistakes here: the job runs in the wrong time zone, and it runs once on every pod. Neither one shows on a dev machine.

## Set the time zone and write cron expressions in Spring

The container runs on UTC. Seven o'clock UTC is 14:00 in Vietnam, and your own machine was already on Vietnam time, so nothing looked odd. Adding `zone = "Asia/Ho_Chi_Minh"` to the annotation fixes it. Write `zone` on every job, even when the server's clock happens to be right, because one day somebody will change the image.

The cron expression needs checking too. Spring has six fields: second, minute, hour, day, month, weekday. Unix cron, which is what crontab.guru understands, has five and no seconds. Paste a Unix expression into Spring and the app won't start; it says `Cron expression must consist of 6 fields (found 5 in "0 1 * * *")`. That mistake is easy to spot. One copied from Quartz is harder to notice: both accept six fields, but a 5 in the last one means Friday in Spring and Thursday in Quartz. Write `FRI` and you have nothing to remember.

If you serve customers in places with daylight saving time, keep jobs out of the hours between 1 and 3 a.m. A 2:30 job on New York time doesn't run on the day the clocks go forward, and on Berlin time it runs twice on the day they go back.

## Use ShedLock when @Scheduled runs on several pods

`@Scheduled` lives inside the app, so each pod runs the job on its own schedule and three pods send three emails. The usual answer is to have the pods update the same row in the database: the pod whose update succeeds runs the job, and the others skip it. That is what ShedLock does:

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

The number to think about is `lockAtMostFor`. It is when the lock releases itself if the pod holding it has died. Take an hourly job with a 30-minute lock. On the day it needs 70 minutes, another pod finds the lock free at the next hour and runs alongside it. Take the longest run you have seen and add a generous margin.

A lock makes duplicate runs rarer but doesn't rule them out: it can expire, and some day a person will rerun the job by hand because they think it failed. So after each email, store a "sent to this user for this day" record with a UNIQUE constraint, and skip it next time. A cleanup job should delete by condition, such as `updated_at < cutoff`, which gives the same result however often it runs.

## Raise pool.size so a slow job doesn't block the others

The system had another problem that week. The job that expires OTPs every minute stopped running for 40 minutes. The reason was the cleanup of old data, which took exactly that long. By default every `@Scheduled` method in the app shares one thread, so one slow job makes all the others wait.

Raising `spring.task.scheduling.pool.size` to 4, as in the code above, is enough for most apps. Another option is virtual threads, where every run gets its own thread, but then `cron` and `fixedRate` jobs can overlap with themselves if the last run hasn't finished. When the next run must wait for the previous one, use `fixedDelay`, which starts counting only after the last run has ended.

A job that needs a lot of memory or runs for hours should move out of the web app. Kubernetes has CronJob for this, with its own resources and `concurrencyPolicy: Forbid` so runs don't overlap.

## Detect and catch up on missed @Scheduled runs

When a job throws, Spring writes a log line and waits for the next slot. If the app is being deployed at exactly 7 o'clock, that run is lost and Spring doesn't make up for it. Nobody notices either case until a customer asks.

So record the last successful run and raise an alert when it gets too old; that catches both failures and runs that never happened. For work that must not be skipped, run the job every hour and have it check the database for yesterday's report, then create the report if it isn't there. A missed run is then covered by the next one.

## Exercises

### Exercise 1: Find the bugs in an AI-written @Scheduled job

The AI wrote the job below and noted "runs at 1 a.m. daily, safe when scaling". The service runs 4 pods in UTC containers. Find the bugs and fix them.

```java
@Scheduled(cron = "0 1 * * *")
void reconcile() {
    List<Long> ids = payments.findUnreconciledIdsOfYesterday();
    for (Long id : ids) ledger.insert(new Entry(id, LocalDate.now().minusDays(1)));
}
```

::::deep[Solution 1]
The app won't start, because five fields is Unix syntax. Change it to `0 0 1 * * *` and it runs at 1 a.m. UTC, which is 8 a.m. in Vietnam, and "yesterday" is worked out in UTC as well. Add `zone`, and take the date from a `Clock` with an explicit time zone instead of `LocalDate.now()`.

Four pods run it, so every payment enters the ledger four times. Add ShedLock, plus UNIQUE `(payment_id)` on `ledger` with an upsert, so a manual rerun doesn't double anything either.

Last, the missed run. If a deploy was under way that night, the previous day never gets reconciled. The next run should look for days that aren't finished and catch up.
::::

### Exercise 2: Choose @Scheduled or Kubernetes CronJob for a heavy job

A report export runs for 2 hours every night and needs 3 GB of RAM. The web service has 6 pods of 1 GB each. The AI proposes `@Scheduled` with ShedLock inside the web service. Would you take that or a Kubernetes CronJob, and why?

::::deep[Solution 2]
A Kubernetes CronJob. The job needs 3 GB and a web pod has 1 GB, so running it there gets the pod OOMKilled and takes customer requests down with it. A CronJob has its own resources, `concurrencyPolicy: Forbid`, a `backoffLimit` for retries, and a midnight deploy of the web service doesn't cut it off.

`@Scheduled` with ShedLock is still a good fit for jobs of a few seconds to a few minutes that share code and configuration with the service.
::::

## Useful phrases for interviews

- "Spring's cron has six fields starting with seconds, and unlike Quartz it has no year field."
- "I always use weekday names instead of numbers, because Quartz counts Sunday as one."
- "By default every scheduled method shares a single thread, so one slow job can starve the rest."
- "With multiple replicas, I put a ShedLock on the job and still make it idempotent."
- "Spring's scheduler doesn't catch up on missed runs, so I prefer jobs that run often with a data-driven condition."
- "I set the zone explicitly, because containers usually run in UTC."
- "`fixedRate` is measured from the start of each run and `fixedDelay` from the end, and with the default scheduler neither one overlaps."
- "I unit test the cron expression itself with `CronExpression.next` instead of waiting for the clock."
