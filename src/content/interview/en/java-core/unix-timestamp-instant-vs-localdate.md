---
title: "Does a Unix timestamp depend on the time zone? When do you use Instant and when LocalDate?"
level: junior
access: pro
order: 820
subtopic: date-time
tier: extended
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
  wrong:
    - "The zone offset shows up only when converting to wall-clock time; the epoch seconds are the same in both places."
    - "`Instant.now()` reads neither `TZ` nor the default zone; it always counts in UTC."
    - "The count starts at `1970-01-01T00:00:00Z` for every machine, not at local midnight."
---

## Short answer

**A Unix timestamp does not depend on time zones**: it is the number of seconds since `1970-01-01T00:00:00Z`, an **absolute moment**. Time zones only change **how it is displayed**.

```mermaid
flowchart TD
  T["Unix timestamp 1695633652"] -->|"shown at +07:00"| A["2023-09-25T16:20:52+07:00"]
  T -->|"shown in UTC"| B["2023-09-25T09:20:52Z"]
  A -->|"toInstant()"| I["the same Instant"]
  B --> I
```

**3 points to say:**

1. Events like `createdAt`, logs, token expiry use `Instant`.
2. Calendar dates like birthdays use `LocalDate`.
3. Compare moments with `isEqual` or `Instant`.

## 1. Are these two strings the same moment?

Like one firework going off: someone in Hanoi writes 16:20, someone in London (summer time, UTC+1) writes 10:20, but it burst only once.

```java
Instant a = OffsetDateTime.parse("2023-09-25T16:20:52+07:00").toInstant();
Instant b = Instant.parse("2023-09-25T09:20:52Z");
a.equals(b);  // true (same moment)
```

`OffsetDateTime.equals` also compares the offset and gives `false`; to compare moments use `isEqual`.

## 2. Which type when?

| Type | Meaning | Example |
|---|---|---|
| `Instant` | absolute moment | `created_at`, audit |
| `LocalDate` | calendar date, no time | birthday |
| `ZonedDateTime` | date-time + region, knows daylight saving | meeting in Paris |
| `OffsetDateTime` | date-time + fixed offset | time in an API |

## 3. What breaks with the wrong type?

- A birthday stored as `Instant`: viewed in a negative time zone it moves back a day.
- A payment time stored as `LocalDateTime`: nobody knows where that time was.

## Follow-up questions

- **How should an API return times?** ISO-8601 with an offset, like `2023-09-25T09:20:52Z`.
- **Do timestamps count leap seconds?** No, every day is exactly 86,400 seconds.
- **Trap:** "The timestamp in Vietnam is 7 hours ahead of London's." For the same moment the timestamp is the same everywhere.
