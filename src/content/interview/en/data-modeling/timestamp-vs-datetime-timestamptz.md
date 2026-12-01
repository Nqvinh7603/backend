---
title: "How should you store points in time: TIMESTAMP, DATETIME or timestamptz?"
level: junior
access: pro
order: 310
subtopic: time-data
tags: [date-time, timezone, data-types]
posts: [luu-ngay-gio-trong-database-va-json, json-ddl-online-kieu-du-lieu-va-view]
related: [java-time-api-serialization-jackson, future-appointments-timezone-recurring]
---

## Short answer

**System moments** are stored as **one UTC instant**: PostgreSQL `timestamptz`, MySQL `DATETIME(6)` with a UTC convention, Java `Instant`. `timestamptz` **stores no time zone**: it converts to UTC on write and to the session `TimeZone` on read.

```mermaid
flowchart TD
  J["Java Instant"] -->|"write: convert to UTC"| D["timestamptz<br/>stores UTC instant"]
  D -->|"read: session TimeZone"| O["10:00+07:00"]
  D -->|"filter by day"| F["Half-open range<br/>with offset"]
```

**3 points to say:**

1. Moments: a **UTC instant** (`timestamptz`, `DATETIME(6)` in UTC, `Instant`); `timestamptz` **doesn't remember the original offset**.
2. MySQL **`TIMESTAMP` runs out in 2038**; declare **`(6)`** for microseconds.
3. Filter days with a **half-open range with an offset**, not `date(created_at)` (session-timezone dependent, loses the index).

## 1. How do MySQL `TIMESTAMP` and `DATETIME` differ?

| Aspect | `TIMESTAMP` | `DATETIME` |
|---|---|---|
| Stores | UTC, converted by the session `time_zone` | The value as is, no zone |
| Range | 1970 → 2038-01-19 03:14:07 UTC | Year 1000 → 9999 |
| Size | 4 bytes (+ fraction) | 5 bytes (+ fraction) |

Both default to **0 fractional digits and round**: declare `(6)` if you need microseconds.

## 2. What about PostgreSQL?

- **`timestamptz`**: microseconds in UTC. Values with an offset are converted to UTC; values without one are read in the session `TimeZone`.
- **`timestamp`** (without time zone): just "wall-clock time", fine for deliberate local times, **not for instants**.

## 3. How do you filter by day correctly?

`WHERE date(created_at) = '2024-06-10'` both **depends on the session time zone** (pgjdbc sets it from the JVM) and **wraps the column, losing the index**. Write a half-open range with an explicit offset:

```sql
WHERE created_at >= '2024-06-10T00:00+07:00'
  AND created_at <  '2024-06-11T00:00+07:00'
```

## 4. How do you fix data that mixes UTC and local time?

1. **Stop the damage**: force JVM and driver to UTC (Connector/J `connectionTimeZone=UTC`, `forceConnectionTimeZoneToSession=true`).
2. **Classify** old data by the service/version that wrote it.
3. **Expand/contract**: a new UTC column, batched backfill with `CONVERT_TZ`, dual writes, reconciliation, drop the old column.

## Follow-up questions

- **What about future appointments?** Store local time + zone id, not just an instant.
- **Debugging a 7-hour shift, what do you check?** `SHOW time_zone` / `SHOW TimeZone` and `-Duser.timezone`; write the time convention as an ADR, with an integration test that writes and reads through the real driver.
- **Trap:** "`timestamptz` stores the time zone." It doesn't keep the original offset; store a zone id in its own column if needed.
