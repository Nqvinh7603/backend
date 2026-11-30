---
title: "How do you store future appointments and recurring events for a multi-country app?"
level: senior
access: pro
order: 230
subtopic: time-data
tags: [date-time, timezone, scheduling]
posts: [luu-ngay-gio-trong-database-va-json, data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [timestamp-vs-datetime-timestamptz, java-time-api-serialization-jackson]
---

## Short answer

The source of truth for a future appointment is **the wall-clock time the user chose + an IANA zone id** (`Asia/Ho_Chi_Minh`), **not an instant**, because time-zone rules (DST, zone changes) can change before the date. The instant is just a **derived column** for indexing, reminders and range queries, **recomputed when tzdata changes**. Recurring events store local time + zone + an **RRULE**, then generate occurrences within a window.

## 1. What does the schema look like?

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
Instant startAt = ZonedDateTime.ofLocal(localStart, ZoneId.of(zoneId), null).toInstant();
```

## 2. Why not store a fixed offset?

A weekly 9:00 meeting in Berlin is **`+01:00` in winter** and **`+02:00` in summer**. Storing the offset or the first occurrence's instant and adding 7 days drifts **one hour** after the DST change.

## 3. What are the hard cases?

| Case | Handling |
|---|---|
| **Gap**: a time that doesn't exist at the DST jump (02:30) | A clear policy, e.g. shift past the gap (the default of `ZonedDateTime.ofLocal`) |
| **Overlap**: a time that occurs twice | Pick the earlier offset, tell the user |
| Abbreviations like `EST` | Reject them; validate with `ZoneId.of` |
| tzdata updates (JVM, DB) | A job recomputes `start_at` for future appointments |

## 4. How do you store recurring events?

- Store the **rule** (local + zone + RRULE).
- **Generate occurrences within a window** (e.g. the next 90 days) as rows with `start_at`, via a rolling job.
- **Exceptions** (one cancelled occurrence) are stored as separate rows.

## Summary

- Future appointments: local + zone is the source of truth.
- The instant is derived and recomputed when tzdata changes.
- Never store a fixed offset for recurring events.
- Have a policy for gaps and overlaps.
- Recurrence: RRULE + occurrences generated in a window.

## Follow-up questions

- **What does the API return?** Both local time + zone (shows what the user meant) and the instant (for client countdowns).
- **Which type for what?** Already happened → instant; future wall-clock time → local + zone; calendar date → `LocalDate`.
- **Trap:** "Just store UTC." Right for the past, wrong for future local-time appointments.
