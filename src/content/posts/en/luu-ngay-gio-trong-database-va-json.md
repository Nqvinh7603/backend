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

The accountant asks for the revenue of June 10. The app gives one number. You run the same SQL in DBeaver on your machine and get another:

```sql
WHERE created_at::date = '2024-06-10'
```

The app runs in UTC, your machine on Vietnam time. `::date` cuts days by the connection's time zone, so the two "10ths" are 7 hours apart. Write the time zone explicitly and both give the same number, and the index on `created_at` can be used too:

```sql
WHERE created_at >= '2024-06-10T00:00+07:00'
  AND created_at <  '2024-06-11T00:00+07:00'
```

## Choosing timestamptz, TIMESTAMP or DATETIME for points in time

**Store moments that have happened in UTC: `timestamptz` in PostgreSQL, `DATETIME(6)` in MySQL, `Instant` in Java.**

| Type | How it stores | Use when |
| --- | --- | --- |
| `timestamptz` (PostgreSQL) | Converts to UTC on write, drops the `+07`, converts to the connection's time zone on read | Every `*_at` column |
| Plain `timestamp` (PostgreSQL) | Drops `+07:00` without an error | Avoid it for moments |
| `TIMESTAMP` (MySQL) | UTC, converted per connection | Only up to January 19, 2038, which a 15-year contract already passes |
| `DATETIME` (MySQL) | Exactly the value you give | New systems, with the rule that every value is UTC |
| `date` | A calendar day with no time | Birthdays, expiry dates. Converting time zones may shift the day |

With a plain `timestamp`, `16:20+07:00` and `09:20Z` are the same moment but are stored as `16:20` and `09:20`. Later nobody can tell which row used which time zone.

With `DATETIME`, make the driver follow UTC using `connectionTimeZone=UTC` and `forceConnectionTimeZoneToSession=true`.

## Truncating fractional seconds before saving an Instant

**Databases round fractional seconds they can't keep. Truncate an `Instant` to microseconds before you write it.**

| Where | Keeps |
| --- | --- |
| `DATETIME` (MySQL) | 0 fractional digits, `09:20:52.6` becomes `09:20:53` |
| `DATETIME(6)`, `timestamptz` | Microseconds |
| `Instant.now()` | Possibly nanoseconds, depending on the machine |

So a save-and-read-back test is usually green on a Mac (which stops at microseconds) and red on Linux CI.

```java
// Every layer speaks UTC: JVM, hibernate.jdbc.time_zone=UTC, Connector/J connectionTimeZone=UTC
Instant createdAt = Instant.now(clock).truncatedTo(ChronoUnit.MICROS);  // matches timestamptz, DATETIME(6)

ps.setObject(1, createdAt.atOffset(ZoneOffset.UTC));                    // JDBC 4.2 doesn't require Instant
Instant read = rs.getObject("created_at", OffsetDateTime.class).toInstant();
```

## Storing future appointments with a time zone name

**For future appointments, store the clock time plus the time zone name, because the rules may change before the date.**

A customer books 9 a.m. on July 1, 2027 in Paris, which is 7:00 UTC under today's rules. If France drops summer time, 7:00 UTC becomes 8 a.m. in Paris, and the system reminds an hour early.

```java
record Appointment(LocalDateTime localStart, ZoneId zone) {
    Instant startInstant() { return localStart.atZone(zone).toInstant(); }
}
// new Appointment(LocalDateTime.of(2027, 7, 1, 9, 0), ZoneId.of("Europe/Paris")).startInstant()
// 2027-07-01T07:00:00Z (per current tzdata)
```

- PostgreSQL: a `timestamp` column and a `text` column. To find "appointments in the next hour" quickly, add a precomputed `timestamptz` column, and recompute it when the rules change.
- Store the name `Europe/Paris`, never `+02:00`, because Paris is on `+01:00` in winter.
- In PostgreSQL, `AT TIME ZONE '+07:00'` actually means UTC minus 7.

## Sending dates and times as JSON with Jackson

**Send moments as RFC 3339 strings with `Z`, and calendar days as `"2023-10-01"`. Spring Boot 4 (Jackson 3) does this by default.**

An example moment: `"2023-09-25T09:20:52.342Z"`. If the project is still on Jackson 2, look for places that write `new ObjectMapper()`:

| Mapper | Result |
| --- | --- |
| `new ObjectMapper()` | Throws `InvalidDefinitionException` on an `Instant` |
| With `JavaTimeModule` | `Instant` becomes a number and `LocalDate` becomes `[2023,10,1]`, until you turn off `WRITE_DATES_AS_TIMESTAMPS` |
| Inject Spring Boot's `ObjectMapper` | Already configured, the simplest option |

In the browser, `new Date("2023-09-25")` is midnight UTC, so someone in the US sees the 24th. Keep birthdays as strings.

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
