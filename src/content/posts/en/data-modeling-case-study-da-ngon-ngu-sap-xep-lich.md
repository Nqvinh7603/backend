---
title: "Data modeling case studies: translations, ordering, availability calendars, recurring events, tags and counters"
description: "We build a homestay rental app and walk through six of its features: room names in two languages, dragging photos, the availability calendar, a weekly meeting with colleagues in Berlin, tags and view counts. Each has a way of storing things that looks fine until the day it breaks."
date: 2026-11-18
area: database
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [data-modeling, i18n-schema, fractional-indexing, availability-calendar, recurring-events, approximate-count]
---

> **Data modeling** series: [1. The data modeling process](/en/posts/quy-trinh-data-modeling-va-table-template) · [2. JSON columns, online DDL, data types and views](/en/posts/json-ddl-online-kieu-du-lieu-va-view) · **3. Case studies: translations, ordering, calendars and reports**

:::summary
For each screen, ask which query runs most often and what must never be wrong, then choose the storage from those two answers. When booking several nights, count the rows you changed; for recurring events, store the local time with the name of the time zone; for drag and drop, don't rely on floating point. A JSON field that starts showing up in `WHERE` should become a column.
:::

::::sheet
### Storing multilingual content
A JSON column is enough when translations are only displayed. Once you need reviews and must know what is out of date, use a separate **translation table**.

| Storage | Suits |
| --- | --- |
| JSON column + `CHECK (title ? 'en')` | Few fields, mostly display |
| Translation table `(entity, locale, field)` | Reviews, status, modified date |
| One column per language | Few languages that never change |

### Storing drag-and-drop order
With numbers 1000, 2000, 3000, an item dropped between the first two gets 1500 and only one row is written. When a gap is full, renumber the list.

- Between 1000 and 1001, a `double` can be halved only 43 times
- **Fractional indexing** uses string keys that always fit but get longer
- String keys need `COLLATE "C"` to compare byte by byte
- A linked list writes 2–3 rows and needs recursive reads

### Booking a homestay for several nights
Each homestay has one row per day. Run one **conditional UPDATE**, then compare the row count with the number of nights.

```sql
UPDATE homestay_availability
SET status = 'BOOKED', booking_id = 101
WHERE homestay_id = 42
  AND stay_date >= '2026-12-24'
  AND stay_date <  '2026-12-27'
  AND status = 'OPEN';
-- must be exactly 3 rows, else ROLLBACK
```

### Storing recurring events
Store the local time, the IANA time zone name and the repeat rule, **RRULE**. Add the days in local time first, then convert to UTC.

```mermaid
flowchart TD
  A["Mondays 9:00, Europe/Berlin, FREQ=WEEKLY"] --> B{"Add 7 days to what?"}
  B -->|"to UTC"| C["After DST drifts to 10:00"]
  B -->|"to local time"| D["Always 9:00 in Berlin"]
```

### Storing tags and counting views
Tags live in a join table with foreign keys. The dashboard reads per-minute totals instead of running `count(*)`.

| Operation | Measured time |
| --- | --- |
| Rename a tag: array column / join table | 297 ms / 2 ms |
| Total views: `count(*)` / per-minute table | 180–270 ms / 1.2 ms |
| Distinct viewers: `count(DISTINCT user_id)` | 384 ms |

### Remember
- Translations always need a fallback language.
- The rollup job recomputes and overwrites the last 5 minutes.
- Tags in an array with a GIN index read fast but have no foreign key.
- A JSON field used in `WHERE` should become a column.
### Interview points
- What if drag and drop runs out of numbers? → Renumber the list, or use string keys.
- How do you book several nights safely? → Use a conditional UPDATE and roll back if rows differ from nights.
- What do you store for a recurring event? → Local time, IANA time zone name and RRULE.
### Common mistakes
- Switching positions to `double` and expecting to halve forever.
- Testing recurring events only in Vietnam, which has no daylight saving.
- Using HyperLogLog, which counts distinct people, for total views.
::::

You take over a homestay rental app with a list of jobs that look small: room names in two languages, dragging photos into order, free dates, a weekly meeting, tags and a dashboard of views. Each has a common design mistake.

## Store translations in a JSON column and tags in a join table

**One JSON column is enough for data that is only read together for display. Data that needs constraints gets its own table.**

| Data | Storage | Reason |
| --- | --- | --- |
| Room name, description | JSON column `{"vi": ..., "en": ...}` | Always read together, nobody filters on them |
| Translations somebody approves | Translation table, one row per language | Needs a status, a modified date, and a way to see what is out of date |
| Tags | Join table from the start | A foreign key stops misspelled tags |

With the JSON column, require the fallback language using `CHECK (title ? 'en')`. Tags in an array read fast, but renaming one means rewriting 60,000 rows, 297 ms against 2 ms.

## Store drag-and-drop order with gapped numbers or string keys

**Leave gaps, 1000, 2000, 3000, and dragging a photo in between writes only one row.**

| Method | Inserting in the middle | Use it for |
| --- | --- | --- |
| 1, 2, 3 | Updates many of the photos after it | Not recommended |
| 1000, 2000, 3000 | Gets 1500; renumber when room runs out | A few dozen photos |
| String keys | Always possible, but strings get longer | Long lists many people drag at once |

String keys must be compared byte by byte (`COLLATE "C"` on PostgreSQL, `ascii_bin` on MySQL), or the database and the application may sort differently.

## Book several nights with one conditional UPDATE

**A three-night booking must update exactly three rows. Fewer than that means a rollback.**

Each room has one row per day, holding that day's price. A guest books from December 24:

```sql
-- Homestay: book 3 nights; must be exactly 3 rows, otherwise ROLLBACK
UPDATE homestay_availability SET status = 'BOOKED', booking_id = 101
WHERE homestay_id = 42 AND stay_date >= '2026-12-24' AND stay_date < '2026-12-27'
  AND status = 'OPEN';
```

If somebody has just taken the 25th, this updates 2 rows with no error, and the guest gets the 24th and the 26th. Test it with two guests booking at the same time, sharing one night in the middle.

## Store recurring meetings in local time with a time zone

**Store local time plus the zone name for repeating meetings, because adding 7 days in UTC drifts when that place changes its clocks.**

The team meets Berlin every Monday at 9:00. Tests in Vietnam are always green because there is no daylight saving time, but from March 29, 2027 the meeting in Berlin jumps to 10:00.

```sql
-- Wrong: add 7 days to a UTC instant
SELECT ts AT TIME ZONE 'Europe/Berlin'
FROM generate_series(timestamptz '2027-03-15 08:00+00', timestamptz '2027-04-05 08:00+00', interval '7 days') ts;
-- 09:00, 09:00, 10:00, 10:00   ← off by an hour from March 29

-- Right: add 7 days in local time, then convert to UTC
SELECT l AT TIME ZONE 'Europe/Berlin'
FROM generate_series(timestamp '2027-03-15 09:00', timestamp '2027-04-05 09:00', interval '7 days') l;
-- 08:00Z, 08:00Z, 07:00Z, 07:00Z   ← always 09:00 in Berlin
```

- Store the repeat rule (RRULE) too. Don't store `+01:00`, because that number changes twice a year.
- For fast reads, a job generates the next few months of meetings, with a table for moved or cancelled ones.
- The test has to cross a clock change in a place that has one.

## Count dashboard views with a per-minute rollup table

**With views summed per minute in advance, each read takes 1.2 ms, and in return the number is about a minute behind.**

Counting 24 hours with `count(*)` takes 180 to 270 ms, and the dashboard is opened hundreds of times a minute. The job recomputes the last 5 minutes and overwrites them, so running twice does no harm and late views still count.

HyperLogLog estimates how many different people came, while total views is a plain sum. Ask which number the dashboard needs. [Part 2](https://steelreed.com/en/posts/json-ddl-online-kieu-du-lieu-va-view/) covers adding a column once a table is big.

## Exercises

### Exercise 1: Kanban card positions in DOUBLE PRECISION

The AI designs `task(id, list_id, position DOUBLE PRECISION)` for a Kanban board and says "you can always halve, so you never renumber". Is that true? Suggest another table that copes with two people dragging at once.

::::deep[Solution 1]
It isn't. Between 1000 and 1001 a `double` can be halved 43 times and then you run out; two cards get the same position without any error. A loop of a few lines in Java shows it.

```sql
CREATE TABLE card (
  id        bigint PRIMARY KEY,
  column_id bigint NOT NULL,
  rank      text COLLATE "C" NOT NULL,
  version   int NOT NULL DEFAULT 0,
  UNIQUE (column_id, rank)
);
UPDATE card SET column_id = 3, rank = :newRank, version = version + 1
WHERE id = 9 AND version = 5;            -- 0 rows: someone else just moved it, reload
```

If two people drag the same card, `version` stops the second. If they drop two different cards into the same gap, both compute the same string, `UNIQUE` rejects one of them, and that one computes again and writes.
::::

### Exercise 2: Book meeting rooms by the hour without overlaps

Meeting rooms are booked for any stretch of time, bookings must not overlap, and cancelled ones don't count. The AI wants to reuse the homestay table with one row per day. What do you choose?

::::deep[Solution 2]
One row per day suits a homestay because everyone stays whole nights. A meeting room can be booked from any minute, so store the range and let PostgreSQL forbid overlaps:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE room_booking (
  id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id bigint NOT NULL,
  during  tstzrange NOT NULL,
  status  text NOT NULL,
  EXCLUDE USING gist (room_id WITH =, during WITH &&) WHERE (status <> 'CANCELLED')
);
```

With 9:15 to 10:40 already booked, inserting 10:00 to 11:00 gives `conflicting key value violates exclusion constraint`, even when two requests arrive together. MySQL has no such constraint: lock the room's row with `SELECT ... FOR UPDATE`, check for overlaps, then insert.
::::

## Useful phrases for interviews

- "The textbook answer works, but let me state the numbers I'm assuming first: two hundred thousand rows, mostly reads."
- "A JSON column is fine for display-only translations; once there's a translation workflow, I'd move to a translation table."
- "Floats only buy you about forty midpoints, so I'd use fractional indexing with a rebalancing job."
- "Booking is one conditional update, and the row count must equal the number of nights or we roll back."
- "Recurring events are defined in local time, so I store the IANA zone and expand occurrences in wall-clock time."
- "Total clicks is an additive counter; HyperLogLog is for distinct counts."
- "I'd serve the dashboard from a per-minute rollup and accept up to a minute of staleness."
- "When a JSON field starts appearing in WHERE clauses, it's telling us it wants to be a column."
