---
title: "How does an offset differ from a ZoneId? Why is plusDays(1) different from adding 24 hours?"
level: mid
access: pro
order: 830
subtopic: date-time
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
---

## Short answer

An **offset** (`+07:00`) is just the difference from UTC **at one moment**; a **`ZoneId`** (`Europe/Paris`) is **a region with a set of rules**, DST included. **`plusDays(1)` keeps the wall-clock time**, while **adding `Duration.ofHours(24)` adds 24 physical hours**; across a DST change the results differ by one hour.

```mermaid
flowchart TD
  T["2024-03-30 09:00<br/>Europe/Paris"] -->|"plusDays(1)"| D["03-31 09:00+02:00<br/>keeps wall-clock time"]
  T -->|"plus 24-hour Duration"| H["03-31 10:00+02:00<br/>that day has 23 hours"]
```

**3 points to say:**

1. An **offset** is **a number at one moment**; a **`ZoneId`** is **a rulebook** with DST: store future schedules as **`LocalDateTime` + `ZoneId`**, past events as `Instant`.
2. **`Period`/`plusDays`** follow the calendar and keep wall-clock time; **`Duration`** is physical time (timeouts, TTL): a DST-change day has **23 or 25 hours**.
3. A **gap** time is pushed later, an **overlap** picks the earlier offset by default; tz rules change, so **tzdata** in the JDK, OS and DB must be updated.

## 1. How does an offset differ from a ZoneId?

| Criterion | Offset `+01:00` | ZoneId `Europe/Paris` |
|---|---|---|
| What it is | a fixed number | a region with historical + future rules |
| Knows DST | No | Yes |
| Same value all year | Yes | No (`+01:00` in winter, `+02:00` in summer) |
| Use for | timestamps that already happened | future schedules, recurring meetings, reminders |

## 2. Why does `plusDays(1)` differ from adding 24 hours?

```java
ZoneId paris = ZoneId.of("Europe/Paris");
ZonedDateTime t = ZonedDateTime.of(2024, 3, 30, 9, 0, 0, 0, paris);   // before the switch
t.plusDays(1);                  // 2024-03-31T09:00+02:00 (keeps 09:00)
t.plus(Duration.ofHours(24));   // 2024-03-31T10:00+02:00 (that day has only 23 hours)
```

- **`Period`** (days, months, years): calendar-based. Daily reminders use `Period`.
- **`Duration`** (seconds, nanos): physical time. Timeouts and TTLs use `Duration`.

## 3. What about times that don't exist or repeat?

- **Gap** (skipped time, e.g. 02:30 on the spring-forward day): shifted later.
- **Overlap** (an hour that happens twice in autumn): the earlier offset by default; `withLaterOffsetAtOverlap()` picks the other.

## 4. What if timezone rules change?

Governments can change rules (drop DST, change offsets) at short notice. The rules live in **tzdb data bundled with the JDK**:
- An old JVM computes wrong times until you update the JDK or run `TZUpdater`; the OS and database (PostgreSQL has its own tzdata) need updating too.
- **Past events** stored as `Instant`: unaffected.
- **Future schedules** stored as `LocalDateTime` + `ZoneId`: correct again after the update; stored as precomputed UTC, they end up at the wrong local time.

## Follow-up questions

- **Vietnam has no DST, so can you use a fixed offset?** Vietnam has changed its offset in the past; never assume a fixed offset for every zone.
- **Can you use `EST`, `CST`?** No, abbreviations are ambiguous; use `America/New_York`.
- **Trap:** "A day always has 24 hours." DST transition days have 23 or 25.
