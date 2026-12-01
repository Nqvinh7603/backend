---
title: "Which date-time format should an API return, and where do Jackson/JDBC get dates wrong?"
level: mid
access: pro
order: 320
subtopic: time-data
tags: [date-time, jackson, api]
posts: [luu-ngay-gio-trong-database-va-json]
related: [timestamp-vs-datetime-timestamptz, future-appointments-timezone-recurring]
quiz:
  question: "A Spring Boot API returns `LocalDate` as `[2023,10,1]` instead of the string `2023-10-01`. What is the most common cause?"
  options:
    - "The database stores the date column as an array of numbers"
    - "Someone did `new ObjectMapper()`, losing Spring Boot's Jackson configuration"
    - "`LocalDate` cannot be serialized as an ISO 8601 string"
    - "Missing `@JsonFormat`, since Spring Boot writes dates as arrays by default"
  answer: 1
  why: "Spring Boot's `ObjectMapper` disables writing dates as timestamps, so you get ISO strings. A hand-made `ObjectMapper` drops that config; no per-field `@JsonFormat` is needed."
---

## Short answer

**Instants** are returned as ISO 8601 **with an offset**, usually UTC (`"2023-09-25T09:20:52.342Z"`); **calendar dates** as `"2023-10-01"`. Never return a display format: the frontend renders in local time.

```mermaid
flowchart TD
  V{"What is the value?"} -->|"a moment"| I["Instant / OffsetDateTime"]
  I --> J1["2023-09-25T09:20:52.342Z"]
  V -->|"a calendar date"| D["LocalDate"]
  D --> J2["2023-10-01"]
```

**3 points to say:**

1. `LocalDate` comes out as a **number array** `[2023,10,1]` because someone **created their own `new ObjectMapper()`**, losing Spring Boot's configuration.
2. Jackson **normalizes the offset to UTC**; if you need the original offset, **store the zone separately**.
3. An `Instant` read back unequal to what was written: **truncate precision** to match the DB (PostgreSQL keeps microseconds, MySQL rounds per column).

## 1. Which Java type?

| Data | Type | JSON |
|---|---|---|
| A moment that happened | `Instant` / `OffsetDateTime` | `"2023-09-25T09:20:52.342Z"` |
| Birthday, holiday | `LocalDate` | `"2023-10-01"` |
| Future appointment time | `LocalDateTime` + `ZoneId` | Two fields |

## 2. Why does `LocalDate` become `[2023,10,1]`?

`WRITE_DATES_AS_TIMESTAMPS` is on. Spring Boot turns it off by default, so usually someone **called `new ObjectMapper()`** or overrode the bean, losing Boot's configuration.

- Inject Spring's mapper, or customize through Boot's customizer.
- Add a **serialization test** for DTOs with dates.

## 3. Why does `OffsetDateTime` lose its offset?

`ADJUST_DATES_TO_CONTEXT_TIME_ZONE` is on by default: `"2024-01-01T10:00+07:00"` becomes `03:00Z`. **The instant is still right; the original offset is gone.**

- Only need the instant: use `Instant` in the DTO to say so.
- The offset/zone matters to the business (an invoice printed in local time): disable the feature or accept **the zone id as a separate field**, since `timestamptz` doesn't keep the offset either.

## 4. Why isn't a written `Instant` equal when read back?

`Instant.now()` on JDK 17+ can carry **micro/nanoseconds**. PostgreSQL keeps microseconds; MySQL keeps the column's precision (0 by default) and **rounds**.

```java
Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
repo.save(new Event(now));
assertThat(repo.findById(id).get().getAt()).isEqualTo(now);   // equal
```

## Follow-up questions

- **How do you test time logic?** Inject a `Clock` and use `Clock.fixed(...)` instead of calling `now()` directly.
- **Which time zone should the JVM run in?** `-Duser.timezone=UTC` so results don't depend on the machine.
- **Trap:** Using `LocalDateTime` for system timestamps. It has no time zone, so it isn't a moment in time.

::::deep[Spring Boot 4 and Jackson 3]
Spring Boot 4 defaults to Jackson 3 (package `tools.jackson`). In Jackson 3, `java.time` support is built in with no extra module, writing dates as numbers is off by default, and date-time flags such as `WRITE_DATES_AS_TIMESTAMPS` and `ADJUST_DATES_TO_CONTEXT_TIME_ZONE` moved to `DateTimeFeature`. The matching customizer is `JsonMapperBuilderCustomizer`; projects still on Jackson 2 use `Jackson2ObjectMapperBuilderCustomizer`. The rule is unchanged: use the mapper Boot configures, don't create your own.
::::
