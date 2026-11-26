---
title: "How do you store future appointments and recurring events for a multi-country app?"
level: senior
access: pro
order: 1200
tags: [date-time, timezone, scheduling]
posts: [luu-ngay-gio-trong-database-va-json, data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [timestamp-vs-datetime-timestamptz, java-time-api-serialization-jackson]
---

## Short answer

The source of truth for a future appointment is the wall-clock time the user chose plus an IANA zone id (`Asia/Ho_Chi_Minh`), not an instant, because timezone rules (DST, zone changes) may change before the date arrives. The instant is only a derived column for indexing, reminders and range queries, recomputed when tzdata changes. Recurring events store local time + zone + an RRULE, then occurrences within a window are generated as rows with `start_at timestamptz`.

## Deep dive

### Schema

```sql
CREATE TABLE appointment (
  id          bigint PRIMARY KEY,
  local_start timestamp   NOT NULL,   -- 2027-03-28 09:00
  zone_id     text        NOT NULL,   -- 'Europe/Berlin'
  start_at    timestamptz NOT NULL,   -- derived from the two above
  rrule       text                    -- 'FREQ=WEEKLY;BYDAY=MO'
);
CREATE INDEX ON appointment(start_at);
```

```java
ZonedDateTime zdt = ZonedDateTime.ofLocal(localStart, ZoneId.of(zoneId), null);
Instant startAt = zdt.toInstant();
```

### Why not store a fixed offset

A weekly 9:00 meeting in Berlin is `+01:00` in winter and `+02:00` in summer. Storing the first occurrence's offset or instant and adding 7 days drifts by an hour after the DST switch.

### Hard cases

- **Gap** (a time that does not exist at the DST jump, 02:30): have an explicit policy, e.g. shift past the gap (the default of `ZonedDateTime.ofLocal`).
- **Overlap** (a time that occurs twice): pick the earlier offset and tell the user.
- Validate the zone id on input (`ZoneId.of` throws); reject abbreviations like `EST`.
- After each tzdata update (JVM and DB), a job recomputes `start_at` for future appointments.
- Generate recurring occurrences within a window (e.g. the next 90 days) with a rolling job; exceptions (one cancelled occurrence) are stored as separate rows.

## Tips & follow-ups

- The API returns both local time + zone (to show what the user booked) and the instant (for client countdowns).
- Distinguish: things that happened → instant; future wall-clock times → local + zone; calendar dates → `LocalDate`.
- Senior point: point out that tzdata is changing data, with a process for updating the JDK/DB.
- **Common misconception:** "just store UTC" — correct for the past, wrong for future local-time schedules.
