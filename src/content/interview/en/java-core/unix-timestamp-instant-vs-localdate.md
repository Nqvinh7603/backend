---
title: "Does a Unix timestamp depend on the time zone? When do you use Instant and when LocalDate?"
level: junior
access: free
order: 1040
tags: [datetime, timezone]
posts: [datetime-timezone-cho-backend]
related: [zoneid-vs-offset-dst, time-conventions-multi-service-system]
---

## Short answer

A Unix timestamp is the number of seconds (or milliseconds) since 1970-01-01T00:00:00Z, so it's an absolute point on the timeline and doesn't depend on the time zone; the zone only affects how it's displayed. That's why `2023-09-25T16:20:52+07:00` and `2023-09-25T09:20:52Z` are the same instant. Use `Instant` for "when did this event happen" (createdAt, logs, token expiry); use `LocalDate` for calendar concepts with no zone, like birthdays, public holidays or hotel check-in dates.

## Deep dive

| Type | Meaning | Typical use |
|---|---|---|
| `Instant` | absolute point (UTC) | `created_at`, audit, TTL |
| `LocalDate` | calendar date, no time, no zone | birthday, pay period |
| `LocalDateTime` | "wall clock" date-time, zone unknown | opening time 09:00 |
| `ZonedDateTime` | date-time + `ZoneId` (with DST rules) | a meeting in Paris |
| `OffsetDateTime` | date-time + fixed offset | API timestamps, JDBC |

```java
Instant a = OffsetDateTime.parse("2023-09-25T16:20:52+07:00").toInstant();
Instant b = Instant.parse("2023-09-25T09:20:52Z");
a.equals(b);                       // true: same instant
OffsetDateTime.parse("2023-09-25T16:20:52+07:00")
    .equals(OffsetDateTime.parse("2023-09-25T09:20:52Z"));   // false: offset compared too
// use isEqual() or compare Instants
```

The classic bug is storing a birthday as an `Instant`/`timestamp with time zone`: displayed in a negative-offset zone, the birthday moves back a day. Conversely, storing a payment time as `LocalDateTime` loses information; you no longer know whose clock it was.

## Tips & follow-ups

- Follow-up: "Does Unix time count leap seconds?" → no, every day is exactly 86,400 seconds.
- Bonus points: use ISO-8601 with an offset (`...Z`) in APIs rather than strings like `25/09/2023 16:20`.
- Avoid `java.util.Date`/`Calendar`/`SimpleDateFormat` (mutable, not thread-safe); use `java.time`.
- **Common misconception:** "the timestamp in Vietnam is 7 hours ahead of London's". At the same moment, the Unix timestamp is identical everywhere.
