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

**System moments** are stored as **one UTC instant**: PostgreSQL `timestamptz`, MySQL `DATETIME(6)` by UTC convention, Java `Instant`. `timestamptz` **doesn't store a time zone**: it converts to UTC on write and to the session's time zone on read.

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

## 1. Why store UTC?

Like every branch setting its clocks to head-office time: comparisons and sorting never drift; anyone wanting local time converts it for display.

- **PostgreSQL**: `timestamptz` for moments; `timestamp` (without time zone) is just "wall-clock time", not suited to moments.
- **MySQL**: `TIMESTAMP` only reaches 2038-01-19; use `DATETIME(6)` by UTC convention. Declare `(6)` to keep microseconds; the default rounds to seconds.

## 2. How do you filter by day correctly?

`WHERE date(created_at) = '2026-12-01'` both **depends on the connection's time zone** and **wraps the column, losing the index**. Write a half-open range with an explicit offset:

```sql
WHERE created_at >= '2026-12-01T00:00+07:00'
  AND created_at <  '2026-12-02T00:00+07:00'
```

Taking the UTC day instead is 7 hours off the Vietnamese day.

## 3. Fixing data already mixing UTC and local time?

1. Stop the damage: force the JVM and driver to UTC (`-Duser.timezone=UTC`, `connectionTimeZone=UTC`).
2. Classify old data by the service or version that wrote it.
3. Add a new UTC column, copy and convert in batches, reconcile, then drop the old column.

## Follow-up questions

- **Future appointments?** Store local time + zone id, not just an instant.
- **Debugging a 7-hour offset: what do you check?** The DB session time zone (`SHOW TimeZone`) and the JVM's `-Duser.timezone`.
- **Trap:** "`timestamptz` stores the time zone." It doesn't remember the original offset; store a zone id in a separate column if needed.
