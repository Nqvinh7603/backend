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

Return moments as ISO 8601 strings with an offset, usually UTC. Return calendar dates as `"2023-10-01"`. The frontend converts to local time and formats for display.

```mermaid
flowchart TD
  V{"What is the value?"} -->|"a moment"| I["Instant / OffsetDateTime"]
  I --> J1["2023-09-25T09:20:52.342Z"]
  V -->|"a calendar date"| D["LocalDate"]
  D --> J2["2023-10-01"]
```

**3 points to say:**

1. Use the mapper Spring Boot configured.
2. Jackson normalizes offsets to UTC.
3. Truncate precision to match the DB.

## 1. Choosing `Instant`, `LocalDate` or `LocalDateTime`

A response has `createdAt` and `birthday`. `createdAt` is a moment, and people in Hanoi and Tokyo see different clock times for it. `birthday` is a date on the calendar that stays the same everywhere, so converting its time zone can shift it by a day.

| Data | Type | JSON |
|---|---|---|
| a moment that happened | `Instant` | `"2023-09-25T09:20:52.342Z"` |
| birthday, holiday | `LocalDate` | `"2023-10-01"` |
| future appointment | `LocalDateTime` + `ZoneId` | two fields |

## 2. A hand-made `ObjectMapper` turns `LocalDate` into an array

When an API returns `[2023,10,1]`, some code is usually calling Jackson 2's `new ObjectMapper()`. That mapper has none of Spring Boot's configuration: with `JavaTimeModule` registered, dates come out as arrays, and without it you get an exception. Jackson 3, which ships with Boot 4, writes ISO strings by default.

The fix is to inject Spring's mapper. If you need changes, declare a `JsonMapperBuilderCustomizer` (Boot 4), and write a serialization test for DTOs that contain dates.

## 3. Jackson drops the offset, the database drops nanoseconds

A client sends the time `10:00+07:00`, and Jackson reads it into an `OffsetDateTime` as `03:00Z`. The moment is still right, but the original offset is gone. If you need the sender's local time, add a separate field for the zone.

The other bug often shows up in tests: save `Instant.now()`, read it back, and `equals` returns `false`. Java can hold nanoseconds, PostgreSQL keeps microseconds, and MySQL rounds to whatever the column declares. Truncate before saving with `Instant.now().truncatedTo(ChronoUnit.MICROS)`.

## Follow-up questions

- **How do you test time logic?** Inject a `Clock` and pass `Clock.fixed(...)` in the test.
- **Which time zone should the JVM run in?** Set `-Duser.timezone=UTC` so results don't depend on the machine.
- **Trap:** Storing an order's creation time as `LocalDateTime`. The type has no time zone, so two servers in different zones write two different values for the same moment.
