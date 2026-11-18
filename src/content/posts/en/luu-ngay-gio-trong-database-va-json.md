---
title: "Storing dates and times in PostgreSQL, MySQL and JSON: timestamptz, DATETIME, Jackson and the traps"
description: "Timestamps vs datetimes, PostgreSQL timestamptz vs timestamp, MySQL TIMESTAMP vs DATETIME (the 2038 limit, session conversion), rounded fractional seconds, why future appointments need a zone id, JDBC/Hibernate/Connector/J, and JSON traps: Jackson, ISO 8601, epoch numbers and JavaScript Date."
date: 2026-11-18
area: database
level: mid
kind: concept
series: backend-advanced
tags: [timestamptz, mysql-datetime, jackson, iso-8601, fractional-seconds]
---

> **Dates and times in the backend** series: [1. Epoch, time zones and java.time](/en/posts/datetime-timezone-cho-backend) · **2. Storing them in databases and JSON**

Correct Java code can still write wrong data: a PostgreSQL `timestamp` column silently drops the offset, MySQL `DATETIME(3)` rounds milliseconds so an equality test fails, Jackson turns `+07:00` into `Z` when reading JSON, and JavaScript treats a string without an offset as the browser's local time. Every layer (database, driver, ORM, JSON, frontend) has its own idea of what time means.

This is part 2 of the series: how to store dates and times in PostgreSQL and MySQL, how to configure JDBC/Hibernate, and the traps when exchanging them as JSON. Part 1, [Epoch, time zones and java.time](/en/posts/datetime-timezone-cho-backend), explains epochs, offsets vs zone ids, DST and how to choose `java.time` types; this post assumes you know that an `Instant` is a global moment and a `LocalDateTime` is a wall-clock value that belongs to no region. All SQL and Java output shown here is real (PostgreSQL 17, MySQL 8.4, JDK 21, Jackson 2.18).

## 1. Timestamps and datetimes are different kinds of data

The original slides split time into two kinds, and it's the most important distinction in this post:

- **Timestamp (a moment)**: a fixed point on the timeline that happens once for the whole world. `created_at`, `paid_at`, when an email was sent. Changing the display time zone changes the clock time shown, not the moment.
- **Datetime (a wall-clock value)**: a calendar-and-clock value that people choose. "The meeting is at 9:00 on 1 July 2027 in Paris", "the shop opens at 8:00", "born on 15 March 1990". Its meaning is tied to a place (or to no place at all).

Storing the wrong kind is the root of most bugs: storing a payment time as a wall-clock value without an offset (nobody knows whose clock), or storing a future appointment as a moment (wrong once the time zone rules change, see section 4).

| Data | Kind | PostgreSQL | MySQL | Java |
| --- | --- | --- | --- | --- |
| `created_at`, `paid_at`, event time | Moment | `timestamptz` | `DATETIME(6)` in UTC (or `TIMESTAMP(6)` if you're sure it's before 2038) | `Instant` |
| Birth date, check-in date | Calendar date | `date` | `DATE` | `LocalDate` |
| Opening time | Time of day | `time` | `TIME` | `LocalTime` |
| Future appointment | Wall clock + place | `timestamp` + `text` zone id | `DATETIME` + `VARCHAR` zone id | `LocalDateTime` + `ZoneId` |
| User's or property's time zone | Rules | `text` (`Asia/Ho_Chi_Minh`) | `VARCHAR(64)` | `ZoneId` |

## 2. PostgreSQL: `timestamptz` and `timestamp`

The name is misleading: **`timestamptz` (timestamp with time zone) doesn't store a time zone.** It stores a UTC moment with microsecond precision (8 bytes). On write, a value with an offset is converted to UTC; a value without one is interpreted in the session's `TimeZone`. On read, it's displayed in the session's `TimeZone`. `timestamp` (without time zone), by contrast, stores the wall-clock value as is.

Run on PostgreSQL 17, the same string written into both columns:

```sql
SET TimeZone = 'UTC';
CREATE TABLE ev (id int, at_tz timestamptz, at_local timestamp);
INSERT INTO ev VALUES (1, '2023-09-25T16:20:52.123456789+07:00', '2023-09-25T16:20:52+07:00');
SELECT * FROM ev;
--  at_tz                          | at_local
--  2023-09-25 09:20:52.123457+00  | 2023-09-25 16:20:52

SET TimeZone = 'Asia/Ho_Chi_Minh';
SELECT * FROM ev;
--  2023-09-25 16:20:52.123457+07  | 2023-09-25 16:20:52
```

Three things to notice:

1. `at_tz` is the same moment, just displayed differently per session.
2. `at_local` **silently drops the `+07:00`**: no error, no warning. When you read it back, nobody knows whose 16:20 it is.
3. The `.123456789` fraction (nanoseconds) is **rounded** to `.123457`: PostgreSQL keeps microseconds only.

:::pitfall[A PostgreSQL `timestamp` column silently drops the offset]{level=mid}
Writing `'2023-09-25T16:20:52+07:00'` into a `timestamp` (without time zone) column stores `2023-09-25 16:20:52`; the offset is discarded without any error or warning. If the application sometimes writes UTC and sometimes Vietnam time into the same column, the data becomes impossible to untangle. When you compare `timestamp` with `timestamptz`, PostgreSQL casts using the session `TimeZone`, so query results change with connection settings. Rule: moments always go in `timestamptz`; use `timestamp` only for wall-clock values that have a zone id column next to them.
:::

:::tradeoff[PostgreSQL `timestamptz` or `timestamp`]{level=mid}
- **`timestamptz`**: stores a UTC moment in the same 8 bytes as `timestamp`, and compares and sorts correctly wherever the client is. Display depends on the session `TimeZone`, and so do operations like `::date` and `date_trunc`.
- **`timestamp`**: stores the wall-clock value with no conversion. A good fit for pure wall-clock data (future appointments with a zone id column, a train ticket printed in local time). Using it for moments means relying on an unwritten "this is UTC" assumption, and one day that assumption will be broken.
Default for every `*_at` column: `timestamptz`. The PostgreSQL wiki's "Don't Do This" page says the same. The storage size is identical, so there's no "saving space" argument for `timestamp` on moments.
:::

### 2.1 What the session `TimeZone` affects

The session `TimeZone` decides how a `timestamptz` turns into a local date and time. Same moment, different session, different date:

```sql
SET TimeZone = 'UTC';              SELECT '2024-06-09T20:00:00Z'::timestamptz::date;  -- 2024-06-09
SET TimeZone = 'Asia/Ho_Chi_Minh'; SELECT '2024-06-09T20:00:00Z'::timestamptz::date;  -- 2024-06-10
```

And `interval '1 day'` on a `timestamptz` follows the session's calendar too (a DST change in Paris):

```sql
SET TimeZone = 'Europe/Paris';
SELECT '2024-03-30 09:00'::timestamptz + interval '1 day'    AS plus_day,  -- 2024-03-31 09:00:00+02
       '2024-03-30 09:00'::timestamptz + interval '24 hours' AS plus_24h;  -- 2024-03-31 10:00:00+02
-- With TimeZone = 'UTC' both columns give the same result
```

Where does the session `TimeZone` come from? PgJDBC sends **the JVM's default time zone** as the session `TimeZone` when it connects. So the same `SELECT now()::date` run from the app (JVM in UTC) and from DBeaver on your laptop (JVM in Asia/Ho_Chi_Minh) returns different dates between midnight and 7 a.m.

:::pitfall[Filtering by day with `created_at::date` depends on the session and skips the index]{level=mid}
`WHERE created_at::date = '2024-06-10'` has two problems. First, "10 June" is computed in the session `TimeZone`, so a report run from the app (UTC) and one run from a developer machine (Vietnam time) return different numbers. Second, wrapping the column in an expression stops a B-tree index on `created_at` from being used (the predicate isn't sargable). Write a half-open range with explicit offsets instead: `WHERE created_at >= '2024-06-10T00:00+07:00' AND created_at < '2024-06-11T00:00+07:00'`. Whose day it is should be decided in code (the shop's or the user's time zone), not by connection settings. On PostgreSQL 12+, if you have to group by day, use `date_trunc('day', created_at, 'Asia/Ho_Chi_Minh')` so the zone is explicit.
:::

`AT TIME ZONE` converts in both directions, and the direction is easy to get wrong:

| Expression | Result | Meaning |
| --- | --- | --- |
| `timestamptz AT TIME ZONE 'Europe/Paris'` | `timestamp` | "At this moment, what does a clock in Paris show?" |
| `timestamp AT TIME ZONE 'Europe/Paris'` | `timestamptz` | "If this wall-clock value is in Paris, which moment is it?" |

And a reminder from part 1: in PostgreSQL, `AT TIME ZONE '+07:00'` or `SET TIME ZONE '+07:00'` means **UTC−7** (the POSIX convention). Use IANA zone names.

### 2.2 Migrating a legacy `timestamp` column to `timestamptz`

A legacy system stores `created_at timestamp` in Vietnam time. The conversion has to say explicitly which region the old data belongs to:

```sql
ALTER TABLE legacy
  ALTER COLUMN created_at TYPE timestamptz
  USING created_at AT TIME ZONE 'Asia/Ho_Chi_Minh';
-- 2024-06-10 08:00:00 (Vietnam time)  ->  2024-06-10 01:00:00+00
```

This rewrites the whole table under an `ACCESS EXCLUSIVE` lock. For large tables, use expand/contract: add a new column, backfill it in batches, switch the app to read the new column, then drop the old one. (PostgreSQL 12+ can change `timestamp` to `timestamptz` without a rewrite, but only when the session is in UTC and there's no `USING` clause, which is only correct if the old data was already UTC.)

## 3. MySQL: `TIMESTAMP` and `DATETIME`

MySQL has two types with almost opposite behaviour:

| | `TIMESTAMP` | `DATETIME` |
| --- | --- | --- |
| What it stores | A UTC moment; converted from the session `time_zone` to UTC on write and back on read | The wall-clock value as is, no conversion |
| Range | `1970-01-01 00:00:01` to `2038-01-19 03:14:07` UTC | `1000-01-01` to `9999-12-31` |
| Fractional seconds | `TIMESTAMP(0..6)`, default 0 | `DATETIME(0..6)`, default 0 |
| Good for | Moments, if you're sure they're before 2038 | Moments stored in UTC by convention, far-future dates, wall-clock values |

Run on MySQL 8.4:

```sql
SET time_zone = '+00:00';
CREATE TABLE ev (id int, ts TIMESTAMP(6) NULL, dt DATETIME(6), dt0 DATETIME, dt3 DATETIME(3));
INSERT INTO ev VALUES (1, '2023-09-25 09:20:52.123456', '2023-09-25 09:20:52.123456',
                          '2023-09-25 09:20:52.6', '2023-09-25 09:20:52.1239');
SELECT * FROM ev;
-- ts: 2023-09-25 09:20:52.123456  dt: 2023-09-25 09:20:52.123456
-- dt0: 2023-09-25 09:20:53        dt3: 2023-09-25 09:20:52.124

SET time_zone = '+07:00';
SELECT ts, dt FROM ev;
-- ts: 2023-09-25 16:20:52.123456   (converted per session)
-- dt: 2023-09-25 09:20:52.123456   (unchanged)

INSERT INTO ev (id, ts) VALUES (3, '2038-01-19 03:14:08');  -- with session +00:00
-- ERROR 1292 (22007): Incorrect datetime value: '2038-01-19 03:14:08' for column 'ts'
```

Note that in MySQL, offsets in `time_zone` and `CONVERT_TZ` follow the ISO convention (`'+07:00'` is UTC+7), the opposite of PostgreSQL. `CONVERT_TZ` with zone names (`'Asia/Ho_Chi_Minh'`) only works once MySQL's time zone tables are loaded (`mysql_tzinfo_to_sql`); the official Docker image has them, but many other installations don't, and the function then returns `NULL` without an error.

:::tradeoff[MySQL `TIMESTAMP` or `DATETIME` for moments]{level=mid}
- **`TIMESTAMP`**: converts automatically per session `time_zone`, so clients in other zones read their own local time; 4 bytes (plus the fraction). But it runs out at `2038-01-19 03:14:07` UTC, and what you read depends on session settings, so two services configured differently see two different times for the same row.
- **`DATETIME`**: no 2038 limit, no implicit conversion; in exchange the database doesn't know whose clock the value is, so every client must follow one convention (usually "always UTC") and that convention has to be enforced in the driver/ORM.
For new systems, the usual choice is `DATETIME(6)` in UTC with the driver forced to UTC, because long-lived data (contracts, loans, warranties) crosses 2038 sooner than you'd think. Use `TIMESTAMP` only when the value is always close to now (e.g. `updated_at`) and there's a plan to migrate before 2038.
:::

:::pitfall[MySQL rounds fractional seconds, so what you read back isn't what you wrote]{level=mid}
`DATETIME` and `TIMESTAMP` default to zero fractional digits, and MySQL **rounds** rather than truncates: `09:20:52.6` becomes `09:20:53` (which can roll over into the next second, minute or even day), and `.1239` in a `DATETIME(3)` becomes `.124`. Meanwhile `Instant.now()` on JDK 15+ usually has microsecond precision. The result: "save, read back, `assertEquals`" tests fail at random, optimistic locking or `updated_at` comparisons don't match, and time-based pagination cursors skip or repeat rows. To avoid it: declare the precision (`DATETIME(6)`; PostgreSQL defaults to microseconds), truncate in Java before writing (`instant.truncatedTo(ChronoUnit.MICROS)` or `MILLIS`), or enable the `TIME_TRUNCATE_FRACTIONAL` SQL mode if you want MySQL to truncate instead of round.
:::

## 4. Future appointments: store wall-clock time plus zone id

An appointment "9:00 a.m. on 1 July 2027 in Paris". If you convert it straight to an instant (`2027-07-01T07:00:00Z` under today's rules) and store that, and France drops summer time before 2027 (the European Parliament voted for exactly that in 2019), the stored instant will show up as 8:00 a.m. The user never booked 8:00.

Store what the user meant and convert when you need to:

```java
record Appointment(LocalDateTime localStart, ZoneId zone) {
    Instant startInstant() { return localStart.atZone(zone).toInstant(); }
}
new Appointment(LocalDateTime.of(2027, 7, 1, 9, 0), ZoneId.of("Europe/Paris")).startInstant();
// 2027-07-01T07:00:00Z  (under current tzdata; corrects itself once the JDK has new tzdata)
```

```sql
-- PostgreSQL
CREATE TABLE appointment (
  id          bigserial PRIMARY KEY,
  local_start timestamp   NOT NULL,   -- the wall-clock time the user chose
  time_zone   text        NOT NULL,   -- 'Europe/Paris'
  created_at  timestamptz NOT NULL DEFAULT now()
);
```

When you need to query by moment (a job that sends reminders an hour before), you can add a precomputed `start_at timestamptz` column for indexing, and **recompute** it for future appointments whenever tzdata is updated.

:::tradeoff[Future appointments: store an instant or wall-clock time plus zone id]{level=senior}
- **Store an instant** (`timestamptz`): simple, and easy to query and index by moment; correct for anything that has happened or will happen within days. But if the region's time zone rules change before the appointment, the displayed time drifts away from what the user chose.
- **Store wall-clock time plus zone id**: preserves the user's intent ("9:00 in Paris") whatever the rules do; the price is converting when you query by moment, handling times that fall into DST gaps or overlaps, and validating zone ids.
The usual combination: wall-clock time plus zone id as the source of truth, a precomputed instant column for indexing and scheduling, and a job that recomputes it for future appointments after every tzdata update. Things that have already happened (`created_at`, `paid_at`) are always stored as instants.
:::

## 5. JDBC, Hibernate and drivers

**JDBC 4.2** requires drivers to support `LocalDate`, `LocalTime`, `LocalDateTime`, `OffsetTime` and `OffsetDateTime` through `setObject`/`getObject`. `Instant` is **not** on the mandatory list. With plain JDBC on PostgreSQL, write `timestamptz` as an `OffsetDateTime` in UTC:

```java
ps.setObject(1, instant.atOffset(ZoneOffset.UTC));               // write timestamptz
Instant read = rs.getObject("paid_at", OffsetDateTime.class).toInstant();
```

Avoid `java.sql.Timestamp`: it converts through the JVM's default time zone and is a classic source of shifted times.

**Hibernate 6 / Spring Boot 3**: `Instant` is the safest type for moments because it carries no local time at all. Settings worth having:

```yaml
spring:
  jpa:
    properties:
      hibernate.jdbc.time_zone: UTC     # normalise when binding/reading temporal types
  jackson:
    time-zone: UTC                       # affects java.util.Date and offset normalisation on read
```

For types with an offset (`OffsetDateTime`, `ZonedDateTime`), Hibernate 6 has `@TimeZoneStorage` and the `hibernate.timezone.default_storage` setting to decide whether to normalise to UTC or keep the offset in a separate column; the defaults have changed between versions, so look at the DDL Hibernate generates and write a write-then-read test rather than guessing.

**MySQL Connector/J 8.0.23+** has the `connectionTimeZone` (formerly `serverTimezone`), `forceConnectionTimeZoneToSession` and `preserveInstants` properties. A safe setup when both app and database follow a UTC convention:

```text
jdbc:mysql://db:3306/app?connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true
```

Combined with a JVM running in UTC (part 1), every layer speaks the same language.

## 6. JSON: ISO 8601, Jackson and JavaScript

### 6.1 ISO 8601 strings or epoch numbers

:::tradeoff[ISO 8601 strings or epoch numbers in a JSON API]{level=mid}
- **RFC 3339 strings** (`"2023-09-25T09:20:52.342Z"`): human-readable when debugging and in logs, unambiguous about unit and region because they carry an offset, and sortable as text when the offset and length are the same. A few more bytes, and clients have to parse them.
- **Epoch numbers** (`1695633652342`): compact, fast to compare, no parsing; but the unit isn't self-describing (seconds or milliseconds?), they're unreadable to humans, and JavaScript only represents integers exactly up to 2^53 (enough for today's milliseconds and microseconds, not for nanoseconds at about 1.7 × 10^18).
Default for public APIs: RFC 3339 strings in UTC (`Z`) for moments and `"2023-10-01"` for dates. If you must use numbers (performance, IoT devices), put the unit in the field name (`createdAtMs`) and document it in the OpenAPI spec.
:::

### 6.2 Jackson: real runs with 2.18

```java
public record Booking(Instant createdAt, LocalDate checkin, OffsetDateTime paidAt) {}

Booking b = new Booking(Instant.parse("2023-09-25T09:20:52.342Z"), LocalDate.of(2023, 10, 1),
                        OffsetDateTime.parse("2023-09-25T16:20:52+07:00"));
```

| ObjectMapper setup | Result |
| --- | --- |
| `new ObjectMapper()` (no module) | `InvalidDefinitionException: Java 8 date/time type java.time.Instant not supported by default: add Module "jackson-datatype-jsr310"` |
| `+ JavaTimeModule` | `{"createdAt":1695633652.342000000,"checkin":[2023,10,1],"paidAt":1695633652.000000000}` |
| `+ JavaTimeModule`, `WRITE_DATES_AS_TIMESTAMPS` disabled | `{"createdAt":"2023-09-25T09:20:52.342Z","checkin":"2023-10-01","paidAt":"2023-09-25T16:20:52+07:00"}` |

The middle row is the trap: register the module but forget to disable `WRITE_DATES_AS_TIMESTAMPS`, and an `Instant` becomes fractional seconds while a `LocalDate` becomes the array `[2023,10,1]`. Spring Boot 3 registers `JavaTimeModule` and disables `WRITE_DATES_AS_TIMESTAMPS` for the `ObjectMapper` it builds; the trap appears when someone writes `new ObjectMapper()` themselves (in a test, a Kafka serializer, an internal library). Jackson 3 (used by Spring Boot 4) builds `java.time` support into databind; even so, keep a serialisation test for your date formats.

Reading has traps too (real output):

```java
// A Spring Boot-like mapper reading "paidAt":"2023-09-25T16:20:52+07:00"
read.paidAt();  // 2023-09-25T09:20:52Z   (the +07:00 offset is normalised to UTC)

// With ADJUST_DATES_TO_CONTEXT_TIME_ZONE disabled, the offset is kept
read.paidAt();  // 2023-09-25T16:20:52+07:00

// A string without 'T' or an offset, for an Instant
"createdAt":"2023-09-25 09:20:52"  // InvalidFormatException
```

:::pitfall[Jackson normalises an `OffsetDateTime`'s offset to UTC when reading JSON]{level=mid}
With `DeserializationFeature.ADJUST_DATES_TO_CONTEXT_TIME_ZONE` enabled (the default), Jackson converts `OffsetDateTime`/`ZonedDateTime` values read from JSON into the context time zone (UTC unless configured): `"2023-09-25T16:20:52+07:00"` becomes `2023-09-25T09:20:52Z`. The moment is still right, but the fact that "the customer paid at 16:20 their time" is lost, and `equals` against the original returns `false`. If the offset matters to the business, disable the feature (`spring.jackson.deserialization.adjust-dates-to-context-time-zone=false`) or receive the zone id as a separate field. If you don't need the offset, use `Instant` to make the intent clear.
:::

### 6.3 JavaScript `Date` on the client

- `new Date("2023-09-25")` (date only) is parsed as **UTC midnight**, so in the US it displays as the 24th. `new Date("2023-09-25T09:20:52")` (date and time, no offset) is parsed as **the browser's local time**. Two different rules in the same function.
- So the backend should always send moments **with an offset** (`Z`), and send calendar dates (birth dates, check-in dates) as `"2023-09-25"` so the frontend treats them as dates instead of turning them into a `Date` and formatting them back.
- JavaScript's `Date` has only milliseconds; microseconds from the backend are cut off. If the frontend sends that value back as a key (a cursor, an optimistic lock), it won't match the microsecond value in the database. Truncate to milliseconds in the backend before returning it, or use opaque cursors instead of raw timestamps.

A suggested API convention (put it in your API docs, see [Designing REST APIs with Spring Boot](/en/posts/thiet-ke-rest-api-spring-boot)):

| Kind | JSON format | Example |
| --- | --- | --- |
| Moment | RFC 3339, UTC, milliseconds | `"2023-09-25T09:20:52.342Z"` |
| Calendar date | `yyyy-MM-dd` | `"2023-10-01"` |
| Wall-clock time + region | Two fields | `"localStart": "2027-07-01T09:00:00", "timeZone": "Europe/Paris"` |
| Duration | ISO 8601 duration or a number with a unit | `"PT30M"` or `"timeoutSeconds": 1800` |

## Exercises

### Exercise 1: Choose column types

*Task (paraphrased):* Choose PostgreSQL and MySQL column types for: (a) when an order was created, (b) a customer's birth date, (c) a doctor's appointment next year in Singapore, (d) a branch's daily opening time, (e) the end date of a 30-year contract.

*Solution:*

| Field | PostgreSQL | MySQL | Why |
| --- | --- | --- | --- |
| (a) `created_at` | `timestamptz` | `DATETIME(6)` in UTC | A moment |
| (b) `birth_date` | `date` | `DATE` | A calendar date, not a moment (remember `Asia/Ho_Chi_Minh` was +08:00 in 1970) |
| (c) appointment | `timestamp` + `time_zone text` (+ a precomputed `start_at timestamptz` if you need an index) | `DATETIME` + `VARCHAR(64)` | A future wall-clock value; preserve the user's intent |
| (d) opening time | `time` + the branch's `time_zone` | `TIME` + `VARCHAR(64)` | Repeats daily, in local time |
| (e) end date | `date` (or `timestamptz` if the contract specifies an exact time) | `DATE` / `DATETIME(6)` | Beyond 2038, so **not** MySQL `TIMESTAMP` |

### Exercise 2: A save-and-reload test that fails now and then

*Task (paraphrased):* An integration test saves an entity with `Instant createdAt = Instant.now()` to MySQL, reads it back and calls `assertEquals`. It's green on one person's machine and randomly red on CI. Find the cause and fix it.

*Solution:* The column is `DATETIME` (no fractional digits) or `DATETIME(3)`, while `Instant.now()` has microseconds; MySQL rounds, so the value read back differs (sometimes it's even the next second). "Now and then" because it depends on the random fraction. Fix both sides: declare the column as `DATETIME(6)` (or deliberately accept millisecond precision) and truncate in code before saving; in tests use `Clock.fixed` so values are deterministic:

```java
Instant createdAt = Instant.now(clock).truncatedTo(ChronoUnit.MICROS); // matches DATETIME(6) and timestamptz
```

A real simulation: `2024-06-10T08:00:00.123789Z` into a 3-digit column becomes `.124`, so `equals` is `false`; `truncatedTo(MILLIS)` gives a stable `.123`.

### Exercise 3: Migrate MySQL data stored in Vietnam time

*Task (paraphrased):* The `orders.created_at DATETIME` column stores Vietnam time. The team decides to normalise to UTC. Write the plan.

*Solution:*

1. Add a new column `created_at_utc DATETIME(6) NULL`.
2. Backfill in batches by primary key (avoid one huge `UPDATE` that locks the table and bloats the undo log):

```sql
UPDATE orders
SET created_at_utc = CONVERT_TZ(created_at, '+07:00', '+00:00')
WHERE id BETWEEN ? AND ? AND created_at_utc IS NULL;
```

   Vietnam has no DST, so the fixed `+07:00` offset is safe here; for zones with DST use zone names (which need the time zone tables loaded) or do it in Java with `ZoneId`. Watch out for data from before mid-1975 (if any) in the south, which was +08:00.
3. The app writes both columns (dual write), then switches to reading the new one; compare report numbers before and after.
4. Drop the old column and rename the new one. Set Connector/J `connectionTimeZone=UTC` and run the JVM in UTC so new data doesn't regress.

## Interview questions

### Junior

:::interview[Does PostgreSQL's `timestamptz` store a time zone?]{level=junior}
No. It stores a UTC moment (microseconds). On write, a value with an offset is converted to UTC and a value without one is interpreted in the session `TimeZone`; on read, it's displayed in the session `TimeZone`. If you need to remember the original zone (the user's, say), store the zone id in a separate column.
:::

:::interview[Which column type should `created_at` use?]{level=junior}
PostgreSQL: `timestamptz`. MySQL: `DATETIME(6)` with an always-UTC convention enforced in the driver, or `TIMESTAMP(6)` if the 2038 limit is acceptable. In Java, `Instant`. Not `timestamp` without time zone, and not `DATETIME` without a clear UTC convention, because nobody can tell whose clock the value is.
:::

:::interview[Which format should an API use for dates and times?]{level=junior}
Moments: RFC 3339 strings with an offset, usually UTC, e.g. `"2023-09-25T09:20:52.342Z"`. Calendar dates: `"2023-10-01"`. Not display formats like `25/09/2023` or `Date#toString`. Displaying in the user's local time is the frontend's job.
:::

### Mid

:::interview[How do MySQL `TIMESTAMP` and `DATETIME` differ?]{level=mid}
`TIMESTAMP` stores UTC and converts per the session `time_zone` on write and read, with a range from 1970 to 2038-01-19 03:14:07 UTC. `DATETIME` stores the value as is with no conversion, from the year 1000 to 9999. Both default to zero fractional digits and round the fraction. For data that may go past 2038, or when you want no implicit conversion, use `DATETIME(6)` with a UTC convention.
:::

:::interview[Why is `WHERE created_at::date = '2024-06-10'` a poor filter?]{level=mid}
Two reasons. The "date" is computed in the session `TimeZone` (which PgJDBC sets from the JVM's zone), so the same query returns different results depending on who runs it. And wrapping the column in an expression stops a B-tree index on `created_at` from being used. Write a half-open range with explicit offsets: `created_at >= '2024-06-10T00:00+07:00' AND created_at < '2024-06-11T00:00+07:00'`.
:::

:::interview[A save-and-reload test on an `Instant` sometimes isn't equal. Why?]{level=mid}
`Instant.now()` may have micro- or nanoseconds; PostgreSQL keeps microseconds (rounding the nanos), and MySQL keeps whatever the column precision is (default 0) and rounds. So the value read back differs from the one written. Fix: declare column precision explicitly, `truncatedTo` in code before writing, and use `Clock.fixed` in tests.
:::

:::interview[Spring Boot returns a `LocalDate` as `[2023,10,1]`. What happened?]{level=mid}
The `ObjectMapper` in use has `JavaTimeModule` registered but `WRITE_DATES_AS_TIMESTAMPS` still enabled, usually because someone created `new ObjectMapper()` or overrode Boot's bean without the builder. Boot disables that feature by default. Fix: use the Spring-managed `ObjectMapper` (or `Jackson2ObjectMapperBuilder`), or disable `SerializationFeature.WRITE_DATES_AS_TIMESTAMPS`; add a serialisation test for DTOs with dates.
:::

### Senior

:::interview[Design storage for future appointments in a multi-country booking app.]{level=senior}
The source of truth is the wall-clock time the user chose plus an IANA zone id (`timestamp` + `text` in PostgreSQL), because time zone rules may change before the appointment. Add a precomputed `start_at timestamptz` column for indexing, reminder scheduling and time-range queries, with a job that recomputes it for future appointments after every tzdata update. Validate zone ids on input. Handle times that fall into DST gaps or overlaps with an explicit policy (shift past the gap, pick the earlier offset in an overlap) and tell the user. The API returns both the local time with zone and the instant.
:::

:::interview[You find a MySQL system whose `DATETIME` columns mix UTC and Vietnam time. What do you do?]{level=senior}
First stop the bleeding: force the JVM and Connector/J to UTC (`connectionTimeZone=UTC`, `forceConnectionTimeZoneToSession=true`) so new data is consistent, and record when that was deployed. Then classify existing data by writer and by time period (which service and version wrote which zone), using reference data such as logs with instants or time-based IDs to determine the offset. Migrate with expand/contract: a new `DATETIME(6)` UTC column, a batched backfill with `CONVERT_TZ`, dual writes, report reconciliation, then drop the old column. Write an ADR for the convention and add write-then-read integration tests.
:::

:::interview[Why can Jackson lose information when reading an `OffsetDateTime`, and how do you decide what to do?]{level=senior}
`ADJUST_DATES_TO_CONTEXT_TIME_ZONE` is enabled by default, so the offset in the JSON is normalised to the context time zone (UTC): the moment is still correct, but the original offset is gone. Decide based on the business need: if you only need the moment, use `Instant` in the DTO to make that explicit; if the user's offset or region matters (invoices printed in local time, behaviour analysis by hour of day), disable the feature or receive the zone id as a separate field and store it separately, since `timestamptz` doesn't keep the offset either.
:::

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

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
