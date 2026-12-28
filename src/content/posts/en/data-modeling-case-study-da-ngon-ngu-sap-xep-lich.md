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
### Multilingual content
A JSON column `{"vi": ..., "en": ...}` is enough when translations are **display only**; with a **translation workflow** (review, knowing which are stale) use a separate translation table.

| Option | Fits when |
| --- | --- |
| JSON column + `CHECK (title ? 'en')` | Few fields, mostly display |
| Translation table `(entity, locale, field)` | Translation workflow, metadata |
| One column per language | Small, fixed language set |

### Drag-and-drop order
Number **with gaps** (1000, 1500, 2000) and insert at the midpoint, so each drag writes one row. When gaps run out, renumber; don't switch to floats.

- Only 43 `double` midpoints exist between 1000 and 1001
- String keys (fractional indexing): always insertable, grow longer
- String keys need the `"C"` collation
- Linked list: writes 2–3 rows, reads need recursion

### Homestay availability
One row per (homestay, date). A booking is **one conditional UPDATE**, then **check the row count** equals the number of nights.

```sql
UPDATE homestay_availability
SET status = 'BOOKED', booking_id = 101
WHERE homestay_id = 42
  AND stay_date >= '2026-12-24'
  AND stay_date <  '2026-12-27'
  AND status = 'OPEN';
-- must be exactly 3 rows, else ROLLBACK
```

### Recurring events
Store **local time + IANA zone id + RRULE**, generate each occurrence in local time, and only then convert to UTC.

```mermaid
flowchart TD
  A["Mondays 9:00, Europe/Berlin, FREQ=WEEKLY"] --> B{"Add 7 days to what?"}
  B -->|"to UTC"| C["After DST drifts to 10:00"]
  B -->|"to local time"| D["Always 9:00 in Berlin"]
```

### Tags and click reports
A many-to-many table is the **source of truth** for tags; the dashboard reads a **per-minute rollup table** instead of running `count(*)` on every view.

| Problem | Lab numbers |
| --- | --- |
| Rename tag: array / N–N | 297 ms / 2 ms |
| Total clicks: `count(*)` / rollup | 180–270 ms / 1.2 ms |
| `count(DISTINCT user_id)` | 384 ms |

### Remember
- Always have a fallback language for translations.
- Rollup jobs must be idempotent: recompute the last 5 minutes.
- Array + GIN reads fast but has no FK.
- A JSON field in `WHERE` wants to be a column.
### Interview points
- Drag-and-drop runs out of gaps? → Renumber the list, or use string keys.
- Booking several nights safely? → Conditional UPDATE, check row count equals nights.
- What to store for a recurring event? → Local time, IANA zone id, RRULE.
### Common mistakes
- Switching positions to float buys only ~43 halvings.
- Testing recurring events in Vietnam: no DST, so always green.
- Using HyperLogLog for total clicks: HLL counts distinct values.
::::

You take over a homestay rental app with a list of jobs that all look small: room names in Vietnamese and English, owners dragging photos into order, guests checking free dates, a weekly team meeting, tags on rooms, and a dashboard of views. Somebody has broken each of these before, so let's take them in turn.

## A room name in two languages

The detail page reads one language and falls back to English. Name and description are always read together and nobody filters on them, so one JSON column, `{"vi": ..., "en": ...}`, is enough. Do require the fallback language, with `CHECK (title ? 'en')`.

The day you have a translator and somebody approving their work, you will need to know which Vietnamese version the English was made from and whether it is out of date. JSON has no place for that. Move to a translation table then, one row per language, with a status and a modified date.

Room tags should be a join table from the start. An array reads fast, but one day a tag gets renamed and 60,000 rows have to be rewritten, 297 ms against 2 ms, and no foreign key protects you from misspelled tags.

## Dragging photo 5 between photos 1 and 2

Number the photos 1, 2, 3 and each drag has to update every photo after it. Leave gaps, 1000, 2000, 3000, and the dragged photo gets 1500, with a single row written. When a gap is full, renumber the album; it's a few dozen photos, so that's no trouble.

For a long list that many people drag at once, use string keys: between two strings you can always fit another, they only get longer. The column has to be compared byte by byte, `COLLATE "C"` on PostgreSQL or `ascii_bin` on MySQL, or the database will sort one way and the application another.

## Free for three nights

A guest wants a room from December 24 for three nights. One row per room per day is the easiest model: each day's price is right there, and finding a free room is counting rows. The usual mistake is in the booking:

```sql
-- Homestay: book 3 nights; must be exactly 3 rows, otherwise ROLLBACK
UPDATE homestay_availability SET status = 'BOOKED', booking_id = 101
WHERE homestay_id = 42 AND stay_date >= '2026-12-24' AND stay_date < '2026-12-27'
  AND status = 'OPEN';
```

If somebody has just taken the 25th, this updates 2 rows and reports no error. The guest gets the 24th and the 26th. The code has to compare the row count with the number of nights and roll back when it falls short. The test for this screen is two guests fighting over a night in the middle.

## Nine o'clock on Monday in Berlin

The team meets colleagues in Berlin every Monday at 9:00. The code takes the first meeting, converts it to UTC, and adds 7 days for each one after that. Tests in Vietnam are always green, because Vietnam has no daylight saving time. From March 29, 2027, the meeting in Berlin jumps to 10:00.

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

People agree on the time their clocks show, so store exactly that: the local time, the zone name `Europe/Berlin` and the repeat rule (RRULE). Don't store `+01:00`, because that number changes twice a year. To answer "what's on this week" quickly, a job generates the meetings for the next few months, with another table for the ones that were moved or cancelled. The test has to cross a clock change in a place that has one.

## A dashboard opened hundreds of times a minute

Counting 24 hours of views with `count(*)` takes 180 to 270 ms, and everyone who opens the dashboard counts from the beginning again. Summed per minute into its own table, it takes 1.2 ms, and in return the number is about a minute behind. The job runs every minute, recomputes the last 5 minutes and overwrites them, so running it twice does no harm and late views are still counted.

Someone may recommend HyperLogLog. It estimates how many different people came, while a total of views is a plain sum, so ask which number the dashboard needs.

Looking back, JSON was only used for the room name, where the data is read together and has few rules. Money, status and tags need the database to guard them, so they get columns or tables of their own. [Part 2](https://steelreed.com/en/posts/json-ddl-online-kieu-du-lieu-va-view/) covers adding a column once a table is big.

## Exercises

### Exercise 1: Can you keep halving forever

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

### Exercise 2: A meeting room from 9:15 to 10:40

Meeting rooms are booked for any stretch of time, bookings must not overlap, and cancelled ones don't count. The AI wants to reuse the homestay table with one row per day. What do you choose?

::::deep[Solution 2]
One row per day suits a homestay because everyone stays whole nights. Here any minute is possible, so store the range and let PostgreSQL forbid overlaps:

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
