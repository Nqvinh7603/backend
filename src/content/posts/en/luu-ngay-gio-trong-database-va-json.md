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

Correct Java code can still write wrong data, because the database, driver, ORM, JSON and frontend each have their own idea of time. Read part 1, [Epoch, time zones and java.time](/en/posts/datetime-timezone-cho-backend), first: an `Instant` is a global moment, a `LocalDateTime` is a wall-clock value that belongs to no region.

:::summary
- Store a moment (`created_at`, `paid_at`) as an instant; a future appointment as wall-clock time plus zone id.
- PostgreSQL: `timestamptz` **doesn't store a time zone**, it stores UTC; `timestamp` silently drops the offset.
- MySQL: `TIMESTAMP` converts per session and expires in 2038; new systems use `DATETIME(6)` in UTC.
- Both databases **round** fractional seconds, so save-and-reload tests fail at random.
- JSON: RFC 3339 strings with `Z`; trap #1 is a hand-made `new ObjectMapper()`.

**Picture it:** a moment is a lightning flash everyone sees at once; a wall-clock value is the promise "9 a.m. in Paris", meaningful only once you know Paris's clock rules.
:::

**At a glance:**

```mermaid
flowchart TD
  A{"What is the data?"} -->|"Instant in time"| B["Store as UTC"]
  A -->|"Future appointment"| C["Wall time + zone id"]
  B --> D["PostgreSQL: timestamptz"]
  B --> E["MySQL: DATETIME(6) in UTC"]
  C --> F["Instant: precomputed column"]
  D --> G["JVM, Hibernate, driver all UTC"]
  E --> G
  G --> H["JSON: RFC 3339 with Z"]
```

::::sheet
### Moments versus wall-clock time
A **moment** (`created_at`, `paid_at`) is the same for the whole world; a **wall-clock value** ("meeting at 9:00 in Paris", opening hours) belongs to a place. Storing the wrong kind causes most bugs.

| Data | PostgreSQL | Java |
| --- | --- | --- |
| `created_at`, `paid_at` | `timestamptz` | `Instant` |
| Birth date, check-in | `date` | `LocalDate` |
| Future appointment | `timestamp` + zone id | `LocalDateTime` + `ZoneId` |

### PostgreSQL: misleading names
`timestamptz` **does not store a time zone**: it converts to UTC on write and displays in the session `TimeZone` on read. `timestamp` silently **drops the offset**.

```sql
INSERT INTO ev VALUES (1,
  '2023-09-25T16:20:52.123456789+07:00',
  '2023-09-25T16:20:52+07:00');
-- at_tz:    2023-09-25 09:20:52.123457+00
-- at_local: 2023-09-25 16:20:52  (+07 lost)
```

### MySQL: TIMESTAMP or DATETIME
`TIMESTAMP` stores UTC and converts per session, but **runs out in 2038**. New systems usually pick `DATETIME(6)` in UTC, with UTC enforced in the driver.

- Both default to zero fractional digits and **round**: `.6` becomes the next second.
- Result: save-and-reload tests fail at random.
- Fix: declare `DATETIME(6)`, `truncatedTo(MICROS)` before writing.
- Connector/J: `connectionTimeZone=UTC` + `forceConnectionTimeZoneToSession`.

### Future appointments
Store the intent "9:00 in Paris" together with a **zone id**. A precomputed instant goes wrong if the time zone rules change before the date.

```mermaid
flowchart TD
  A["User picks 9:00, Europe/Paris"] --> B["Store local_start + time_zone"]
  B --> C["Precompute start_at timestamptz"]
  C --> D["Index, reminder job"]
  E["tzdata update"] --> F["Job recomputes start_at"]
  F --> C
```

### JSON and Jackson
Send moments as **RFC 3339** strings with `Z`, calendar dates as `"2023-10-01"`. The trap is a hand-made `ObjectMapper`.

| Setup | Output |
| --- | --- |
| `new ObjectMapper()` | Error: `Instant` not supported |
| `+ JavaTimeModule` | `1695633652.342`, `[2023,10,1]` |
| `+` disable `WRITE_DATES_AS_TIMESTAMPS` | `"2023-09-25T09:20:52.342Z"` |

### Remember
- Every layer speaks UTC: JVM, Hibernate, driver, JSON.
- PostgreSQL `*_at` columns are always `timestamptz`.
- Future appointments: wall-clock time plus zone id is the truth.
- Filter by day with a half-open range and offset, not `::date`.
### Interview points
- Does `timestamptz` store a time zone? → No, it stores UTC; keep zone id separately.
- MySQL `TIMESTAMP` vs `DATETIME`? → TIMESTAMP converts per session, only until 2038.
- Why does `LocalDate` become `[2023,10,1]`? → Hand-made mapper, `WRITE_DATES_AS_TIMESTAMPS` still on.
### Common mistakes
- Using `java.sql.Timestamp`, which shifts through the JVM default time zone.
- Writing `+07:00` in PostgreSQL `AT TIME ZONE`: it actually means UTC−7.
- JavaScript `new Date("2023-09-25")` is UTC midnight, the 24th in the US.
::::

The SQL and Java output in this post is real (PostgreSQL 17, MySQL 8.4, JDK 21, Jackson 2.18).

## 1. Timestamps and datetimes are different kinds of data

**Key idea:** a timestamp is a point on the timeline, the same for the whole world; a datetime is a calendar-and-clock value tied to a place.

| Data | Kind | PostgreSQL | MySQL | Java |
| --- | --- | --- | --- | --- |
| `created_at`, `paid_at`, event time | Moment | `timestamptz` | `DATETIME(6)` in UTC | `Instant` |
| Birth date, check-in date | Calendar date | `date` | `DATE` | `LocalDate` |
| Opening hours | Time of day | `time` | `TIME` | `LocalTime` |
| Future appointment | Wall-clock time + place | `timestamp` + `text` zone id | `DATETIME` + `VARCHAR` zone id | `LocalDateTime` + `ZoneId` |
| A user's or asset's time zone | Rules | `text` (`Asia/Ho_Chi_Minh`) | `VARCHAR(64)` | `ZoneId` |

::::deep[Examples of the two kinds]
- Two classic bugs: storing a payment moment as a time without an offset (whose time is it?), and storing a future appointment as a moment (wrong once the time zone rules change, section 4).
- **Moments**: `created_at`, `paid_at`, when an email was sent. Changing the display time zone changes the digits shown, not the moment.
- **Wall-clock time**: "meeting at 9:00 on 01/07/2027 in Paris", "the shop opens at 8:00", "born on 15/03/1990". The meaning is tied to a place (or to none).
- MySQL for moments: `TIMESTAMP(6)` also works if you're sure values stay before 2038.
::::

## 2. PostgreSQL: `timestamptz` and `timestamp`

**Key idea:** `timestamptz` doesn't store a time zone, it stores a UTC moment; `timestamp` keeps the wall-clock value and silently drops the offset.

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

`at_tz` is one moment, displayed differently; `at_local` lost `+07:00`; `.123456789` was **rounded** to `.123457` (microseconds only).

:::pitfall[A PostgreSQL `timestamp` column silently drops the offset]{level=mid}
If the app sometimes writes UTC and sometimes Vietnam time into the same column, the data is mixed for good. Moments always use `timestamptz`; `timestamp` only for wall-clock time with a zone id column next to it.
:::

:::tradeoff[PostgreSQL `timestamptz` or `timestamp`]{level=mid}
- **`timestamptz`**: compares and sorts correctly anywhere; `::date`, `date_trunc` depend on the session.
- **`timestamp`**: pure wall-clock values (appointments with a zone id, the time printed on a train ticket).

Default for every `*_at` column: `timestamptz`; both are 8 bytes, so there's nothing to save.
:::

::::deep[`timestamptz` and `timestamp` in detail]
- `timestamptz` on write: a value with an offset is converted to UTC, one without is read in the session's `TimeZone`; on read it's shown in the session's `TimeZone`. `timestamp` converts nothing.
- Both are 8 bytes; `timestamptz` has microsecond precision. The session `TimeZone` is the connection's time zone setting.
- Comparing `timestamp` with `timestamptz` casts using the session `TimeZone`, so the result depends on connection settings.
- Using `timestamp` for moments silently assumes "this is UTC", an assumption that will be broken one day. The PostgreSQL "Don't Do This" wiki also recommends `timestamptz`.
::::

### 2.1 What the session `TimeZone` affects

**Key idea:** the session `TimeZone` decides which local date and time a `timestamptz` becomes; with PgJDBC it's the JVM's default time zone.

```sql
SET TimeZone = 'UTC';              SELECT '2024-06-09T20:00:00Z'::timestamptz::date;  -- 2024-06-09
SET TimeZone = 'Asia/Ho_Chi_Minh'; SELECT '2024-06-09T20:00:00Z'::timestamptz::date;  -- 2024-06-10
```

Remember: in PostgreSQL, `AT TIME ZONE '+07:00'` or `SET TIME ZONE '+07:00'` means **UTC−7** (POSIX convention); use IANA zone names.

:::pitfall[Filtering by day with `created_at::date` depends on the session and skips the index]{level=mid}
`WHERE created_at::date = '2024-06-10'` is wrong twice: "10 June" depends on the session, and wrapping the column stops a B-tree index from being used (not sargable).

Use a half-open range with an explicit offset: `WHERE created_at >= '2024-06-10T00:00+07:00' AND created_at < '2024-06-11T00:00+07:00'`. To group by day: `date_trunc('day', created_at, 'Asia/Ho_Chi_Minh')` (PostgreSQL 12+).
:::

::::deep[Session-dependent arithmetic: `interval '1 day'` and both directions of `AT TIME ZONE`]
On a DST change day in Paris, adding "1 day" differs from adding "24 hours", because `interval '1 day'` on a `timestamptz` follows the session's calendar:

```sql
SET TimeZone = 'Europe/Paris';
SELECT '2024-03-30 09:00'::timestamptz + interval '1 day'    AS plus_day,  -- 2024-03-31 09:00:00+02
       '2024-03-30 09:00'::timestamptz + interval '24 hours' AS plus_24h;  -- 2024-03-31 10:00:00+02
-- With TimeZone = 'UTC' both columns give the same result
```

`AT TIME ZONE` converts in both directions, and the direction is easy to get wrong:

| Expression | Result | Meaning |
| --- | --- | --- |
| `timestamptz AT TIME ZONE 'Europe/Paris'` | `timestamp` | "At this moment, what does a clock in Paris show?" |
| `timestamp AT TIME ZONE 'Europe/Paris'` | `timestamptz` | "If this wall-clock value is in Paris, which moment is it?" |

`SELECT now()::date` from the app (JVM in UTC) and from DBeaver on a laptop (JVM in Asia/Ho_Chi_Minh) gives two different dates between midnight and 7 a.m.

Filtering by day: a report run from the app (UTC) and from a dev machine (Vietnam time) gives different numbers. Whose "day" it is should be decided by code, not by connection settings; three-argument `date_trunc` makes the zone explicit.
::::

### 2.2 Migrating a legacy `timestamp` column to `timestamptz`

**Key idea:** state which zone the old data is in (`USING ... AT TIME ZONE`); for large tables use expand/contract instead of one table-locking `ALTER`.

```sql
ALTER TABLE legacy
  ALTER COLUMN created_at TYPE timestamptz
  USING created_at AT TIME ZONE 'Asia/Ho_Chi_Minh';
-- 2024-06-10 08:00:00 (Vietnam time)  ->  2024-06-10 01:00:00+00
```

::::deep[Why large tables need expand/contract]
The statement above rewrites the whole table under an `ACCESS EXCLUSIVE` lock. For large tables, use expand/contract: add a new column, backfill it in batches, switch the app to read the new column, then drop the old one.

PostgreSQL 12+ can change `timestamp` to `timestamptz` without a rewrite, but only when the session is in UTC and there's no `USING` clause, which is only correct if the old data was already UTC.
::::

## 3. MySQL: `TIMESTAMP` and `DATETIME`

**Key idea:** `TIMESTAMP` stores UTC, converts with the session `time_zone` and runs out in 2038; `DATETIME` keeps the value as is. Both default to zero fractional digits and round.

| | `TIMESTAMP` | `DATETIME` |
| --- | --- | --- |
| Stores | UTC; converted with the session `time_zone` on write and read | The wall-clock value |
| Range | `1970-01-01 00:00:01` to `2038-01-19 03:14:07` UTC | `1000-01-01` to `9999-12-31` |
| Fractional seconds | `TIMESTAMP(0..6)`, default 0 | `DATETIME(0..6)`, default 0 |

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

:::tradeoff[MySQL `TIMESTAMP` or `DATETIME` for moments]{level=mid}
- **`TIMESTAMP`**: clients read their own local time automatically; but it expires in 2038, and two services with different session settings see two times for one row.
- **`DATETIME`**: no hidden conversion; every client follows the "always UTC" convention, enforced in the driver/ORM.

New systems: `DATETIME(6)` in UTC + a driver forcing UTC. Use `TIMESTAMP` only for values near now (like `updated_at`) with a plan to migrate before 2038.
:::

:::pitfall[MySQL rounds fractional seconds, so what you read back isn't what you wrote]{level=mid}
MySQL **rounds**, it doesn't truncate: `09:20:52.6` becomes `09:20:53`, `.1239` into `DATETIME(3)` becomes `.124`; `Instant.now()` on JDK 15+ usually has microseconds.

Fix: declare `DATETIME(6)`, truncate with `instant.truncatedTo(ChronoUnit.MICROS)` (or `MILLIS`), or enable the `sql_mode` `TIME_TRUNCATE_FRACTIONAL`.
:::

::::deep[Offsets, `CONVERT_TZ` and the effects of rounding]
- In MySQL, offsets in `time_zone` and `CONVERT_TZ` follow the ISO convention (`'+07:00'` is UTC+7), the **opposite** of PostgreSQL.
- `CONVERT_TZ` with a zone name (`'Asia/Ho_Chi_Minh'`) only works once the time zone tables are loaded (`mysql_tzinfo_to_sql`). The official Docker image has them; many other installs don't, and the function returns `NULL` without an error.
- `TIMESTAMP` suits moments if you're sure they stay before 2038; `DATETIME` suits moments in UTC by convention, far-future dates and wall-clock values. `TIMESTAMP` stores UTC: converted from the session `time_zone` to UTC on write and back on read.
- `TIMESTAMP` takes 4 bytes (+ fraction). Pick `DATETIME` because long-lived data (contracts, loans, warranties) crosses 2038 sooner than you think. With `DATETIME` the database doesn't know which zone a value is in.
- Rounding can carry into the next second, minute, even day. Effects: save-and-reload tests fail at random, `updated_at` comparisons (optimistic locking) don't match, time-based pagination cursors skip or repeat rows. PostgreSQL defaults to microseconds.
- Choosing types for other columns (strings, numbers, money) and a demo of `TIMESTAMP` vs `DATETIME` when changing `time_zone` on MySQL 8.4: [Schema change over time: data types](/en/posts/json-ddl-online-kieu-du-lieu-va-view).
::::

## 4. Future appointments: store wall-clock time plus zone id

**Key idea:** store the user's intent ("9:00 in Paris") with a zone id; an instant computed up front is wrong if the zone's rules change before the date.

An appointment at 9:00 on 1 July 2027 in Paris stored right away as `2027-07-01T07:00:00Z` turns into 8:00 if France drops summer time first (the EU voted on this in 2019).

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

:::tradeoff[Future appointments: store an instant or wall-clock time plus zone id]{level=senior}
- **Store an instant** (`timestamptz`): simple, easy to index; right for things that happened or happen within days.
- **Wall-clock time + zone id**: keeps the intent; you must convert, handle DST gaps/overlaps, validate zone ids.

Combine them: wall-clock time + zone id is the source of truth, plus a precomputed `start_at timestamptz` column for indexing (a reminder job 1 hour before), **recomputed** after every tzdata (IANA time zone rules) update.
:::

::::deep[Recurring appointments]
- Moments that already happened (`created_at`, `paid_at`) are always stored as instants; storing an instant for a future appointment means the displayed time drifts when rules change.
- **Recurring** appointments are a level harder: store the recurrence rule (RRULE) with local time and zone id; pre-generate occurrences within a window so "this week's calendar" is a range scan; handle occurrences that land in a nonexistent DST hour.
- Details: [Data modeling case study](/en/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich).
::::

## 5. JDBC, Hibernate and drivers

**Key idea:** every layer speaks UTC (JVM, Hibernate `jdbc.time_zone=UTC`, Connector/J); in code use `Instant`/`OffsetDateTime`, avoid `java.sql.Timestamp`.

**JDBC 4.2** doesn't require drivers to support `Instant`, so on PostgreSQL write `timestamptz` with an `OffsetDateTime` in UTC:

```java
ps.setObject(1, instant.atOffset(ZoneOffset.UTC));               // write timestamptz
Instant read = rs.getObject("paid_at", OffsetDateTime.class).toInstant();
```

With **Hibernate 6 / Spring Boot 3**, `Instant` is the safest type for moments.

```yaml
spring:
  jpa:
    properties:
      hibernate.jdbc.time_zone: UTC     # normalise when binding/reading temporal types
  jackson:
    time-zone: UTC                       # affects java.util.Date and offset normalisation on read
```

**MySQL Connector/J 8.0.23+** when the app and database both agree on UTC:

```text
jdbc:mysql://db:3306/app?connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true
```

::::deep[Offset types in Hibernate 6 and the Connector/J properties]
- JDBC 4.2 requires `LocalDate`, `LocalTime`, `LocalDateTime`, `OffsetTime`, `OffsetDateTime` through `setObject`/`getObject`.
- `java.sql.Timestamp` converts through the JVM's default time zone: the classic source of shifted times. `Instant` carries no local time.
- For `OffsetDateTime` and `ZonedDateTime`, Hibernate 6 has `@TimeZoneStorage` and the `hibernate.timezone.default_storage` setting to choose between normalising to UTC and storing the offset in a separate column. The default has changed between versions, so check the DDL Hibernate generates and write a save-and-reload test instead of guessing.
- Connector/J has three related properties: `connectionTimeZone` (formerly `serverTimezone`), `forceConnectionTimeZoneToSession`, `preserveInstants`.
::::

## 6. JSON: ISO 8601, Jackson and JavaScript

**Key idea:** send moments as RFC 3339 strings in UTC, calendar dates as `yyyy-MM-dd`; the traps are a hand-made `ObjectMapper` and JavaScript's `Date`.

### 6.1 ISO 8601 strings or epoch numbers

**Key idea:** public APIs default to RFC 3339 strings; epoch numbers only with a reason (performance, IoT), with the unit in the field name (`createdAtMs`).

::::deep[Strings vs epoch numbers in detail]
:::tradeoff[ISO 8601 strings or epoch numbers in a JSON API]{level=mid}
- **RFC 3339 strings** (`"2023-09-25T09:20:52.342Z"`): readable when debugging and in logs. Unambiguous about unit and region because they carry an offset. Sortable as text when the offset and length are the same. A few more bytes, and clients have to parse them.
- **Epoch numbers** (`1695633652342`): compact, fast to compare, no parsing. But the unit isn't self-describing (seconds or milliseconds?) and they're unreadable to humans. JavaScript only represents integers exactly up to 2^53: enough for today's milliseconds and microseconds, not for nanoseconds (about 1.7 × 10^18).

Default: RFC 3339 in UTC (`Z`) for moments and `"2023-10-01"` for dates. If you must use numbers (performance, IoT devices), put the unit in the field name (`createdAtMs`) and document it in the OpenAPI spec.
:::
::::

### 6.2 Jackson: real runs with 2.18

**Key idea:** you need `JavaTimeModule` **and** `WRITE_DATES_AS_TIMESTAMPS` disabled; Spring Boot does both, a hand-made `new ObjectMapper()` does neither.

```java
public record Booking(Instant createdAt, LocalDate checkin, OffsetDateTime paidAt) {}

Booking b = new Booking(Instant.parse("2023-09-25T09:20:52.342Z"), LocalDate.of(2023, 10, 1),
                        OffsetDateTime.parse("2023-09-25T16:20:52+07:00"));
```

| Config | `createdAt` | `checkin` |
| --- | --- | --- |
| `new ObjectMapper()` | Error: `Instant` not supported | |
| `+ JavaTimeModule` | `1695633652.342` | `[2023,10,1]` |
| `+` disable `WRITE_DATES_AS_TIMESTAMPS` | `"2023-09-25T09:20:52.342Z"` | `"2023-10-01"` |

The middle row is the trap, common wherever someone writes `new ObjectMapper()`: tests, Kafka serializers, internal libraries.

:::pitfall[Jackson normalises an `OffsetDateTime`'s offset to UTC when reading JSON]{level=mid}
`DeserializationFeature.ADJUST_DATES_TO_CONTEXT_TIME_ZONE` is on by default: `"2023-09-25T16:20:52+07:00"` becomes `2023-09-25T09:20:52Z`; "16:20 in the customer's time" is lost and `equals` returns `false`.

If the offset matters to the business, turn it off (`spring.jackson.deserialization.adjust-dates-to-context-time-zone=false`) or store the zone id separately. If not, use `Instant`.
:::

::::deep[Full output, Jackson 3 and reading: offsets get normalised, strings without `T` are rejected]
| ObjectMapper config | Result |
| --- | --- |
| `new ObjectMapper()` (no module) | `InvalidDefinitionException: Java 8 date/time type java.time.Instant not supported by default: add Module "jackson-datatype-jsr310"` |
| `+ JavaTimeModule` | `{"createdAt":1695633652.342000000,"checkin":[2023,10,1],"paidAt":1695633652.000000000}` |
| `+ JavaTimeModule`, `WRITE_DATES_AS_TIMESTAMPS` disabled | `{"createdAt":"2023-09-25T09:20:52.342Z","checkin":"2023-10-01","paidAt":"2023-09-25T16:20:52+07:00"}` |

Jackson 3 (shipped with Spring Boot 4) builds `java.time` support into databind; still keep a serialization test for date formats. Jackson converts `OffsetDateTime`/`ZonedDateTime` to the context time zone (UTC unless configured).

```java
// A Spring Boot-like mapper reading "paidAt":"2023-09-25T16:20:52+07:00"
read.paidAt();  // 2023-09-25T09:20:52Z   (the +07:00 offset is normalised to UTC)

// With ADJUST_DATES_TO_CONTEXT_TIME_ZONE disabled, the offset is kept
read.paidAt();  // 2023-09-25T16:20:52+07:00

// A string without 'T' or an offset, for an Instant
"createdAt":"2023-09-25 09:20:52"  // InvalidFormatException
```
::::

### 6.3 JavaScript `Date` on the client

**Key idea:** `Date` parses strings by two different rules and keeps only milliseconds, so the backend sends moments with `Z` and calendar dates as date strings.

| String | `Date` reads it as |
| --- | --- |
| `new Date("2023-09-25")` (date only) | **UTC midnight**, the 24th in the US |
| `new Date("2023-09-25T09:20:52")` (no offset) | **The browser's local time** |

Suggested API convention ([Designing a REST API with Spring Boot](/en/posts/thiet-ke-rest-api-spring-boot)):

| Kind | JSON format | Example |
| --- | --- | --- |
| Moment | RFC 3339, UTC, milliseconds | `"2023-09-25T09:20:52.342Z"` |
| Calendar date | `yyyy-MM-dd` | `"2023-10-01"` |
| Wall-clock time + zone | Two fields | `"localStart": "2027-07-01T09:00:00", "timeZone": "Europe/Paris"` |
| Duration | ISO 8601 duration or a number with a unit | `"PT30M"` or `"timeoutSeconds": 1800` |

::::deep[Calendar dates and microseconds on the frontend]
Microseconds from the backend get cut off, so a cursor or optimistic-lock value sent back won't match the database: truncate to milliseconds on the backend, or use opaque cursors instead of raw timestamps.

Send calendar dates (birth date, check-in) as `"2023-09-25"` so the frontend treats them as dates, not through `Date`. Put this convention in the API docs.
::::

## Exercises

### Exercise 1: Choose column types

*Task:* Choose PostgreSQL and MySQL column types for the fields below.

(a) when an order was created, (b) a customer's birth date, (c) a doctor's appointment next year in Singapore, (d) a branch's daily opening time, (e) the end date of a 30-year contract.

::::deep[Solution to Exercise 1]
| Field | PostgreSQL | MySQL | Why |
| --- | --- | --- | --- |
| (a) `created_at` | `timestamptz` | `DATETIME(6)` in UTC | A moment |
| (b) `birth_date` | `date` | `DATE` | A calendar date, not a moment (remember `Asia/Ho_Chi_Minh` was +08:00 in 1970) |
| (c) appointment | `timestamp` + `time_zone text` (+ a precomputed `start_at timestamptz` if you need an index) | `DATETIME` + `VARCHAR(64)` | A future wall-clock value; preserve the user's intent |
| (d) opening time | `time` + the branch's `time_zone` | `TIME` + `VARCHAR(64)` | Repeats daily, in local time |
| (e) end date | `date` (or `timestamptz` if the contract specifies an exact time) | `DATE` / `DATETIME(6)` | Beyond 2038, so **not** MySQL `TIMESTAMP` |
::::

### Exercise 2: A save-and-reload test that fails now and then

*Task:* An integration test saves an entity with `Instant createdAt = Instant.now()` to MySQL, reads it back and calls `assertEquals`. It's green on one person's machine and randomly red on CI. Find the cause and fix it.

::::deep[Solution to Exercise 2]
The column is `DATETIME` (no fractional digits) or `DATETIME(3)`, while `Instant.now()` has microseconds; MySQL rounds, so the value read back differs (sometimes it's even the next second). "Now and then" because it depends on the random fraction.

Fix both sides: declare the column as `DATETIME(6)` (or deliberately accept millisecond precision) and truncate in code before saving. In tests, use `Clock.fixed` so values are deterministic:

```java
Instant createdAt = Instant.now(clock).truncatedTo(ChronoUnit.MICROS); // matches DATETIME(6) and timestamptz
```

A real simulation: `2024-06-10T08:00:00.123789Z` into a 3-digit column becomes `.124`, so `equals` is `false`; `truncatedTo(MILLIS)` gives a stable `.123`.
::::

### Exercise 3: Migrate MySQL data stored in Vietnam time

*Task:* The `orders.created_at DATETIME` column stores Vietnam time. The team decides to normalise to UTC. Write the plan.

::::deep[Solution to Exercise 3]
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
::::

## Remember

- [ ] `timestamptz` doesn't store a time zone; a `timestamp` column loses the offset.
- [ ] MySQL: `TIMESTAMP` or `DATETIME(6)` in UTC, and the driver settings that go with it.
- [ ] Save-and-reload `Instant` tests fail because of rounding: truncate before writing.
- [ ] Filter by day with a half-open range with an offset, not `::date`.
- [ ] Future appointments: wall-clock time + zone id, the instant only precomputed.
- [ ] Jackson: `JavaTimeModule` + `WRITE_DATES_AS_TIMESTAMPS` off; JavaScript `Date` needs strings with `Z`.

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
