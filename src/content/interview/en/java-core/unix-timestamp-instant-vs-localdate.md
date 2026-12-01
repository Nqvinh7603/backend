---
title: "Does a Unix timestamp depend on the time zone? When do you use Instant and when LocalDate?"
level: junior
access: free
order: 820
subtopic: date-time
tags: [datetime, timezone]
posts: [datetime-timezone-cho-backend]
related: [zoneid-vs-offset-dst, time-conventions-multi-service-system, java-time-vs-legacy-date]
quiz:
  question: "Servers in Tokyo and New York call `Instant.now().getEpochSecond()` at the same moment. What do they get?"
  options:
    - "Values that differ by the time zone offset, in seconds"
    - "The same: epoch time is absolute; zones only change display"
    - "The same only if both machines set `TZ=UTC`"
    - "Different, since each machine counts from its local midnight"
  answer: 1
  why: "A Unix timestamp is seconds since `1970-01-01T00:00:00Z`, identical everywhere. Time zones matter only when that instant is turned into wall-clock time for display."
---

## Short answer

**A Unix timestamp doesn't depend on timezone**: it is the number of seconds since `1970-01-01T00:00:00Z`, an **absolute point**; the timezone only changes **how it is displayed**. Use **`Instant`** for events and **`LocalDate`** for zone-less calendar dates.

```mermaid
flowchart TD
  T["Unix timestamp 1695633652"] -->|"shown at +07:00"| A["2023-09-25T16:20:52+07:00"]
  T -->|"shown in UTC"| B["2023-09-25T09:20:52Z"]
  A -->|"toInstant()"| I["the same Instant"]
  B --> I
```

**3 points to say:**

1. A Unix timestamp is **seconds since `1970-01-01T00:00:00Z`**, an **absolute point** that is the same everywhere; the timezone only changes **the display**.
2. **Events** (createdAt, logs, token expiry): **`Instant`**; **calendar dates** (birthday, check-in): **`LocalDate`**, since a birthday stored as `timestamptz` can shift back a day.
3. `OffsetDateTime.equals` **also compares the offset**; to compare moments use **`isEqual`** or `Instant`; APIs use ISO-8601 with an offset (`...Z`).

## 1. Are these two strings the same moment?

`2023-09-25T16:20:52+07:00` and `2023-09-25T09:20:52Z`: **yes**, the same moment, the same Unix timestamp.

```java
Instant a = OffsetDateTime.parse("2023-09-25T16:20:52+07:00").toInstant();
Instant b = Instant.parse("2023-09-25T09:20:52Z");
a.equals(b);   // true (same moment)

OffsetDateTime.parse("2023-09-25T16:20:52+07:00")
    .equals(OffsetDateTime.parse("2023-09-25T09:20:52Z"));   // false (compares the offset too)
// use isEqual() or compare Instants
```

## 2. When do you use each `java.time` type?

| Type | Meaning | Typical use |
|---|---|---|
| `Instant` | absolute point (UTC) | `created_at`, audit, TTL |
| `LocalDate` | calendar date, no time, no zone | birthday, pay period |
| `LocalDateTime` | "wall clock" time, zone unknown | opening hour 09:00 |
| `ZonedDateTime` | date-time + `ZoneId` (with DST rules) | a meeting in Paris |
| `OffsetDateTime` | date-time + fixed offset | timestamps in APIs, JDBC |

## 3. What breaks with the wrong type?

- **A birthday stored as `Instant`/`timestamptz`**: shown in a negative timezone, it moves back a day.
- **A payment time stored as `LocalDateTime`**: information is lost; you don't know where that time was.

## Follow-up questions

- **Do Unix timestamps count leap seconds?** No, every day is exactly 86,400 seconds.
- **Which format in APIs?** ISO-8601 with an offset, not strings like `25/09/2023 16:20`.
- **What about `java.util.Date`?** Avoid `Date`/`Calendar`/`SimpleDateFormat` (mutable, not thread-safe); use `java.time`. Also, `LocalDateTime.now()` uses the machine default zone, so pass an explicit `Clock` or `ZoneId`.
- **Trap:** "The timestamp in Vietnam is 7 hours ahead of London." At the same moment, the Unix timestamp is identical everywhere.
