---
title: "Storing dates and times in PostgreSQL, MySQL and JSON: timestamptz, DATETIME, Jackson and the traps"
description: "The June 10 revenue report gives one number from the app and another from your laptop. That leads to choosing date and time columns in PostgreSQL and MySQL, values that get rounded, next year's appointments, and sending dates through JSON."
date: 2026-11-18
area: database
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [timestamptz, mysql-datetime, jackson, iso-8601, fractional-seconds]
---

> **Dates and times in the backend** series: [1. Epoch, time zones and java.time](/en/posts/datetime-timezone-cho-backend) · **2. Storing them in databases and JSON**

:::summary
When an order was created or paid is a point in time, the same everywhere, so store it in UTC: `timestamptz` in PostgreSQL, `DATETIME(6)` in MySQL. For a future appointment, store the time the user picked together with the time zone name. Cut off extra fractions of a second before writing, and send JSON strings that end in `Z`.
:::

::::sheet
### Points in time versus wall-clock time
A **point in time** such as `created_at` is the same everywhere. A **wall-clock time** such as "meeting at 9:00 in Paris" belongs to a place. Mixing them up causes many date bugs.

| Data | PostgreSQL | Java |
| --- | --- | --- |
| `created_at`, `paid_at` | `timestamptz` | `Instant` |
| Birth date, check-in date | `date` | `LocalDate` |
| Future appointment | `timestamp` + time zone name | `LocalDateTime` + `ZoneId` |

### timestamptz and timestamp in PostgreSQL
`timestamptz` stores no time zone. It converts to UTC on write and to the session's zone on read. `timestamp` drops the offset without any error.

```sql
INSERT INTO ev VALUES (1,
  '2023-09-25T16:20:52.123456789+07:00',
  '2023-09-25T16:20:52+07:00');
-- at_tz:    2023-09-25 09:20:52.123457+00
-- at_local: 2023-09-25 16:20:52  (+07 lost)
```

### TIMESTAMP and DATETIME in MySQL
`TIMESTAMP` stores UTC and converts per session, but only until 2038. New systems should use `DATETIME(6)` and treat every value as UTC.

- Both keep zero fractional digits by default and round, so `.6` becomes the next second.
- That is why save-and-reload tests fail at random.
- Declare `DATETIME(6)` and call `truncatedTo(MICROS)` before writing.
- Connector/J needs `connectionTimeZone=UTC` and `forceConnectionTimeZoneToSession=true`.

### Storing future appointments with a time zone name
Store the time the user picked and the zone name `Europe/Paris`. A precomputed `Instant` goes wrong when the time zone rules change.

```mermaid
flowchart TD
  A["User picks 9:00, Europe/Paris"] --> B["Store local_start + time_zone"]
  B --> C["Precompute start_at timestamptz"]
  C --> D["Index, reminder job"]
  E["tzdata update"] --> F["Job recomputes start_at"]
  F --> C
```

### Dates and times in JSON with Jackson
Send points in time as **RFC 3339** strings with `Z`, and calendar dates as `"2023-10-01"`. Spring Boot 4 (Jackson 3) does this by default, but a hand-made **Jackson 2** `ObjectMapper` does not.

| Setup | Output |
| --- | --- |
| `new ObjectMapper()` | Fails with `Instant` not supported |
| add `JavaTimeModule` | `1695633652.342000000`, `[2023,10,1]` |
| add the module, disable `WRITE_DATES_AS_TIMESTAMPS` | `"2023-09-25T09:20:52.342Z"` |

### Remember
- The JVM, Hibernate, the driver and JSON all use UTC.
- PostgreSQL `*_at` columns are always `timestamptz`.
- For future appointments, the wall-clock time and zone name are the original data.
- Filter by day with `>=` and `<` bounds that carry an offset, not `::date`.
### Interview points
- Does `timestamptz` store a time zone? → No, it stores UTC; keep the zone name separately.
- How do MySQL `TIMESTAMP` and `DATETIME` differ? → `TIMESTAMP` converts per session and ends in 2038.
- Why does `LocalDate` become `[2023,10,1]`? → A hand-made mapper hasn't disabled `WRITE_DATES_AS_TIMESTAMPS`.
### Common mistakes
- Using `java.sql.Timestamp`, which shifts times by the JVM's default time zone.
- Writing `AT TIME ZONE '+07:00'` in PostgreSQL, because it means UTC−7.
- Using `new Date("2023-09-25")` for a calendar date; US users see the 24th.
::::

Accounting asks for the revenue of June 10. The app gives one number. You open DBeaver on your laptop, run exactly the same SQL and get another. The data hasn't changed, and neither has the query:

```sql
WHERE created_at::date = '2024-06-10'
```

The app runs in UTC and your laptop is on Vietnam time. `::date` cuts the day by the time zone of the current connection, so the two versions of "June 10" are 7 hours apart. An order placed at 6 a.m. on the 10th in Vietnam still belongs to the 9th as far as the app is concerned.

State the time zone of the day you are filtering by, and both sides give the same number:

```sql
WHERE created_at >= '2024-06-10T00:00+07:00'
  AND created_at <  '2024-06-11T00:00+07:00'
```

Written this way, the query can also use an index on `created_at`. The old one couldn't.

## Choosing timestamptz, TIMESTAMP or DATETIME for points in time

`timestamptz` is short for `timestamp with time zone`. The name makes many people think PostgreSQL stores the `+07`. It uses the `+07` to convert to UTC on write, then throws it away. On read, it converts from UTC to the time zone of the connection. That is all you need for things that have already happened: when an order was created, when the money arrived. I use this type for every `*_at` column, with `Instant` on the Java side.

Plain `timestamp` is more dangerous. Send `16:20+07:00` and it drops the `+07:00` without any error and stores `16:20`. If another service sends `09:20Z` for the same moment, it stores `09:20`. Later nobody can tell which row uses which time zone.

MySQL uses similar names with different meanings. Its `TIMESTAMP` stores UTC and converts per connection, but only up to January 19, 2038, which a 15-year contract already passes. `DATETIME` stores exactly what you give it. For new systems I use `DATETIME(6)`, agree that every value is UTC, and hold the driver to it with `connectionTimeZone=UTC` and `forceConnectionTimeZoneToSession=true`.

For a birthday or a contract's expiry date, use `date`. It is a day on a calendar with no time attached, so converting it between time zones can move it to another day.

## Truncating fractional seconds before saving an Instant

The 6 in `DATETIME(6)` is how many fractional digits of a second are kept. With a bare `DATETIME`, MySQL keeps none, and it rounds: `09:20:52.6` becomes `09:20:53`. PostgreSQL keeps microseconds, and rounds the nanoseconds as well.

Java's `Instant.now()`, on the other hand, may carry nanoseconds, depending on the machine. On a Mac it stops at microseconds, so a save-and-read-back test usually passes; on a Linux CI server the extra nanoseconds make it fail. Cut the value before writing and both sides agree:

```java
// Every layer speaks UTC: JVM, hibernate.jdbc.time_zone=UTC, Connector/J connectionTimeZone=UTC
Instant createdAt = Instant.now(clock).truncatedTo(ChronoUnit.MICROS);  // matches timestamptz, DATETIME(6)

ps.setObject(1, createdAt.atOffset(ZoneOffset.UTC));                    // JDBC 4.2 doesn't require Instant
Instant read = rs.getObject("created_at", OffsetDateTime.class).toInstant();
```

## Storing future appointments with a time zone name

A customer books 9 a.m. on July 1, 2027 in Paris. By today's rules that is 7:00 UTC, and you are about to store that. But if France drops summer time before then, 7:00 UTC becomes 8 a.m. in Paris. The customer still shows up at 9, and your system has sent the reminder an hour early.

What the customer asked for was "9 o'clock in Paris", so store exactly that: the time on the clock, plus the name of the time zone.

```java
record Appointment(LocalDateTime localStart, ZoneId zone) {
    Instant startInstant() { return localStart.atZone(zone).toInstant(); }
}
// new Appointment(LocalDateTime.of(2027, 7, 1, 9, 0), ZoneId.of("Europe/Paris")).startInstant()
// 2027-07-01T07:00:00Z (per current tzdata)
```

In PostgreSQL that is a `timestamp` column and a `text` column. If you need a fast search for "appointments in the next hour", add a precomputed `timestamptz` column and recompute it when the rules change. Store the name `Europe/Paris`, never `+02:00`, because Paris uses `+01:00` in winter. PostgreSQL has a trap of its own here: `AT TIME ZONE '+07:00'` actually means UTC minus 7.

## Sending dates and times as JSON with Jackson

Send a point in time as an RFC 3339 string with `Z`, like `"2023-09-25T09:20:52.342Z"`. Send a calendar date as `"2023-10-01"`. From Spring Boot 4 on (Jackson 3), you get this without configuring anything.

If the project is still on Jackson 2, look for places that call `new ObjectMapper()` themselves. That mapper doesn't know what an `Instant` is and throws `InvalidDefinitionException`. Adding `JavaTimeModule` stops the error, but an `Instant` comes out as a number and a `LocalDate` as `[2023,10,1]` until you turn off `WRITE_DATES_AS_TIMESTAMPS`. The simplest fix is to inject the `ObjectMapper` that Spring Boot has already configured.

The browser has a trap with calendar dates too. `new Date("2023-09-25")` is read as midnight UTC, so someone in the US sees the 24th. For birthdays, just keep the string.

## Exercises

### Exercise 1: created_at reads back one second off

The `created_at` column is a MySQL `DATETIME`. A test saves `Instant.now()`, reads it back and compares it with the original value after `truncatedTo(ChronoUnit.SECONDS)`. About half of the runs fail, off by exactly one second. An AI suggests rerunning the test when it fails. Why half, and how do you fix it?

::::deep[Solution to Exercise 1]
The test cuts the fraction off, while MySQL rounds it. Below half a second both give the same result. From half a second up, MySQL moves to the next second. Which half `Instant.now()` lands in is random, so about half of the runs fail.

Change the column to `DATETIME(6)`, apply `truncatedTo(ChronoUnit.MICROS)` before saving, and use `Clock.fixed` in the test so the value is the same on every run.

Rerunning makes the test green and leaves the bug in production. Paging by `created_at` can skip rows, and optimistic locking on `updated_at` reports conflicts when nobody has edited anything.
::::

### Exercise 2: Pick PostgreSQL date and time column types

Pick a PostgreSQL column type for: when an order was created, a birthday, a medical appointment in Singapore next year, and the expiry date of a 30-year contract. On MySQL, what should you avoid for the last one?

::::deep[Solution to Exercise 2]
The order's creation time is `timestamptz`. The birthday is `date`.

The appointment is a `timestamp` with a `time_zone` column holding `Asia/Singapore`. If you need an index for reminders, add a precomputed `timestamptz` column. Singapore hasn't changed its clocks in a long time, but sooner or later this table will hold appointments somewhere else.

The expiry date is `date`. On MySQL use `DATE` and avoid `TIMESTAMP`, because 30 years from now is well past 2038.
::::

## Useful phrases for interviews

- "Despite the name, `timestamptz` doesn't store a time zone; it stores a UTC instant and renders it in the session's zone."
- "For any `_at` column, my default is `timestamptz` in Postgres and `DATETIME(6)` in UTC in MySQL."
- "MySQL `TIMESTAMP` stops at 2038, so I wouldn't use it for contract or loan dates."
- "We truncate to microseconds before saving so the round-trip test is deterministic."
- "A future appointment is the user's wall-clock time plus a zone id; the instant is derived from it."
- "Casting the column to a date makes the predicate non-sargable, so I'd use a half-open range instead."
- "Our API sends RFC 3339 strings in UTC for instants and plain `yyyy-MM-dd` for calendar dates."
- "If someone news up their own `ObjectMapper`, dates come out as arrays, so we test serialisation explicitly."
- "Jackson normalises offsets to UTC by default; if the offset matters, we keep the zone as a separate field."
