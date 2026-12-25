---
title: "Which date-time format should an API return, and where do Jackson/JDBC get dates wrong?"
level: mid
access: pro
order: 320
subtopic: time-data
tier: extended
tags: [date-time, jackson, api]
posts: [luu-ngay-gio-trong-database-va-json]
related: [timestamp-vs-datetime-timestamptz, future-appointments-timezone-recurring]
quiz:
  question: "A Spring Boot API returns `LocalDate` as `[2023,10,1]` instead of the string `2023-10-01`. What is the most common cause?"
  options:
    - "The database stores the date column as an array of numbers"
    - "Someone built their own Jackson 2 `ObjectMapper`, losing Spring Boot's configuration"
    - "`LocalDate` cannot be serialized as an ISO 8601 string"
    - "Missing `@JsonFormat`, since Spring Boot writes dates as arrays by default"
  answer: 1
  why: "Spring Boot's mapper writes dates as ISO strings. A hand-made Jackson 2 `ObjectMapper` with only `JavaTimeModule` added writes arrays, because Jackson 2 writes dates as timestamps by default. No per-field `@JsonFormat` is needed."
  wrong:
    - "The DB stores a `DATE`. The array `[2023,10,1]` is produced by Jackson during serialization, not by the database."
    - "`LocalDate` serializes to `2023-10-01` just fine once the mapper stops writing dates as timestamps."
    - "Spring Boot's own mapper already writes dates as ISO strings by default, with no `@JsonFormat` on each field."
---

## Short answer

**Moments** are returned as ISO 8601 strings **with an offset**, usually UTC (`"2023-09-25T09:20:52.342Z"`); **calendar dates** as `"2023-10-01"`. Don't return display formats: the frontend converts to local time.

```mermaid
flowchart TD
  V{"What is the value?"} -->|"a moment"| I["Instant / OffsetDateTime"]
  I --> J1["2023-09-25T09:20:52.342Z"]
  V -->|"a calendar date"| D["LocalDate"]
  D --> J2["2023-10-01"]
```

**3 points to say:**

1. Use Spring Boot's `ObjectMapper`.
2. Jackson normalizes offsets to UTC.
3. Truncate precision to match the DB.

## 1. Which Java type?

Like telling apart "9:20 this morning in Hanoi" (a moment) and "1 October" (a square on the calendar, the same date everywhere).

| Data | Type | JSON |
|---|---|---|
| a moment that happened | `Instant` | `"2023-09-25T09:20:52.342Z"` |
| birthday, holiday | `LocalDate` | `"2023-10-01"` |
| future appointment | `LocalDateTime` + `ZoneId` | two fields |

## 2. Why does `LocalDate` come out as `[2023,10,1]`?

Spring Boot configures Jackson to write dates as ISO strings. Usually someone **built their own Jackson 2 `ObjectMapper`** and lost that configuration.
- Jackson 2: with `JavaTimeModule` registered you get an array; without it, an exception.
- Jackson 3 (Boot 4) writes ISO strings by default.
- Inject Spring's mapper, or customize via Boot's customizer (Boot 4 uses Jackson 3: `JsonMapperBuilderCustomizer`).
- Add a serialization test for DTOs with dates.

## 3. Two other common date bugs?

- **Lost offset**: Jackson turns `"10:00+07:00"` into `03:00Z`. The moment is still right, but the original offset is gone; if local time matters, store **the zone as its own field**.
- **Write then read isn't equal**: `Instant.now()` has nanoseconds, PostgreSQL keeps microseconds, MySQL rounds to the column. Truncate before saving: `Instant.now().truncatedTo(ChronoUnit.MICROS)`.

## Follow-up questions

- **How do you test time logic?** Inject a `Clock` and use `Clock.fixed(...)` instead of calling `now()` directly.
- **What time zone should the JVM run in?** `-Duser.timezone=UTC` so results don't depend on the machine.
- **Trap:** using `LocalDateTime` for system moments. It has no time zone, so it isn't a moment.
