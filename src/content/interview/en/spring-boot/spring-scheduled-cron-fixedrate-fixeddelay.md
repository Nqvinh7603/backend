---
title: "How do you schedule jobs with @Scheduled in Spring? How do cron, fixedRate and fixedDelay differ?"
level: junior
access: free
order: 230
tags: [scheduling, cron, scheduled]
posts: [cron-job]
related: [spring-scheduled-pitfalls-thread-pool, distributed-scheduled-jobs-quartz-shedlock]
---

## Short answer

A cron job is a task that runs periodically on a schedule: reminder emails, end-of-day reconciliation, purging old data, syncing exchange rates. In Spring you enable `@EnableScheduling` and put `@Scheduled` on a method. `fixedRate` counts from the start of the previous run (steady rhythm), `fixedDelay` counts from the end of the previous run (always a gap), and `cron` runs at specific calendar times. Spring cron has 6 fields, adding seconds at the front compared with the 5-field Unix cron.

## Deep dive

```java
@Scheduled(fixedRate = 60_000)        // every minute from the previous start
void pollRates() { }

@Scheduled(fixedDelay = 5_000, initialDelay = 10_000)  // 5s pause after finishing
void drainOutbox() { }

@Scheduled(cron = "0 0/15 9-17 * * MON-FRI", zone = "Asia/Ho_Chi_Minh")
void syncInventory() { }
```

The six fields in order: `second minute hour day-of-month month day-of-week`. The expression `0 0/15 9-17 * * MON-FRI` means second 0, every 15 minutes starting at minute 0, during hours 9 to 17, Monday to Friday: it runs at 9:00, 9:15, ..., 17:45 (the last run is 17:45 because hour 17 still matches).

Day-of-week trap: Spring accepts 0–7, where 0 and 7 are Sunday, so `1` is Monday; Quartz uses 1–7 with `1` as Sunday. Use names (`MON`, `SUN`) to avoid confusion. Spring also supports macros like `@daily`, `@hourly`, plus `L` (last day of month) and `#` (e.g. `MON#1` for the first Monday).

Which to choose: `fixedDelay` for draining queues where runs must not overlap; `fixedRate` for regular sampling; `cron` for business tied to wall-clock time (2 a.m., month end). Externalise the expression: `@Scheduled(cron = "${jobs.cleanup.cron}")`.

## Tips & follow-ups

- Follow-up: with `fixedRate`, what if the job takes longer than the period? By default runs don't overlap; the next one starts as soon as the previous finishes.
- Always set `zone` on cron so you don't depend on the server/container timezone (often UTC).
- Scoring point: use duration strings like `fixedDelayString = "PT5S"` for readability.
- **Common misconception:** "a cron line copied from a Linux crontab just works". It lacks the seconds field, so Spring rejects or misreads it.
