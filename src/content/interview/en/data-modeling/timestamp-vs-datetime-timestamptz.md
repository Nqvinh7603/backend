---
title: "How should you store points in time: TIMESTAMP, DATETIME or timestamptz?"
level: junior
access: pro
order: 310
subtopic: time-data
tags: [date-time, timezone, data-types]
posts: [luu-ngay-gio-trong-database-va-json, json-ddl-online-kieu-du-lieu-va-view]
related: [java-time-api-serialization-jackson, future-appointments-timezone-recurring]
quiz:
  question: "You need orders created on Dec 1 Vietnam time from an indexed `timestamptz` column. Which condition is correct?"
  options:
    - "`created_at >= '2026-12-01 00:00+07' AND created_at < '2026-12-02 00:00+07'`"
    - "`date(created_at) = '2026-12-01'`, since the result ignores time zones"
    - "`date(created_at AT TIME ZONE 'UTC') = '2026-12-01'`, since the DB stores UTC"
    - "`created_at::text LIKE '2026-12-01%'` so the index still applies"
  answer: 0
  why: "A half-open range with an offset uses the index and ignores the session time zone. `date(created_at)` depends on the session time zone and loses the index; a UTC day is 7 hours off the Vietnam day."
  wrong:
    - "`date(created_at)` uses the session time zone, so the result changes with configuration, and wrapping the column loses the index."
    - "A UTC day is 7 hours off the Vietnam day: it covers 07:00 on 1 Dec to 07:00 on 2 Dec, Vietnam time."
    - "Casting the column to text wraps it in a function, so the plain index is not used, and the string depends on the session time zone."
---

## Short answer

Store a UTC instant: `timestamptz` in PostgreSQL, `DATETIME(6)` with a UTC convention in MySQL, `Instant` in Java. `timestamptz` doesn't keep a time zone. It converts to UTC on write and to the session's time zone on read.

```mermaid
flowchart TD
  J["Java Instant"] -->|"write: convert to UTC"| D["timestamptz<br/>stores UTC instant"]
  D -->|"read: session TimeZone"| O["10:00+07:00"]
  D -->|"filter by day"| F["Half-open range<br/>with offset"]
```

**3 points to say:**

1. Store a UTC instant.
2. MySQL `TIMESTAMP` expires in 2038.
3. Filter days with half-open ranges.

## 1. What `timestamptz`, `TIMESTAMP` and `DATETIME` store

An order is placed at 00:30 on December 1 in Vietnam, which is 17:30 on November 30 in UTC. A `timestamptz` column keeps that exact moment, and anyone reading with a `+07` session sees 00:30 again. A `timestamp` without time zone keeps only the numbers on the clock, and later nobody can tell whose clock it was.

MySQL's `TIMESTAMP` does convert to UTC, but it only reaches January 19, 2038. So choose `DATETIME(6)` and agree as a team to write UTC. Leave out the `(6)` and fractions are rounded to the second.

## 2. Filtering orders by a Vietnam calendar day

`WHERE date(created_at) = '2026-12-01'` works out the day in the connection's time zone. With a UTC session, the 00:30 order above falls on November 30. Wrapping the column in a function also means a plain index can't be used. Spell out both ends with an offset:

```sql
WHERE created_at >= '2026-12-01T00:00+07:00'
  AND created_at <  '2026-12-02T00:00+07:00'
```

## 3. Fixing a column that mixes UTC and Vietnam time

1. Stop new bad data: set `-Duser.timezone=UTC` on the JVM and `connectionTimeZone=UTC` on the MySQL driver.
2. Sort old rows by the service or version that wrote them.
3. Add a new UTC column, copy and convert in batches, reconcile, and only then drop the old one.

## Follow-up questions

- **What about future appointments?** Store local time with a zone id, because time zone rules can change before the date.
- **Exactly 7 hours off: what do you check first?** `SHOW TimeZone` in the PostgreSQL session and the JVM's `-Duser.timezone`.
- **Trap:** Believing `timestamptz` remembers which zone the customer was in. The original offset is gone at write time; if you need it, store a zone id in its own column.
