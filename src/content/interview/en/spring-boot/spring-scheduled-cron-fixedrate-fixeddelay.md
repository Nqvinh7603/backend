---
title: "How do you schedule jobs with @Scheduled in Spring? How do cron, fixedRate and fixedDelay differ?"
level: junior
access: free
order: 510
subtopic: jobs-ops
tags: [scheduling, cron, scheduled]
posts: [cron-job]
related: [spring-scheduled-pitfalls-thread-pool, distributed-scheduled-jobs-quartz-shedlock]
quiz:
  question: "A job takes 8 seconds per run and uses `@Scheduled(fixedDelay = 10000)`. How far apart are two consecutive starts?"
  options:
    - "10 seconds, measured from the previous start"
    - "2 seconds, the rest of the 10-second cycle"
    - "8 seconds, it reruns as soon as the previous run ends"
    - "18 seconds: it waits 10 seconds after the previous run ends"
  answer: 3
  why: "`fixedDelay` counts from when the previous run ended, so 8 + 10 = 18 seconds. 10 seconds is how `fixedRate` behaves, counting from the previous start."
---

## Short answer

Turn on **`@EnableScheduling`** and put **`@Scheduled`** on a method. **`fixedRate`** counts from when the previous run **started**, **`fixedDelay`** from when it **finished**, **`cron`** follows the calendar.

```mermaid
flowchart TD
  S["Run 1 starts at 0s<br/>takes 3s"] -->|"fixedRate = 5s"| R["Run 2 at 5s"]
  S -->|"fixedDelay = 5s"| D["Run 2 at 8s"]
  S -->|"cron 0 0 2 * * *"| C["Exactly 2 a.m."]
```

**3 points to say:**

1. **`fixedRate`**: from the start; **`fixedDelay`**: from the end, so runs never overlap; **`cron`**: real calendar time.
2. Spring cron has **6 fields**, with **seconds** first, versus 5 fields in Unix cron.
3. Always set **`zone`**, and use **day names** (`MON-FRI`) rather than numbers.

## 1. How do you write the three kinds?

```java
@Scheduled(fixedRate = 60_000)                          // every minute, counted from the previous start
void pollRates() { }

@Scheduled(fixedDelay = 5_000, initialDelay = 10_000)   // rest 5s after finishing
void drainOutbox() { }

@Scheduled(cron = "0 0/15 9-17 * * MON-FRI", zone = "Asia/Ho_Chi_Minh")
void syncInventory() { }                                // 9:00, 9:15, ..., 17:45
```

## 2. How do you read a cron expression?

Six fields: `second minute hour day-of-month month day-of-week`.

`0 0/15 9-17 * * MON-FRI`: second 0, every 15 minutes from minute 0, hours 9 to 17, Monday to Friday. The last run is **17:45**, because hour 17 still matches.

Special characters: `L` (last day of the month), `#` (`MON#1` is the first Monday), macros `@daily`, `@hourly`.

## 3. Which one do you pick?

| Kind | Fits |
|---|---|
| `fixedDelay` | Queue processing where runs must not overlap |
| `fixedRate` | Regular sampling |
| `cron` | Business tied to wall-clock time (2 a.m., month end) |

Move expressions into properties: `@Scheduled(cron = "${jobs.cleanup.cron}")`.

## 4. The day-of-week trap?

- **Spring**: 0–7, where 0 and 7 are Sunday, so `1` is Monday.
- **Quartz**: 1–7, where `1` is Sunday.

Use names (`MON`, `SUN`) to avoid mix-ups.

## Follow-up questions

- **`fixedRate` with a job longer than the period?** By default runs don't overlap; the next one starts as soon as the previous finishes.
- **Why set `zone`?** Servers and containers usually run in UTC; without it a 2 a.m. job runs at 9 a.m. Vietnam time.
- **A more readable interval?** `fixedDelayString = "PT5S"` (`Duration` format).
- **Trap:** "Copying a cron line from a Linux crontab just works." It lacks the seconds field, so Spring rejects or misreads it.
