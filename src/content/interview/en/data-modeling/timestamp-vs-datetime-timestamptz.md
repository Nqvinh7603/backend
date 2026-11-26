---
title: "How should you store points in time: TIMESTAMP, DATETIME or timestamptz?"
level: junior
access: pro
order: 1010
tags: [date-time, timezone, data-types]
posts: [luu-ngay-gio-trong-database-va-json, json-ddl-online-kieu-du-lieu-va-view]
related: [java-time-api-serialization-jackson, future-appointments-timezone-recurring]
---

## Short answer

System instants (`created_at`, `paid_at`) should be stored as a UTC instant: `timestamptz` in PostgreSQL, `DATETIME(6)` in MySQL with a UTC convention enforced in the driver (or `TIMESTAMP(6)` if the 2038 limit is acceptable), and `Instant` in Java. `timestamptz` does not store a timezone; it converts to UTC on write and to the session `TimeZone` on read.

## Deep dive

### MySQL

| | `TIMESTAMP` | `DATETIME` |
|---|---|---|
| Stores | UTC, converted using the session `time_zone` | the literal value, no zone |
| Range | 1970 → 2038-01-19 03:14:07 UTC | year 1000 → 9999 |
| Size | 4 bytes (+ fraction) | 5 bytes (+ fraction) |

Both default to 0 fractional digits and round the fraction, so always declare `(6)` if you need microseconds.

### PostgreSQL

`timestamptz` stores UTC microseconds. Values with an offset are converted to UTC; values without one are interpreted in the session `TimeZone`. `timestamp` (without time zone) is just a wall-clock reading, fine for intentional local times, wrong for instants.

### Filtering by day

`WHERE date(created_at) = '2024-06-10'` depends on the session timezone (PgJDBC sets it from the JVM timezone) and wraps the column, so the index is unusable. Use a half-open range with an explicit offset:

```sql
WHERE created_at >= '2024-06-10T00:00+07:00'
  AND created_at <  '2024-06-11T00:00+07:00'
```

### Data that already mixes UTC and local time

Stop the bleeding first: force the JVM and driver to UTC (Connector/J `connectionTimeZone=UTC`, `forceConnectionTimeZoneToSession=true`). Then classify old rows by the service/version that wrote them and migrate expand/contract style: a new UTC column, batched backfill with `CONVERT_TZ`, dual writes, reconciliation, then drop the old column.

## Tips & follow-ups

- Follow-up: "What about future appointments?" — then you store local time + zone id, not just an instant.
- Senior point: write the time convention down as an ADR and add an integration test that writes and reads back through the real driver.
- When debugging a 7-hour shift, check `SHOW time_zone`/`SHOW TimeZone` and `-Duser.timezone`.
- **Common misconception:** `timestamptz` "stores the timezone" — it does not remember the original offset; store a zone id in a separate column if you need it.
