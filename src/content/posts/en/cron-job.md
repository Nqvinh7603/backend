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

You write a job that emails a daily summary with `@Scheduled(cron = "0 0 7 * * *")`, and on your machine the email arrives at 7 every morning. In production, on 3 pods, customers get three identical emails at 2 in the afternoon. The job runs in the wrong time zone and once on every pod, and neither mistake shows on a dev machine.

## Set the time zone and write cron expressions in Spring

**Write `zone` on every job and spell out weekdays, because the time zone and weekday numbers depend on where it runs.**

The container runs on UTC, and 7:00 UTC is 14:00 in Vietnam. Adding `zone = "Asia/Ho_Chi_Minh"` fixes it. Write it even when the server's clock is right, because one day somebody will change the image.

| Copied from | How it differs from Spring | Result |
| --- | --- | --- |
| Unix, crontab.guru | Five fields, no seconds. Spring has six | The app won't start: `Cron expression must consist of 6 fields (found 5 in "0 1 * * *")` |
| Quartz | A 5 in the last field is Thursday; in Spring it is Friday | Wrong day, no error. Writing `FRI` avoids it |

Where there is daylight saving time, avoid 1 to 3 a.m. A 2:30 job on New York time doesn't run the day clocks go forward, and on Berlin time it runs twice the day they go back.

## Use ShedLock when @Scheduled runs on several pods

**Every pod runs `@Scheduled` itself, so you need a shared lock in the database, and the job must still survive running twice.**

ShedLock has the pods update the same row. The pod whose update succeeds runs the job, and the others skip it.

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

`lockAtMostFor` is when the lock releases itself if its pod has died. An hourly job with a 30-minute lock that one day takes 70 minutes will have another pod running alongside it. Take the longest run plus a margin.

The lock can expire, and someone will rerun the job by hand. So:

- Email job: store a "sent to this user for this day" record with a UNIQUE constraint, and skip it next time.
- Cleanup job: delete by condition, such as `updated_at < cutoff`.

## Raise pool.size so a slow job doesn't block the others

**By default every `@Scheduled` method shares one thread, so one slow job makes all the others wait.**

The job that expires OTPs every minute once stopped for 40 minutes, because the cleanup of old data took exactly that long.

| Option | When to use it |
| --- | --- |
| `spring.task.scheduling.pool.size: 4` | Enough for most apps |
| Virtual threads | One thread per run, but `cron` and `fixedRate` jobs can overlap with themselves |
| `fixedDelay` | The next run must wait for the last one to end |
| Kubernetes CronJob, `concurrencyPolicy: Forbid` | The job needs a lot of memory or runs for hours, with its own resources and no overlap |

## Detect and catch up on missed @Scheduled runs

**Spring doesn't make up for a missed run, so track the last success rather than only the failures.**

| What happens | What Spring does |
| --- | --- |
| The job throws | Writes a log line and waits for the next slot |
| The app is being deployed at exactly 7 o'clock | That run is lost |

- Record the last successful run and alert when it gets too old. That catches both failures and runs that never happened.
- For work that must not be skipped, run every hour: check the database and create yesterday's report if it isn't there.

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
