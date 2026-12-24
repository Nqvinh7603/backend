---
title: "How do you schedule jobs with @Scheduled in Spring? How do cron, fixedRate and fixedDelay differ?"
level: junior
access: pro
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
  wrong:
    - "Measuring from the previous start is `fixedRate`. `fixedDelay` counts from the end of the previous run."
    - "2 seconds would be the idle gap under a 10-second `fixedRate`. With `fixedDelay`, the gap is always a full 10 seconds."
    - "The job does not rerun right after finishing: `fixedDelay` makes it rest a full 10 seconds first."
---

## Short answer

Turn on **`@EnableScheduling`** and put **`@Scheduled`** on a method. **`fixedRate`** counts from when the last run **started**, **`fixedDelay`** from when it **ended**, and **`cron`** follows the calendar clock.

```mermaid
flowchart TD
  S["Run 1 starts at 0s<br/>takes 3s"] -->|"fixedRate = 5s"| R["Run 2 at 5s"]
  S -->|"fixedDelay = 5s"| D["Run 2 at 8s"]
  S -->|"cron 0 0 2 * * *"| C["Exactly 2 a.m."]
```


**3 points to say:**

1. `fixedDelay` counts from the last finish.
2. Spring cron has 6 fields, adding seconds.
3. Always set `zone`.

## 1. How are the three written?

Like a watering schedule: exactly 7 a.m. (cron), every 2 hours from the last start (fixedRate), or finish watering then rest 2 hours (fixedDelay).

```java
@Scheduled(fixedRate = 60_000)                         // from the last start
void pollRates() { }
@Scheduled(fixedDelay = 10_000)                        // 8-second job → starts 18 seconds apart
void drainOutbox() { }
@Scheduled(cron = "0 0/15 9-17 * * MON-FRI", zone = "Asia/Ho_Chi_Minh")
void syncInventory() { }
```

## 2. How do you read a cron expression?

Six fields: `second minute hour day month weekday`. `0 0/15 9-17 * * MON-FRI` is every 15 minutes from 9:00 to 17:45, Monday to Friday.

## 3. Which one to pick?

| Type | Fits |
|---|---|
| `fixedDelay` | Queue draining, no overlapping runs |
| `fixedRate` | Regular sampling |
| `cron` | Wall-clock times (2 a.m., month end) |

## Follow-up questions

- **Why set `zone`?** Servers usually run UTC; without it a 2 a.m. job runs at 9 a.m. Vietnam time.
- **Weekdays as numbers?** Use names (`MON`, `SUN`) to avoid Spring vs Quartz confusion.
- **Trap:** "A Linux crontab line works as is." It lacks the seconds field, so Spring rejects it and the app fails at startup.
