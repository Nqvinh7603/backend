---
title: "Which date-time format should an API return, and where do Jackson/JDBC get dates wrong?"
level: mid
access: pro
order: 1090
tags: [date-time, jackson, api]
posts: [luu-ngay-gio-trong-database-va-json]
related: [timestamp-vs-datetime-timestamptz, future-appointments-timezone-recurring]
---

## Short answer

Return instants as RFC 3339/ISO 8601 strings with an offset, usually UTC (`"2023-09-25T09:20:52.342Z"`); return calendar dates as `"2023-10-01"`. Do not return display formats like `25/09/2023`; the frontend renders local time. Common bugs: `LocalDate` serialized as `[2023,10,1]` because `WRITE_DATES_AS_TIMESTAMPS` is on, Jackson normalizing `OffsetDateTime` to UTC and losing the original offset, and an `Instant` read back from the DB not equal to what was written because fractional seconds were rounded.

## Deep dive

### LocalDate as an array

Spring Boot disables `WRITE_DATES_AS_TIMESTAMPS` by default. Seeing `[2023,10,1]` usually means someone did `new ObjectMapper()` or overrode the bean without the builder, losing Boot's configuration. Fix: inject Spring's `ObjectMapper`, or customize via `Jackson2ObjectMapperBuilderCustomizer`; add a serialization test for DTOs with dates.

### OffsetDateTime loses its offset

`DeserializationFeature.ADJUST_DATES_TO_CONTEXT_TIME_ZONE` is on by default: `"2024-01-01T10:00+07:00"` becomes `03:00Z`. The instant is correct, the original offset is gone. If you only need the instant, use `Instant` in the DTO to make that explicit. If the offset/zone has business meaning (invoices printed in local time), disable the feature or accept a zone id as a separate field — `timestamptz` does not keep the offset either.

### Instant written and read back differs

`Instant.now()` on JDK 17+ may carry micro/nanoseconds. PostgreSQL keeps microseconds; MySQL keeps the column's precision (default 0) and rounds.

```java
Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
repo.save(new Event(now));
assertThat(repo.findById(id).get().getAt()).isEqualTo(now);
// in tests: inject a Clock, use Clock.fixed(...)
```

## Tips & follow-ups

- Java type mapping: instants → `Instant`/`OffsetDateTime`; birthdays, holidays → `LocalDate`; future appointments → `LocalDateTime` + `ZoneId`.
- Run the JVM with `-Duser.timezone=UTC` so results do not depend on the host.
- Senior point: inject a `Clock` instead of calling `now()` directly so time logic is testable.
- **Common misconception:** `java.util.Date`/`LocalDateTime` for system instants — `LocalDateTime` has no zone, so it is not a point in time.
