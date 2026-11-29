---
title: "Why did java.time replace Date and Calendar? How do you use LocalDate, LocalDateTime and Instant?"
level: junior
access: free
order: 910
subtopic: date-time
tags: [datetime, java-time, immutability]
posts: [datetime-timezone-cho-backend]
related: [unix-timestamp-instant-vs-localdate, zoneid-vs-offset-dst, java-immutable-class-design]
---

## Short answer

`java.util.Date`, `Calendar` and `SimpleDateFormat` are **mutable**, **not thread-safe** and easy to get wrong (months start at 0). **`java.time`** (Java 8, JSR 310) is **immutable**, thread-safe, and gives each concept its own type: **`LocalDate`** (date only), **`LocalTime`** (time only), **`LocalDateTime`** (date + time, no zone yet), **`Instant`** (an absolute point in time). New code uses only `java.time`.

## 1. What is wrong with `Date` and `Calendar`?

- **Mutable**: pass a `Date` somewhere else, it calls `setTime(...)`, and your value changes too.
- **Not thread-safe**: a `SimpleDateFormat` shared as a static field gives random wrong results under concurrent requests.
- **Confusing**: `Calendar.JANUARY == 0`; `date.getYear()` returns the year minus 1900.
- **Misleading name**: `Date` is really an instant (milliseconds since the epoch), not a "date".

## 2. When do you use each of the four main types?

| Type | Holds | Example |
|---|---|---|
| `LocalDate` | year-month-day | birthday, contract end date |
| `LocalTime` | hour-minute-second | opening time 09:00 |
| `LocalDateTime` | date + time, no zone | an appointment when the zone is stored separately |
| `Instant` | a point on the UTC timeline | `created_at`, logs, token expiry |

When you need a zone, add `ZonedDateTime` (by `ZoneId`, with DST rules) or `OffsetDateTime` (fixed offset).

## 3. How do you use the API?

Every "modifying" call **returns a new object**; the old one stays unchanged:

```java
LocalDate d = LocalDate.of(2024, 1, 31);
d.plusMonths(1);                 // 2024-02-29 (clamped to the last day of the month)
d.plusDays(1).isAfter(d);        // true
d.getDayOfWeek();                // WEDNESDAY
d.format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));   // "31/01/2024"
LocalDate.parse("2024-12-25");   // ISO-8601 by default
```

`DateTimeFormatter` is immutable, so a shared `static final` one is fine.

## 4. How do you convert to and from legacy code?

```java
Instant i = legacyDate.toInstant();                    // Date → Instant
Date back = Date.from(i);                              // Instant → Date
LocalDateTime ldt = LocalDateTime.ofInstant(i, ZoneId.of("Asia/Ho_Chi_Minh"));
Instant again = ldt.atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
```

Always name the zone when converting between "wall-clock time" and an absolute instant.

## Summary

- `Date`/`Calendar`/`SimpleDateFormat`: mutable, not thread-safe, confusing.
- `java.time`: immutable, one type per concept.
- Dates: `LocalDate`. When an event happened: `Instant`.
- `plus...` returns a new object; formatters can be shared.

## Follow-up questions

- **Should `created_at` be a `LocalDateTime`?** No: it doesn't know which zone that time is in. Use `Instant` (a `timestamptz` column in PostgreSQL).
- **What's risky about `LocalDateTime.now()` on a server?** It uses the machine's default zone; a UTC container and a +07 dev laptop give different results. Pass an explicit `Clock` or `ZoneId`, which also makes testing easier.
- **What do you use to measure elapsed time?** `System.nanoTime()` or `Duration.between` two `Instant`s; for calendar spans use `Period` / `ChronoUnit.DAYS.between`.
- **Trap:** "`Instant` has the UTC time zone." It has no zone at all; it's just printed in UTC form (`...Z`).

::::deep[JDBC, Jackson and precision details]
- JDBC 4.2 reads/writes `LocalDate`, `LocalDateTime` and `OffsetDateTime` directly via `getObject(col, LocalDate.class)`; Hibernate 6+ also maps `Instant` out of the box.
- Jackson 2 needs the `jackson-datatype-jsr310` module and `WRITE_DATES_AS_TIMESTAMPS` turned off to emit ISO-8601 strings. Jackson 3 (the default in Spring Boot 4) has `java.time` support built in and writes ISO-8601 by default.
- On modern JDKs `Instant.now()` has up to microsecond resolution (OS-dependent); PostgreSQL stores microseconds, so comparing after a round trip can differ in the nano part.
::::
