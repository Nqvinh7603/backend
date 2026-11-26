---
title: "How does an offset differ from a ZoneId? Why is plusDays(1) different from adding 24 hours?"
level: mid
access: pro
order: 1120
tags: [datetime, timezone, dst]
posts: [datetime-timezone-cho-backend]
related: [unix-timestamp-instant-vs-localdate, time-conventions-multi-service-system]
---

## Short answer

An offset (`+07:00`) is just the difference from UTC at one moment; a `ZoneId` (`Europe/Paris`) is a region with a set of historical and future rules, including daylight saving transitions (DST). `Europe/Paris` is sometimes `+01:00` and sometimes `+02:00`, so to compute future schedules (recurring meetings, reminders) you must store the ZoneId, not the offset. `plusDays(1)` on a `ZonedDateTime` keeps the wall-clock time, while `plus(Duration.ofHours(24))` adds exactly 24 physical hours; the results differ by an hour across a DST change.

## Deep dive

```java
ZoneId paris = ZoneId.of("Europe/Paris");
ZonedDateTime t = ZonedDateTime.of(2024, 3, 30, 9, 0, 0, 0, paris); // day before the switch
t.plusDays(1);                    // 2024-03-31T09:00+02:00  (Period: keeps 09:00)
t.plus(Duration.ofHours(24));     // 2024-03-31T10:00+02:00  (that day has only 23 hours)
```

- `Period` (days, months, years) is calendar-based; `Duration` (seconds, nanos) is physical time. Daily reminders use `Period`; timeouts and TTLs use `Duration`.
- Non-existent times (the gap, 02:30 on spring-forward day) are shifted later; repeated times (the overlap) default to the earlier offset, with `withLaterOffsetAtOverlap()` available.

### What happens when time zone rules change
Governments can change rules (drop DST, shift offsets) at short notice. The rules live in the tzdb data bundled with the JDK, so an old JVM computes wrong local times until you update the JDK or run `TZUpdater`; the OS and database (PostgreSQL ships its own tzdata) need updating too. Past events stored as `Instant` are unaffected; future schedules stored as local time + `ZoneId` become correct after the update, while ones pre-converted to UTC end up at the wrong local time.

## Tips & follow-ups

- Bonus points: store future schedules as `LocalDateTime` + `ZoneId`, past events as `Instant`.
- Vietnam has no DST but has changed offset historically; never assume a fixed offset for every zone.
- Don't use abbreviations like `EST` or `CST`: they're ambiguous.
- **Common misconception:** "a day always has 24 hours". DST transition days have 23 or 25.
