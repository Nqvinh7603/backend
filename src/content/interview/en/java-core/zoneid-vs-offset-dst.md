---
title: "How does an offset differ from a ZoneId? Why is plusDays(1) different from adding 24 hours?"
level: mid
access: pro_only
order: 830
subtopic: date-time
tier: extended
tags: [datetime, timezone, dst]
posts: [datetime-timezone-cho-backend]
related: [unix-timestamp-instant-vs-localdate, time-conventions-multi-service-system, future-appointments-timezone-recurring]
quiz:
  question: "A `ZonedDateTime` at 10:00 in `Europe/Paris`, just before the spring-forward night (a 23-hour day). What do `plusDays(1)` and `plus(Duration.ofHours(24))` give?"
  options:
    - "Both give 10:00 the next day"
    - "`plusDays(1)` gives 10:00, adding 24 hours gives 11:00"
    - "`plusDays(1)` gives 11:00, adding 24 hours gives 10:00"
    - "Both give 11:00 the next day"
  answer: 1
  why: "`plusDays` is calendar-based, so it keeps the 10:00 wall-clock time. A `Duration` is 24 physical hours, and the clock jumps forward an hour that night, so it lands on 11:00."
  wrong:
    - "That night the clock jumps one hour ahead, so 24 real hours after 10:00 is 11:00, not 10:00."
    - "It is the reverse: `plusDays` adds by calendar and keeps 10:00, while `Duration` adds real hours and gives 11:00."
    - "`plusDays(1)` adds one calendar day and keeps the wall-clock time, so it is still 10:00."
---

## Short answer

An **offset** (`+07:00`) is just the difference from UTC **at one moment**. A **`ZoneId`** (`Europe/Paris`) is **a region with rules**, including daylight saving time (DST).

```mermaid
flowchart TD
  T["2024-03-30 09:00<br/>Europe/Paris"] -->|"plusDays(1)"| D["03-31 09:00+02:00<br/>keeps wall-clock time"]
  T -->|"plus 24-hour Duration"| H["03-31 10:00+02:00<br/>that day has 23 hours"]
```

**3 points to say:**

1. `plusDays(1)` keeps the wall-clock time.
2. Adding a 24-hour `Duration` is 24 real hours.
3. A DST change day has only 23 or 25 hours.

## 1. How is an offset different from a ZoneId?

An offset is like writing "one hour ahead of UTC"; a ZoneId is like writing "Paris time", which knows when Paris changes its clocks.

| | Offset `+01:00` | ZoneId `Europe/Paris` |
|---|---|---|
| Knows daylight saving | No | Yes |
| Used for | moments that already happened | future meetings, reminders |

## 2. Why is `plusDays(1)` different from adding 24 hours?

```java
ZonedDateTime t = ZonedDateTime.of(2024, 3, 30, 9, 0, 0, 0, ZoneId.of("Europe/Paris"));
t.plusDays(1);                 // 31/03 09:00 (keeps the clock time)
t.plus(Duration.ofHours(24));  // 31/03 10:00 (that day has only 23 hours)
```

- Daily reminders use `plusDays` (calendar).
- Timeouts and token expiry use `Duration` (real time).

## 3. How do you store future schedules?

- Store `LocalDateTime` + `ZoneId`, don't convert to UTC in advance.
- Governments can change time rules; once the JDK, OS and database are updated, it is correct again.

## Follow-up questions

- **Vietnam has no DST; can you use a fixed offset?** Vietnam changed its offset in the past; don't assume fixed offsets for every region.
- **Can you use `EST`, `CST`?** No, abbreviations are ambiguous; use `America/New_York`.
- **Trap:** "A day always has 24 hours." A DST change day has 23 or 25 hours.
