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

You take over a homestay rental app with a list of jobs that all look small: room names in Vietnamese and English, owners dragging photos into order, guests checking free dates, a weekly team meeting, tags on rooms, and a dashboard of views. Each of these has a common design mistake, so let's take them in turn.

## Store translations in a JSON column and tags in a join table

The detail page reads the room name in one language and falls back to English. Name and description are always read together and nobody filters on them, so one JSON column, `{"vi": ..., "en": ...}`, is enough. Do require the fallback language, with `CHECK (title ? 'en')`.

Once you have a translator and somebody approving their work, you will need to know which Vietnamese version the English was made from and whether it is out of date. This JSON column has no place for that. Move to a translation table then, one row per language, with a status and a modified date.

Room tags should be a join table from the start. An array reads fast, but renaming one tag means rewriting 60,000 rows, 297 ms against 2 ms, and no foreign key protects you from misspelled tags.

## Store drag-and-drop order with gapped numbers or string keys

The owner drags photo 5 between photos 1 and 2. If the photos are numbered 1, 2, 3, each drag has to update many of the photos after it. If you leave gaps, 1000, 2000, 3000, the dragged photo gets 1500 and only one row is written. When there is no room left between two numbers, renumber the album, which is quick for a few dozen photos.

For a long list that many people drag at once, use string keys: between two strings you can always fit another, but the strings get longer. The column has to be compared byte by byte, `COLLATE "C"` on PostgreSQL or `ascii_bin` on MySQL, or the database will sort one way and the application another.

## Book several nights with one conditional UPDATE

A guest wants a room from December 24 for three nights. One row per room per day is the easiest model: each day's price is right there, and finding a free room is counting rows. The usual mistake is in the booking:

```sql
-- Homestay: book 3 nights; must be exactly 3 rows, otherwise ROLLBACK
UPDATE homestay_availability SET status = 'BOOKED', booking_id = 101
WHERE homestay_id = 42 AND stay_date >= '2026-12-24' AND stay_date < '2026-12-27'
  AND status = 'OPEN';
```

If somebody has just taken the 25th, this updates 2 rows and reports no error. The guest gets the 24th and the 26th. The code has to compare the row count with the number of nights and roll back when it falls short. The test for this screen is two guests booking at the same time with one night in the middle in common.

## Store recurring meetings in local time with a time zone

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

## Count dashboard views with a per-minute rollup table

The dashboard is opened hundreds of times a minute. Counting 24 hours of views with `count(*)` takes 180 to 270 ms, and everyone who opens the dashboard counts from the beginning again. Summed per minute into its own table, it takes 1.2 ms, and in return the number is about a minute behind. The job runs every minute, recomputes the last 5 minutes and overwrites them, so running it twice does no harm and late views are still counted.

Someone may recommend HyperLogLog. It estimates how many different people came, while a total of views is a plain sum, so ask which number the dashboard needs.

Looking back, JSON was only used for the room name, where the data is read together and has few rules. Money, status and tags need database constraints, so they get columns or tables of their own. [Part 2](https://steelreed.com/en/posts/json-ddl-online-kieu-du-lieu-va-view/) covers adding a column once a table is big.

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
