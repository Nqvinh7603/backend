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

Turn on `@EnableScheduling` and put `@Scheduled` on a method. `fixedRate` counts from when the last run started, `fixedDelay` from when it ended, and `cron` follows the clock and calendar.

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

## 1. `fixedDelay` counts from the end, `fixedRate` from the start

`drainOutbox` starts at 10:00:00 and takes 8 seconds. With `fixedDelay = 10_000` it rests a full 10 seconds after finishing, so the next run starts at 10:00:18. With `fixedRate = 10_000` the next run would be at 10:00:10.

```java
@Scheduled(fixedRate = 60_000)                         // from the last start
void pollRates() { }
@Scheduled(fixedDelay = 10_000)                        // 8-second job → starts 18 seconds apart
void drainOutbox() { }
@Scheduled(cron = "0 0/15 9-17 * * MON-FRI", zone = "Asia/Ho_Chi_Minh")
void syncInventory() { }
```

For draining a queue pick `fixedDelay`, because even a long run is followed by a pause. For regular sampling, such as exchange rates every minute, pick `fixedRate`. If a `fixedRate` run overruns its period, the default scheduler waits for it to finish and starts the next one right away.

## 2. Spring cron adds a seconds field

The order is second, minute, hour, day, month, weekday. Read `0 0/15 9-17 * * MON-FRI` from the left: second 0, every 15 minutes, in hours 9 to 17, Monday to Friday. The first run of the day is at 9:00 and the last at 17:45.

Use cron when the work belongs to a real clock time, like sending a report at 2 a.m.

## 3. Set `zone`, because servers usually run on UTC

Without `zone`, Spring uses the time zone of the machine running the app. On a UTC server `0 0 2 * * *` runs at 9 a.m. in Vietnam, in the middle of working hours. A dev machine set to Vietnam time won't show the problem.

## Follow-up questions

- **Can weekdays be numbers?** Yes, but write `MON`, `SUN`: 1 is Monday in Spring and Sunday in Quartz.
- **What if two instances run?** Each one runs the job; you need a shared lock such as ShedLock.
- **Trap:** A line like `0 2 * * *` copied from a Linux crontab has no seconds field. Spring rejects the expression and the app doesn't start.
