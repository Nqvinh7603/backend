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

A Unix timestamp does not depend on time zones. It is the number of seconds since `1970-01-01T00:00:00Z`; a zone only changes how it is displayed.

```mermaid
flowchart TD
  T["Unix timestamp 1695633652"] -->|"shown at +07:00"| A["2023-09-25T16:20:52+07:00"]
  T -->|"shown in UTC"| B["2023-09-25T09:20:52Z"]
  A -->|"toInstant()"| I["the same Instant"]
  B --> I
```

**3 points to say:**

1. Events like `createdAt` and logs use `Instant`.
2. Calendar dates like birthdays use `LocalDate`.
3. Compare moments with `isEqual` or `Instant`.

## 1. `1695633652` is 16:20 in Hanoi and 09:20 in UTC

Two services log `16:20:52+07:00` and `09:20:52Z`, and at a glance they look seven hours apart. Convert both to `Instant` and they are the same second.

```java
Instant a = OffsetDateTime.parse("2023-09-25T16:20:52+07:00").toInstant();
Instant b = Instant.parse("2023-09-25T09:20:52Z");
a.equals(b);  // true (same moment)
```

Servers in Tokyo and New York calling `Instant.now()` at the same moment also get the same value, because it doesn't read the machine's time zone. Watch out for `OffsetDateTime.equals`: it compares the offset too, so for these two values it returns `false`. Use `isEqual`.

## 2. Choosing a `java.time` type by what you store

| Type | Meaning | Example |
|---|---|---|
| `Instant` | absolute moment | `created_at`, audit |
| `LocalDate` | calendar date, no time | birthday |
| `ZonedDateTime` | date-time + region, knows daylight saving | meeting in Paris |
| `OffsetDateTime` | date-time + fixed offset | time in an API |

## 3. A birthday stored as `Instant` moves back a day

Store May 20, 1990 as `1990-05-20T00:00:00Z`, open it in New York, and it shows 8 p.m. on May 19. A birthday belongs to no time zone, so it has to be a `LocalDate`.

The opposite mistake hurts too: a payment time stored as `LocalDateTime` only says "16:20", and nobody can tell whether that was Hanoi time or UTC.

## Follow-up questions

- **How should an API return times?** ISO-8601 with an offset, like `2023-09-25T09:20:52Z`.
- **Do timestamps count leap seconds?** No, every day is exactly 86,400 seconds.
- **Trap:** Adding 7 × 3600 to a timestamp to get Vietnam time. The new number is a different moment, and anything that applies the zone correctly will be seven hours off.
