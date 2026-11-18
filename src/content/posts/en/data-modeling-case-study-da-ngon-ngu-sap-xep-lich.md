---
title: "Data modeling case studies: translations, ordering, availability calendars, recurring events, tags and counters"
description: "Six common data modeling problems, each with constraints, options, a chosen design and its failure modes, backed by SQL run on PostgreSQL 16 and MySQL 8.4: translations, drag-and-drop ordering, homestay availability, recurring events across DST, tags and click counts."
date: 2026-11-18
area: database
level: senior
kind: practice
series: backend-advanced
tags: [data-modeling, i18n-schema, fractional-indexing, availability-calendar, recurring-events, approximate-count]
---

> **Data modeling** series: [1. The data modeling process](/en/posts/quy-trinh-data-modeling-va-table-template) · [2. JSON columns, online DDL, data types and views](/en/posts/json-ddl-online-kieu-du-lieu-va-view) · **3. Case studies: translations, ordering, calendars and reports**

This post applies the process from [part 1](/en/posts/quy-trinh-data-modeling-va-table-template) to six small problems that come up a lot in senior interviews, where the "right" answer lives in the trade-offs rather than in the syntax. Every case study follows the same rhythm: **problem and assumptions → options → choice → where it breaks → summary**. The SQL was run on PostgreSQL 16 (a few bits on MySQL 8.4); the numbers come from my lab, so yours will differ, but the ratios hold.

Worth reading first: [Indexes, EXPLAIN, N+1 and pagination](/en/posts/database-phan-3) and [Index types beyond the B-tree](/en/posts/cac-loai-index-gin-gist-lsm-bitmap) (GIN, GiST, exclusion constraints).

## 1. Multilingual content

**Problem.** Job titles are shown in several languages. Adding a language must not change the schema, a missing translation falls back to a default language, and users can search by the translated name. Assume 200,000 rows, 2–3 languages each, and far more reads than writes.

| Option | Adding a language | Reading one row | Searching a translation | Constraints |
| --- | --- | --- | --- | --- |
| A. JSON column `{"vi": ..., "en": ...}` | No schema change | No JOIN | Expression index or GIN | CHECK only |
| B. Translation table `(entity_id, locale, value)` | No schema change | JOIN, fallback needs `DISTINCT ON` | One `(locale, value)` index | NOT NULL, FK, metadata |
| C. One column per language | **Schema change** | Simplest | Plain index | Full |

The slides suggest option A. Checking it on PostgreSQL:

```sql
CREATE TABLE job_title (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code  text NOT NULL UNIQUE,
  title jsonb NOT NULL CHECK (title ? 'en')   -- the fallback must always exist
);
SELECT code, coalesce(title->>'ja', title->>'en') FROM job_title WHERE id IN (1, 3);
--  job-1 | Engineer 1        job-3 | エンジニア 3

CREATE INDEX job_title_vi  ON job_title ((title->>'vi'));                 -- 6.2 MB
CREATE INDEX job_title_gin ON job_title USING gin (title jsonb_path_ops); -- 25 MB
```

In the lab, `title->>'vi' = ...` used the expression index, `title @> '{"vi": ...}'` used the GIN index, and an insert without `en` was rejected by the CHECK. Option B on the same data: 466,666 rows, 60 MB (A plus its two indexes: 68 MB), with the fallback written as `DISTINCT ON (j.id) ... ORDER BY j.id, (t.locale = 'ja') DESC`.

MySQL 8.4 indexes a JSON field through a generated column `AS (title->>'$.vi') STORED` or a functional index `((CAST(title->>'$.en' AS CHAR(200)) COLLATE utf8mb4_bin))`; in the lab, a plain `WHERE title->>'$.en' = ...` still used the functional index.

:::tradeoff[A JSON translation column or a separate translation table]{level=senior}
- **JSON column** (the slides' suggestion): no JOIN, a new language needs no schema change. Fits when few fields are translated, they are mostly displayed, and search happens in one or two languages (one expression index per language). You can't tell which translation is stale.
- **Translation table** `(entity_id, locale, field, value)`: full constraints, per-translation metadata (source version, review status), one index for every language. The price is a JOIN and a longer fallback query. Fits when there is a real translation workflow.
- **One column per language**: only for a small, fixed set of languages.
- Real multilingual full-text search (tokenizing, accent folding) belongs in a search engine.
:::

## 2. Drag-and-drop ordering in a to-do list

**Problem.** Users reorder tasks by dragging. Reading in order must be cheap (`ORDER BY` on an index), and each drag should write **one row**. Assume 10–1,000 tasks per list.

With positions 1, 2, 3, inserting in the middle shifts every row after it. The slides number positions **with gaps** (1000, 1500, 2000, 3000) and give the new item the midpoint `(upper + lower) / 2`; when two neighbours are adjacent (1000 and 1001) there is no room left, so the slides switch to floating point. A Java loop that keeps halving shows that floats only move the problem a little further away: there are 53 distinct `double` midpoints between 1000 and 2000, and only 43 between 1000 and 1001 (52 mantissa bits, one bit per halving).

| Option | Writes per drag | When it runs out | Notes |
| --- | --- | --- | --- |
| Integers with gaps + renumbering | 1 row | Renumber the whole list | Fine for small lists |
| String keys (fractional indexing, LexoRank style) | 1 row | Never, keys just grow | Needs the `"C"` collation |
| Linked list (`prev_id`) | 2–3 rows | Not applicable | Reading in order needs recursion |

Renumbering is a single `UPDATE ... FROM (SELECT id, row_number() OVER (ORDER BY pos) * 1000 ...)` after a `SELECT ... FOR UPDATE` on the list; the `UNIQUE (list_id, pos)` constraint is declared `DEFERRABLE INITIALLY DEFERRED` so it tolerates temporary duplicates mid-statement (lab: 1000, 1001, 1250, 2000 became 1000, 2000, 3000, 4000).

**String keys.** The position is a string compared lexicographically, and between any two strings there is always a third. A Java 21 implementation with base-36 digits:

```java
static final String DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

/** A key strictly between a and b; a == null means the start, b == null the end. */
static String between(String a, String b) {
    if (a == null) a = "";
    if (b != null && a.compareTo(b) >= 0) throw new IllegalArgumentException(a + " >= " + b);
    StringBuilder out = new StringBuilder();
    for (int i = 0; ; i++) {
        int lo = i < a.length() ? DIGITS.indexOf(a.charAt(i)) : 0;
        int hi = (b != null && i < b.length()) ? DIGITS.indexOf(b.charAt(i)) : DIGITS.length();
        if (hi - lo > 1) return out.append(DIGITS.charAt((lo + hi) / 2)).toString();
        out.append(DIGITS.charAt(lo));
        if (hi > lo) b = null;   // we are already below b's prefix
    }
}
// between(null, null) = "i", between("i", "r") = "m", between("i", "j") = "ii", between("z", null) = "zi"
```

The last digit is always the midpoint of a gap of width ≥ 2, so it is never `'0'`, which means you can always insert before any key. Tests: 100,000 inserts at random positions kept the order intact with a longest key of 8 characters, but 10,000 inserts **at the same spot** pushed the key to 2,001 characters. That is why real LexoRank implementations still have a rebalancing job for keys that grow too long.

:::pitfall[Switching positions to floating point does not fix running out of room]{level=senior}
When there is no integer left between two positions, moving to `FLOAT`/`DOUBLE` buys only about 40–50 more halvings (lab: 43 between 1000 and 1001) before two tasks share a position, and the order then breaks without any error. The real fixes: detect the collision and renumber the whole list in one transaction, or use string keys (fractional indexing) with a rebalancing job once keys pass a length threshold.
:::

:::pitfall[String ordering keys must be compared with the "C" collation]{level=mid}
Fractional indexing relies on byte order (`'0' < '9' < 'a' < 'z'`), the same as `String.compareTo` in Java. Linguistic collations have their own rules for case and special characters, so the database and the application can end up with two different orders. Declare `rank text COLLATE "C"` (PostgreSQL) or `ascii_bin` (MySQL), and use only lowercase letters and digits in the keys.
:::

## 3. Homestay availability calendar

**Problem.** Each homestay has a per-day calendar: is it free, and at what price (weekends and holidays cost more). Main queries: "which homestays are free for 3 nights from 24 December" and "book those 3 nights". Assume 10,000 homestays and bookings up to a year ahead.

The slides pick **one row per (homestay, date)**, generating 365 rows when a homestay is created: checking or repricing a single day touches exactly one row.

The table is `homestay_availability(homestay_id, stay_date, price, status, booking_id)` with primary key `(homestay_id, stay_date)` and `status` in `OPEN | BOOKED | BLOCKED`.

```sql
-- daily job that extends the booking window; safe to run any number of times
INSERT INTO homestay_availability (homestay_id, stay_date, price)
SELECT h.id, d::date, h.base_price
FROM homestay h, generate_series(current_date, current_date + 365, interval '1 day') d
ON CONFLICT (homestay_id, stay_date) DO NOTHING;
```

10,000 × 365 = 3.65 million rows, 367 MB; at 100,000 homestays that is about 3.6 GB, so past dates should move to a history table. The search can't use the primary key (its leading column is `homestay_id`): Parallel Seq Scan, 139 ms. Add a partial covering index that only holds free nights:

```sql
CREATE INDEX ha_open_by_date ON homestay_availability (stay_date, homestay_id)
  INCLUDE (price) WHERE status = 'OPEN';

SELECT homestay_id, sum(price) AS total
FROM homestay_availability
WHERE stay_date >= '2026-12-24' AND stay_date < '2026-12-27' AND status = 'OPEN'
GROUP BY homestay_id HAVING count(*) = 3 LIMIT 20;
-- Index Only Scan using ha_open_by_date, 5 ms
```

**Booking** is one conditional UPDATE inside a transaction, followed by a row-count check (the lab wraps it in a `DO` block with `GET DIAGNOSTICS n = ROW_COUNT` and raises an exception when it isn't 3):

```sql
UPDATE homestay_availability SET status = 'BOOKED', booking_id = 101
WHERE homestay_id = 42 AND stay_date >= '2026-12-24' AND stay_date < '2026-12-27'
  AND status = 'OPEN';    -- must be exactly 3 rows, otherwise ROLLBACK
```

Two-session lab: session 1 books 24–26 December, sleeps 2 seconds, then commits; session 2 books the same three nights, waits on the row locks, then re-evaluates `status = 'OPEN'` against the new row versions and updates **0 rows**. A third session booking 26–28 December (one night overlapping) updated 2 rows, saw `2 <> 3` and rolled back; the 27th and 28th stayed `OPEN`. In Java: compare the return value of `executeUpdate`, and throw if it's wrong so `@Transactional` rolls back.

:::pitfall[Booking several nights without checking the updated row count leaves partial bookings]{level=mid}
A conditional UPDATE with `status = 'OPEN'` over a date range is safe under concurrency (rows are locked and the condition is re-checked after the other transaction commits), but if one night is already taken the statement still succeeds, just with fewer rows. If you don't compare the row count with the number of nights, the booking holds 2 of 3 nights. Always check that the row count equals the number of nights and roll back otherwise.
:::

:::tradeoff[Per-day availability rows or date ranges with an exclusion constraint]{level=senior}
- **One row per day** (the slides): reading and repricing a day is easy, and double booking is blocked by the conditional UPDATE. Costs rows (homestays × 365), needs a job to extend the window and clean up old days; a 30-night booking locks 30 rows.
- **Bookings stored as a `daterange`** plus `EXCLUDE USING gist (homestay_id WITH =, stay WITH &&)` on PostgreSQL: the database itself rejects overlapping bookings, nothing is pre-generated, and special prices live as sparse override ranges. The price is that "which days are free" has to be derived from ranges, and MySQL has no such feature.
- Choose per-day rows when price and status change day by day and you need a month view; choose ranges when the main job is preventing overlaps (meeting rooms, car rentals).
:::

## 4. Recurring calendar events

**Problem.** Events have a start and end time and may repeat daily or weekly; the main screen is "my events this week". Users live in different time zones, and events may repeat forever.

The slides propose **pre-generating time slots** into a `time_slots` table (local start, local end, time zone): the weekly query then becomes a plain range scan. Three things are missing: storing the **recurrence rule** (iCalendar RRULE) so you can keep generating once the window runs out, storing **exceptions** (a moved or cancelled occurrence), and handling **daylight saving time (DST)**.

The `recurring_event` table holds the series definition: `tz` (an IANA id such as `'Europe/Berlin'`), `first_local_start timestamp` (local time, no offset), `duration`, `rrule` (`'FREQ=WEEKLY;BYDAY=MO'`) and `materialized_until`. Generated occurrences live in:

```sql
CREATE TABLE event_occurrence (
  event_id bigint NOT NULL REFERENCES recurring_event(id),
  original_local_start timestamp NOT NULL,  -- identity of the occurrence in the series
  start_at timestamptz NOT NULL,
  end_at   timestamptz NOT NULL,
  owner_id bigint NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE',    -- ACTIVE | CANCELLED
  is_exception boolean NOT NULL DEFAULT false,
  PRIMARY KEY (event_id, original_local_start)
);
CREATE INDEX occ_owner_time ON event_occurrence (owner_id, start_at);
```

**The DST trap.** A meeting at 09:00 Berlin time every Monday from 15 March 2027; Berlin switches to summer time on 28 March 2027.

```sql
-- Wrong: add 7 days to a UTC instant
SELECT ts AT TIME ZONE 'Europe/Berlin'
FROM generate_series(timestamptz '2027-03-15 08:00+00', timestamptz '2027-04-05 08:00+00', interval '7 days') ts;
-- 09:00, 09:00, 10:00, 10:00   ← drifts to 10 o'clock from 29 March

-- Right: add 7 days in local wall-clock time, then convert to UTC
SELECT l AT TIME ZONE 'Europe/Berlin'
FROM generate_series(timestamp '2027-03-15 09:00', timestamp '2027-04-05 09:00', interval '7 days') l;
-- 08:00Z, 08:00Z, 07:00Z, 07:00Z   ← always 09:00 in Berlin
```

The same schedule in `Asia/Ho_Chi_Minh` (no DST) is always 02:00Z, so the bug never shows up if you only test from Vietnam. Another edge case: 02:30 on 28 March doesn't exist in Berlin, and PostgreSQL maps it to 01:30Z (03:30 summer time).

**Exceptions.** Moving the 5 April occurrence to Tuesday 14:00 means changing `start_at`, keeping `original_local_start` and setting `is_exception`; cancelling 12 April means `status = 'CANCELLED'`. The generation job (a 6–12 month window, recorded in `materialized_until`) uses `ON CONFLICT ... DO NOTHING`, so it never overwrites exceptions; editing "this and following occurrences" splits the series in two.

**The weekly query** (the week is in the viewer's time zone):

```sql
SELECT * FROM event_occurrence
WHERE owner_id = 7 AND status = 'ACTIVE'
  AND start_at <  timestamp '2027-04-12 00:00' AT TIME ZONE 'Asia/Ho_Chi_Minh'
  AND end_at   >  timestamp '2027-04-05 00:00' AT TIME ZONE 'Asia/Ho_Chi_Minh'
  AND start_at >= timestamp '2027-04-05 00:00' AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '1 day';
```

With only the overlap condition, the `Index Cond` contains just `start_at <`, so it rescans every past occurrence; the last line adds a lower bound of "week start minus the maximum event length" so the range scan has two ends.

:::pitfall[Generating recurring events by adding 7 days to a UTC instant drifts across DST]{level=senior}
A recurring schedule is defined in local time ("9 a.m. on Mondays in Berlin"), not as an absolute instant. Adding `interval '7 days'` to a UTC `timestamptz` shifts the meeting to 10:00 after the summer-time switch. Store the local time (`timestamp` without offset) together with an **IANA time zone id** (not a fixed `+07:00` offset), generate each occurrence in local time and only then convert with `AT TIME ZONE tz`. Test with a zone that has DST; Vietnam has none, so tests run there always pass. Background in [Dates and times in the backend](/en/posts/datetime-timezone-cho-backend).
:::

## 5. Tagging

**Problem.** A post has many tags. Two queries: (1) the tags of a post, (2) the posts with a tag; (1) runs far more often. Assume 300,000 posts, 2,000 tags, 4 tags per post, and one very popular tag (20% of posts).

The slides give two answers: an N–M table `post_tag`, and (on PostgreSQL) a `tags text[]` column with an inverted GIN index. The lab built both on the same data:

| Query | N–M (`post_tag` + `tag`) | `tags` array + GIN |
| --- | --- | --- |
| Tags of post 4242 | Index Only Scan + Nested Loop, 0.07 ms | One row by PK, 0.01 ms |
| Newest 20 posts with a rare tag (626 posts) | 1.3 ms | 1.1 ms |
| Count posts with both of two tags | Two JOINs or `HAVING` | `tags @> ARRAY['tag1','tag777']`, Bitmap Index Scan, 0.3 ms |
| Rename a popular tag (60,472 posts) | Update 1 `tag` row, 2 ms | Rewrite 60,472 `post` rows, 297 ms |
| Size | `post_tag` 146 MB | GIN 4.3 MB (+ arrays inside `post`) |

For a rare tag with `ORDER BY created_at DESC LIMIT 20`, the planner skipped GIN entirely: it walked the `created_at` index backwards and filtered the arrays (discarding 8,660 rows). GIN only pays off when filtering on several tags.

:::tradeoff[An N–M table or an array column with GIN for tags]{level=senior}
- **N–M table** `post_tag(post_id, tag_id)`: foreign keys, renaming a tag touches one row, per-tag counts come from a `(tag_id, post_id)` index, and it works on any database. The cost is a JOIN to read a post's tags and a large link table.
- **Array column + GIN** (PostgreSQL): reading tags is reading one row, multi-tag filters are neat with `@>`/`&&`, and the index is small. The cost: no foreign key (typos get in), renaming a tag rewrites every post that has it, and GIN slows writes.
- The "(1) more than (2)" priority favours the array **if** tags are nearly immutable, or if you store `tag_id int[]` instead of names. When tags have a lifecycle (renames, merges, moderation), the N–M table is the source of truth and the array is just a denormalized read copy.
:::

## 6. Reporting: total clicks in the last day

**Problem.** A dashboard shows total clicks over the last 24 hours; response time and accuracy pull in opposite directions. Assume 2 million clicks a day, 3 days kept (6 million rows), and a dashboard opened hundreds of times a minute.

| Approach | Lab | Accuracy | Data delay |
| --- | --- | --- | --- |
| Indexed `count(*)` over the range | 180–270 ms, grows with traffic | Exact | None |
| Per-minute rollup table (upsert, cron) | Summing 1,440 rows: 1.2 ms | Exact up to the last closed minute | Up to 1 minute |
| Hourly materialized view | Refresh 351 ms, read 0.2 ms | Up to the last refresh | Refresh schedule |
| Stream processing (Kafka Streams, Flink) | Not run | Depends on semantics | Seconds |
| Estimate from statistics | Practically free | Depends on how fresh the stats are | Until the next `ANALYZE` |

```sql
CREATE TABLE click_per_minute (minute timestamptz PRIMARY KEY, clicks bigint NOT NULL);

-- runs every minute, idempotent: re-aggregate the last 5 minutes to catch late clicks
INSERT INTO click_per_minute
SELECT date_trunc('minute', clicked_at), count(*) FROM click
WHERE clicked_at >= :current_minute - interval '5 minutes' AND clicked_at < :current_minute
GROUP BY 1
ON CONFLICT (minute) DO UPDATE SET clicks = EXCLUDED.clicks;

SELECT sum(clicks) FROM click_per_minute WHERE minute >= now() - interval '24 hours';
```

`REFRESH MATERIALIZED VIEW CONCURRENTLY` (which doesn't block readers) needs a unique index; MySQL has no materialized views at all.

:::til[The planner already knows roughly how many rows there are, for free]{level=mid}
`SELECT reltuples FROM pg_class WHERE relname = 'click'` returned 6,000,048 for a 6-million-row table; `EXPLAIN` on the 24-hour filter estimated `rows=1998926` against an actual 2,000,000 (0.05% off). The catch: statistics must be fresh (before `ANALYZE`, the planner guessed 30,000 rows). InnoDB's `TABLE_ROWS` is far less accurate.
:::

:::pitfall[HyperLogLog counts distinct values, not total clicks]{level=mid}
The slides list HyperLogLog among the estimation options for total clicks, but HLL solves a different problem: **counting distinct values** (how many different people clicked) in a few KB of memory with about 1% error. Total clicks is an additive counter, and summing exact per-minute counts is already cheap. Distinct counts are the expensive part: in the lab, `count(DISTINCT user_id)` over 2 million clicks took 384 ms and can't be summed across minutes; HLL sketches (Redis `PFADD`/`PFCOUNT`, the `hll` extension) can be merged.
:::

## Recap: what "leverage JSON" should really mean

The slides end with three points: leverage JSON; use normalization *and* denormalization rather than picking one; pre-generate time slots when you need to query by time. The last two hold up across these case studies; the first needs narrowing: JSON fits data that is **read together, lightly constrained and changes shape often** (displayed translations, extension attributes, partner payloads); it does not fit data that **needs constraints, JOINs, partial updates or renames** (tags with a lifecycle, money, workflow state). Once a JSON field shows up in a `WHERE`, it needs an expression index or a generated column, and it's worth asking why it isn't a column yet.

## Exercises

### Exercise 1: Drag and drop on a multi-column Kanban board

**Task.** Cards live in columns (To do, Doing, Done) and can be dragged within a column or across columns, safely when two people drag at the same time.

**Solution.**

```sql
CREATE TABLE card (
  id bigint PRIMARY KEY,
  column_id bigint NOT NULL,
  rank text COLLATE "C" NOT NULL,
  version int NOT NULL DEFAULT 0,
  UNIQUE (column_id, rank)
);
-- card 9 moves to column 3, between cards ranked 'i' and 'r'; the client saw version 5
UPDATE card SET column_id = 3, rank = :newRank, version = version + 1
WHERE id = 9 AND version = 5;      -- 0 rows: someone else already moved the card
```

The server computes `newRank = between("i", "r")` from the two neighbouring cards itself instead of trusting a rank sent by the client. `version` stops two people dragging the same card; `UNIQUE (column_id, rank)` stops two cards landing in the same gap (recompute and retry once). A background job rebalances columns whose ranks grow beyond 20 characters.

### Exercise 2: Meeting-room booking without overlaps

**Task.** Rooms are booked for arbitrary time ranges, with no overlap against other bookings of the same room; cancelled bookings don't count.

**Solution.** There are no per-day prices, only overlaps to prevent, so use ranges and an exclusion constraint:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE room_booking (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id bigint NOT NULL,
  during tstzrange NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE',
  EXCLUDE USING gist (room_id WITH =, during WITH &&) WHERE (status = 'ACTIVE')
);
INSERT INTO room_booking (room_id, during) VALUES (1, '[2027-01-05 09:00+07, 2027-01-05 10:00+07)');
INSERT INTO room_booking (room_id, during) VALUES (1, '[2027-01-05 09:30+07, 2027-01-05 11:00+07)');
-- ERROR 23P01: conflicting key value violates exclusion constraint
```

In the lab, a 10:00–11:00 booking went straight in thanks to the half-open `[)` range, and an overlapping booking marked `CANCELLED` was accepted too. The application catches SQLSTATE `23P01` and returns 409 Conflict. On MySQL: lock the `room` row with `SELECT ... FOR UPDATE`, check for overlaps, then insert.

## Interview questions

### Junior

:::interview[How do you store multilingual content?]{level=junior}
Either a JSON column of translations in the same table (no JOIN, no schema change for a new language) or a translation table `(entity_id, locale, value)` (full constraints, one index for every language). Always have a fallback language.
:::

:::interview[Why number positions with gaps (1000, 2000) instead of 1, 2, 3?]{level=junior}
Inserting in the middle updates a single row (the midpoint) instead of shifting every row after it. When the gap runs out, renumber or switch to string keys.
:::

:::interview[Why not compute total clicks with count(*) every time the dashboard opens?]{level=junior}
The cost grows with traffic (about 200 ms for 2 million clicks in the lab) and the dashboard is opened constantly. With per-minute pre-aggregation each read sums only 1,440 rows, at the price of up to a minute of delay.
:::

### Mid

:::interview[How do you book 3 homestay nights without double booking?]{level=mid}
One conditional UPDATE with `status = 'OPEN'` over the three dates inside a transaction, then check that exactly 3 rows were updated, and roll back otherwise. A competing transaction waits on the row locks, re-evaluates the condition and updates nothing.
:::

:::interview[How do you store the times of a recurring event?]{level=mid}
Store the local time, an IANA time zone id and the RRULE; generate occurrences for a time window as rows with `start_at timestamptz` for querying. Don't store a fixed offset, because DST changes the offset between occurrences.
:::

:::interview[What are the downsides of a tag array with GIN compared with an N–M table?]{level=mid}
No foreign key, renaming a tag rewrites every row that has it (297 ms versus 2 ms in the lab), GIN slows writes, and it ties you to PostgreSQL. It fits when tags are nearly immutable and reads dominate.
:::

### Senior

:::interview[The slides switch the position column to float when integers run out. How would you review that?]{level=senior}
A float adds only about 40–50 halvings at the same spot (52 mantissa bits), after which the order breaks silently. I'd propose detecting the collision and renumbering in a transaction, or string keys in the "C" collation with a unique constraint and a rebalancing job.
:::

:::interview[Homestay availability: one row per day or date ranges?]{level=senior}
One row per day when price and status vary by day and you need a month view; it costs rows and needs a job to extend the window. Ranges with an exclusion constraint (PostgreSQL) when the main job is preventing overlaps; nothing is pre-generated, but working out free days is harder.
:::

:::interview[How would you count distinct users who clicked in the last 30 days with billions of clicks?]{level=senior}
Exact distinct counts can't be added across days and need memory proportional to the number of users. Use HyperLogLog: one sketch of a few KB per day, and merging 30 sketches gives an estimate within about 1%. If exactness is required, run a batch job.
:::

:::interview[When do you choose a JSON column instead of adding a table or columns?]{level=senior}
When the data is read together, lightly constrained and changes shape often. Any field that starts showing up in `WHERE`, JOINs, constraints or separate updates gets promoted to a column or a table; a generated column or expression index is the stopgap.
:::

## Useful phrases for interviews

- "The slide's answer works, but let me state the numbers I'm assuming first: two hundred thousand rows, mostly reads."
- "A JSON column is fine for display-only translations; once there's a translation workflow, I'd move to a translation table."
- "Floats only buy you about fifty midpoints, so I'd use fractional indexing with a rebalancing job."
- "Booking is one conditional update, and the row count must equal the number of nights or we roll back."
- "Recurring events are defined in local time, so I store the IANA zone and expand occurrences in wall-clock time."
- "Total clicks is an additive counter; HyperLogLog is for distinct counts."
- "I'd serve the dashboard from a per-minute rollup and accept up to a minute of staleness."
- "When a JSON field starts appearing in WHERE clauses, it's telling us it wants to be a column."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
