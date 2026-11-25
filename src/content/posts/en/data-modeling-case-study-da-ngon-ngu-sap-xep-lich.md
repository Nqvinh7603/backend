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

Six senior-interview problems that apply the process from [part 1](/en/posts/quy-trinh-data-modeling-va-table-template), each following **problem → options → choice → where it breaks**. SQL was run on PostgreSQL 16 (a few bits on MySQL 8.4); your numbers will differ, but the ratios hold. Worth reading first: [Indexes, EXPLAIN, N+1 and pagination](/en/posts/database-phan-3).

:::summary
- Translations: a JSON column if only displayed, a translation table if there is a translation workflow.
- Drag and drop: integers with gaps plus renumbering, or string keys; floats don't save you.
- Homestay: one row per day; booking is a conditional UPDATE, and **check the row count**.
- Recurring events: local time + an IANA time zone id + an RRULE; never add days in UTC.
- Tags: the N–M table is the source of truth; an array + GIN reads fast but has no foreign key.
- Total clicks: a per-minute rollup table; HyperLogLog only counts **distinct** values.
- The #1 trap: a JSON field in a `WHERE` clause wants to be a column.

**Picture it:** every case study is a balance scale: on one side the query that runs most, on the other the constraint you must keep.
:::

**At a glance:**

```mermaid
flowchart LR
  CS[Case studies] --> T["Translations: JSON or table"]
  CS --> K["Drag-drop: gaps / fractional"]
  CS --> H["Homestay: one row per day"]
  CS --> R["Recurring: local + IANA + RRULE"]
  CS --> TG["Tags: N–N table"]
  CS --> CL["Clicks: per-minute rollup"]
  J{"JSON field in WHERE?"} -->|yes| COL[Make it a column]
  J -->|no| KJ[Keep JSON]
```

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

## 1. Multilingual content

**Key idea:** if translations are only displayed, a JSON column is enough; with a translation workflow (reviews, knowing which copy is stale), use a translation table.

**Problem.** Job titles in several languages: adding a language must not change the schema, a missing translation falls back to a default language, and users search by translated name. 200,000 rows, 2–3 languages each, far more reads than writes.

JSON column `{"vi": ..., "en": ...}`: `CHECK (title ? 'en')` keeps the fallback, and each searchable language gets an expression index such as `title->>'vi'`.

:::tradeoff[A JSON translation column or a separate translation table]{level=senior}
JSON column: no JOIN, but you can't tell which translation is stale. Translation table: constraints and per-translation metadata, at the cost of a JOIN and a longer fallback.
:::

::::deep[The three options, lab SQL, index sizes and the MySQL version]
| Option | Adding a language | Reading one row | Searching a translation | Constraints |
| --- | --- | --- | --- | --- |
| A. JSON column `{"vi": ..., "en": ...}` | No schema change | No JOIN | Expression index or GIN | CHECK only |
| B. Translation table `(entity_id, locale, value)` | No schema change | JOIN, fallback needs `DISTINCT ON` | One `(locale, value)` index | NOT NULL, FK, metadata |
| C. One column per language | **Schema change** | Simplest | Plain index | Full |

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

- `title->>'vi' = ...` used the expression index, `title @> '{"vi": ...}'` used the GIN index, and an insert without `en` was rejected by the CHECK.
- Option B on the same data: 466,666 rows, 60 MB (A plus its two indexes: 68 MB). The fallback is written as `DISTINCT ON (j.id) ... ORDER BY j.id, (t.locale = 'ja') DESC`.
- MySQL 8.4 indexes a JSON field through a generated column `AS (title->>'$.vi') STORED` or a functional index `((CAST(title->>'$.en' AS CHAR(200)) COLLATE utf8mb4_bin))`. In the lab, a plain `WHERE title->>'$.en' = ...` still used the functional index.

**How to choose:**

- **JSON column**: a new language needs no schema change. Fits when few fields are translated, they are mostly displayed, and search happens in one or two languages.
- **Translation table** `(entity_id, locale, field, value)`: full constraints, per-translation metadata (source version, review status), one index for every language. Fits when there is a real translation workflow.
- **One column per language**: only for a small, fixed set of languages.
- Real multilingual full-text search (tokenizing, accent folding) belongs in a search engine.
::::

## 2. Drag-and-drop ordering in a to-do list

**Key idea:** number positions with gaps so each drag writes one row; when a gap runs out, renumber, don't switch to floating point.

**Problem.** Users drag to reorder 10–1,000 tasks; reading must be cheap (`ORDER BY` on an index) and each drag writes **one row**.

Number positions 1000, 1500, 2000, 3000; a new item gets `(upper + lower) / 2`.

| Option | Writes per drag | When it runs out |
| --- | --- | --- |
| Integers with gaps | 1 row | Renumber the whole list |
| String keys (fractional indexing, LexoRank style) | 1 row | Never, keys grow; `"C"` collation |
| Linked list (`prev_id`) | 2–3 rows | Reading needs recursion |

:::pitfall[Switching positions to floating point does not fix running out of room]{level=senior}
`FLOAT`/`DOUBLE` buys only ~43 halvings (between 1000 and 1001) before two tasks share a position, with no error.
:::

:::pitfall[String ordering keys must be compared with the "C" collation]{level=mid}
Linguistic collations make the database and the app sort differently; declare `rank text COLLATE "C"` (PostgreSQL) or `ascii_bin` (MySQL).
:::

::::deep[Renumbering in one UPDATE, the Java string-key code and the test results]
**Why floats run out fast.** The Java lab: there are only 43 distinct `double` midpoints between 1000 and 1001. The real fix when a gap runs out: renumber the whole list in one transaction, or use string keys with a rebalancing job. With positions 1, 2, 3, inserting in the middle shifts every row after it, hence the gaps. Between 1000 and 2000 there are 53 midpoints, because each halving uses up one of the 52 mantissa bits. In practice floats buy only about 40–50 more halvings.

**Renumbering** is a single `UPDATE ... FROM (SELECT id, row_number() OVER (ORDER BY pos) * 1000 ...)` after a `SELECT ... FOR UPDATE` on the list. The `UNIQUE (list_id, pos)` constraint is declared `DEFERRABLE INITIALLY DEFERRED` so it tolerates temporary duplicates mid-statement (lab: 1000, 1001, 1250, 2000 became 1000, 2000, 3000, 4000).

**String keys** (fractional indexing): the position is a string compared lexicographically, and between any two strings there is always a third, like inserting page "12a" between pages 12 and 13 of a notebook. A Java 21 implementation with base-36 digits:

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

- The last digit is always the midpoint of a gap of width ≥ 2, so it is never `'0'`, which means you can always insert before any key.
- 100,000 inserts at random positions kept the order intact, with a longest key of 8 characters.
- 10,000 inserts **at the same spot** pushed the key to 2,001 characters. That is why real LexoRank implementations still have a rebalancing job for keys that pass a length threshold.

**Collation.** Fractional indexing relies on byte order (`'0' < '9' < 'a' < 'z'`), the same as `String.compareTo` in Java. Linguistic collations have their own rules for case. Use only lowercase letters and digits in the keys. For small lists, integers plus renumbering are enough.
::::

## 3. Homestay availability calendar

**Key idea:** one row per (homestay, date); booking is a conditional UPDATE on `status = 'OPEN'`, and the row count must equal the number of nights.

**Problem.** A per-day calendar with status and price (weekends and holidays cost more). Queries: "which homestays are free for 3 nights from 24 December" and "book those 3 nights". 10,000 homestays, bookings up to a year ahead.

Table `homestay_availability(homestay_id, stay_date, price, status, booking_id)`, primary key `(homestay_id, stay_date)`, `status` in `OPEN | BOOKED | BLOCKED`, 365 rows pre-generated.

**Finding free homestays:** Parallel Seq Scan 139 ms; a partial covering index holding only free nights: 5 ms. **Booking:**

```sql
UPDATE homestay_availability SET status = 'BOOKED', booking_id = 101
WHERE homestay_id = 42 AND stay_date >= '2026-12-24' AND stay_date < '2026-12-27'
  AND status = 'OPEN';    -- must be exactly 3 rows, otherwise ROLLBACK
```

:::pitfall[Booking several nights without checking the updated row count leaves partial bookings]{level=mid}
If one night is already taken, the statement still succeeds with fewer rows, and the booking holds 2 of 3 nights.
:::

::::deep[Homestay lab: the window job, the free-night index, sizing and the three-session test]
```sql
-- daily job that extends the booking window; safe to run any number of times
INSERT INTO homestay_availability (homestay_id, stay_date, price)
SELECT h.id, d::date, h.base_price
FROM homestay h, generate_series(current_date, current_date + 365, interval '1 day') d
ON CONFLICT (homestay_id, stay_date) DO NOTHING;

CREATE INDEX ha_open_by_date ON homestay_availability (stay_date, homestay_id)
  INCLUDE (price) WHERE status = 'OPEN';

SELECT homestay_id, sum(price) AS total
FROM homestay_availability
WHERE stay_date >= '2026-12-24' AND stay_date < '2026-12-27' AND status = 'OPEN'
GROUP BY homestay_id HAVING count(*) = 3 LIMIT 20;
-- Index Only Scan using ha_open_by_date, 5 ms
```

**Why a separate index:** the primary key leads with `homestay_id`, so it can't help a search by date. Pre-generating 365 rows means repricing a day touches exactly one row.

**Sizing:** 10,000 × 365 = 3.65 million rows, 367 MB; at 100,000 homestays that is about 3.6 GB, so past dates should move to a history table.

**Why it's safe under concurrency:** a later transaction waits on the row locks and re-checks `status = 'OPEN'`. The lab wraps the booking in a `DO` block with `GET DIAGNOSTICS n = ROW_COUNT` and raises an exception when it isn't 3.

- Session 1 books 24–26 December, sleeps 2 seconds, then commits.
- Session 2 books the same three nights, waits on the row locks, then re-evaluates `status = 'OPEN'` against the new row versions and updates **0 rows**.
- Session 3 books 26–28 December (one night overlapping), updates 2 rows, sees `2 <> 3` and rolls back; the 27th and 28th stay `OPEN`.

In Java: compare the return value of `executeUpdate` with the number of nights, and throw if it's wrong so `@Transactional` rolls back.

**Per-day rows or date ranges:**

- **One row per day**: repricing a day is easy, and double booking is blocked by the conditional UPDATE. Costs rows, needs a job to extend the window and clean up old days; a 30-night booking locks 30 rows.
- **Bookings stored as a `daterange`** plus `EXCLUDE USING gist (homestay_id WITH =, stay WITH &&)` on PostgreSQL: the database itself rejects overlapping bookings, nothing is pre-generated, and special prices live as sparse override ranges. The price is that "which days are free" has to be derived from ranges, and MySQL has no such feature.
- Choose per-day rows when price and status change day by day and you need a month view; choose ranges when the main job is preventing overlaps (meeting rooms, car rentals).
::::

## 4. Recurring calendar events

**Key idea:** store the recurrence rule in local time + an IANA time zone id, and pre-generate occurrences as `timestamptz` rows for a weekly range scan.

**Problem.** Events repeat daily or weekly, possibly forever; the main screen is "my events this week"; users live in different time zones.

Pre-generating only a `time_slots` table (local time, time zone) misses:

| Missing | Why |
| --- | --- |
| iCalendar RRULE (`'FREQ=WEEKLY;BYDAY=MO'`) | Keep generating once the window runs out |
| Exceptions | Moved or cancelled occurrences |
| Daylight saving time (DST) | The offset changes twice a year |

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

:::pitfall[Generating recurring events by adding 7 days to a UTC instant drifts across DST]{level=senior}
Store a `timestamp` without offset + an **IANA time zone id** (not `+07:00`), generate in local time, then apply `AT TIME ZONE tz`. `Asia/Ho_Chi_Minh` has no DST (always 02:00Z), so tests run in Vietnam always pass.
:::

::::deep[The series schema, non-existent local times, exceptions and a two-sided weekly query]
A recurring schedule is defined in local time ("9 a.m. on Mondays in Berlin"), so adding `interval '7 days'` to a UTC `timestamptz` shifts the meeting to 10:00 after the summer-time switch. Background in [Dates and times in the backend](/en/posts/datetime-timezone-cho-backend).

The `recurring_event` table holds the series definition: `tz` (an IANA id such as `'Europe/Berlin'`), `first_local_start timestamp` (local time, no offset), `duration`, `rrule` and `materialized_until`. Generated occurrences live in:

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

**Non-existent times.** 02:30 on 28 March doesn't exist in Berlin; PostgreSQL maps it to 01:30Z (03:30 summer time).

**Exceptions.** Moving the 5 April occurrence to Tuesday 14:00 means changing `start_at`, keeping `original_local_start` and setting `is_exception`; cancelling 12 April means `status = 'CANCELLED'`. The generation job (a 6–12 month window, recorded in `materialized_until`) uses `ON CONFLICT ... DO NOTHING`, so it never overwrites exceptions. Editing "this and following occurrences" splits the series in two.

**The weekly query** (the week is in the viewer's time zone):

```sql
SELECT * FROM event_occurrence
WHERE owner_id = 7 AND status = 'ACTIVE'
  AND start_at <  timestamp '2027-04-12 00:00' AT TIME ZONE 'Asia/Ho_Chi_Minh'
  AND end_at   >  timestamp '2027-04-05 00:00' AT TIME ZONE 'Asia/Ho_Chi_Minh'
  AND start_at >= timestamp '2027-04-05 00:00' AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '1 day';
```

With only the overlap condition, the `Index Cond` contains just `start_at <`, so it rescans every past occurrence. The last line adds a lower bound of "week start minus the maximum event length" so the range scan has two ends.
::::

## 5. Tagging

**Key idea:** the N–M table `post_tag` is the source of truth (foreign keys, cheap renames); a `tags` array + GIN only wins when tags are nearly immutable.

**Problem.** Query (1) the tags of a post runs far more often than (2) the posts with a tag. 300,000 posts, 2,000 tags, 4 tags per post, one popular tag (20% of posts).

N–M table versus a `tags text[]` column + GIN (an inverted index) on PostgreSQL:

| Lab | Array + GIN | N–M |
| --- | --- | --- |
| Read a post's tags | 0.01 ms | 0.07 ms |
| Rename a popular tag | 297 ms (rewrites 60,472 rows) | 2 ms (one row) |

:::tradeoff[An N–M table or an array column with GIN for tags]{level=senior}
When tags have a lifecycle (renames, merges, moderation), the N–M table is the source of truth and the array is just a denormalized read copy.
:::

::::deep[Measurements for N–M versus array + GIN on 300,000 posts]
| Query | N–M (`post_tag` + `tag`) | `tags` array + GIN |
| --- | --- | --- |
| Tags of post 4242 | Index Only Scan + Nested Loop, 0.07 ms | One row by PK, 0.01 ms |
| Newest 20 posts with a rare tag (626 posts) | 1.3 ms | 1.1 ms |
| Count posts with both of two tags | Two JOINs or `HAVING` | `tags @> ARRAY['tag1','tag777']`, Bitmap Index Scan, 0.3 ms |
| Rename a popular tag (60,472 posts) | Update 1 `tag` row, 2 ms | Rewrite 60,472 `post` rows, 297 ms |
| Size | `post_tag` 146 MB | GIN 4.3 MB (+ arrays inside `post`) |

For a rare tag with `ORDER BY created_at DESC LIMIT 20`, the planner skipped GIN: it walked the `created_at` index backwards and filtered the arrays (discarding 8,660 rows).

- **N–M table** `post_tag(post_id, tag_id)`: foreign keys, renaming a tag touches one row, per-tag counts come from a `(tag_id, post_id)` index, and it works on any database. The cost is a JOIN and a large link table.
- **Array column + GIN** (PostgreSQL): reading tags is reading one row, multi-tag filters use `@>`/`&&`, and the index is small. The cost: no foreign key (typos get in), renaming a tag rewrites every post that has it, and GIN slows writes.
- GIN (each value points back to the rows that contain it) only pays off when filtering on several tags.
- The "(1) more than (2)" priority favours the array **if** tags are nearly immutable, or if you store `tag_id int[]` instead of names.
::::

## 6. Reporting: total clicks in the last day

**Key idea:** read a per-minute rollup table instead of `count(*)`; up to a minute of delay, a ~1 ms read.

**Problem.** A dashboard shows total clicks over the last 24 hours and opens hundreds of times a minute. 2 million clicks a day, 3 days kept (6 million rows).

Lab: `count(*)` 180–270 ms and growing; summing 1,440 rollup rows 1.2 ms. The job must be idempotent: every minute it recomputes the last 5 minutes, catching late clicks.

:::pitfall[HyperLogLog counts distinct values, not total clicks]{level=mid}
HLL **counts distinct values** (how many people clicked) in a few KB with about 1% error. Summing exact per-minute counts for total clicks is already cheap.
:::

::::deep[Comparing five approaches, the per-minute rollup SQL and materialized views]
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

**Distinct counts are the expensive part:** HyperLogLog often gets listed among the estimation options for total clicks, but it solves a different problem. In the lab, `count(DISTINCT user_id)` over 2 million clicks took 384 ms and can't be summed across minutes; HLL sketches (Redis `PFADD`/`PFCOUNT`, the `hll` extension) can be merged.

:::til[The planner already knows roughly how many rows there are, for free]{level=mid}
`SELECT reltuples FROM pg_class WHERE relname = 'click'` returned 6,000,048 for a 6-million-row table; `EXPLAIN` on the 24-hour filter estimated `rows=1998926` against an actual 2,000,000 (0.05% off). The catch: statistics must be fresh (before `ANALYZE`, the planner guessed 30,000 rows). InnoDB's `TABLE_ROWS` is far less accurate.
:::
::::

## Recap: what "leverage JSON" should really mean

**Key idea:** JSON is for data read together with few constraints; anything needing constraints, JOINs or renames becomes a column or table.

| | Examples |
| --- | --- |
| **Good fit for JSON** | Displayed translations, extension attributes, partner payloads |
| **Poor fit** | Tags with a lifecycle, money, workflow state (they need partial updates and constraints) |

A JSON field in a `WHERE` needs an expression index or a generated column: ask why it isn't a column yet.

::::deep[The three usual takeaways]
Three takeaways often come up: leverage JSON; use normalization *and* denormalization; pre-generate time slots when you need to query by time. The last two hold up; the first needs narrowing as in the table above.
::::

## Exercises

### Exercise 1: Drag and drop on a multi-column Kanban board

**Task.** Cards live in columns (To do, Doing, Done) and can be dragged within a column or across columns, safely when two people drag at the same time.

::::deep[Solution 1: string ranks, a version column and a unique constraint]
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

- The server computes `newRank = between("i", "r")` from the two neighbouring cards itself instead of trusting a rank sent by the client.
- `version` stops two people dragging the same card.
- `UNIQUE (column_id, rank)` stops two cards landing in the same gap (recompute and retry once).
- A background job rebalances columns whose ranks grow beyond 20 characters.
::::

### Exercise 2: Meeting-room booking without overlaps

**Task.** Rooms are booked for arbitrary time ranges, with no overlap against other bookings of the same room; cancelled bookings don't count.

::::deep[Solution 2: tstzrange and an exclusion constraint]
There are no per-day prices, only overlaps to prevent, so use ranges and an exclusion constraint:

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

- In the lab, a 10:00–11:00 booking went straight in thanks to the half-open `[)` range, and an overlapping booking marked `CANCELLED` was accepted too.
- The application catches SQLSTATE `23P01` and returns 409 Conflict.
- On MySQL: lock the `room` row with `SELECT ... FOR UPDATE`, check for overlaps, then insert.
::::

## Remember

- [ ] Pick a JSON column or a translation table, and always keep a fallback language.
- [ ] Why floats don't save drag-and-drop ordering, and the two alternatives.
- [ ] Book several nights with one UPDATE and check the row count.
- [ ] Expand recurring events in local time + an IANA id.
- [ ] Tags: the N–M table is the source of truth, the array is a read copy.
- [ ] Total clicks (an additive counter) differ from distinct users (HyperLogLog).

## Useful phrases for interviews

- "The textbook answer works, but let me state the numbers I'm assuming first: two hundred thousand rows, mostly reads."
- "A JSON column is fine for display-only translations; once there's a translation workflow, I'd move to a translation table."
- "Floats only buy you about fifty midpoints, so I'd use fractional indexing with a rebalancing job."
- "Booking is one conditional update, and the row count must equal the number of nights or we roll back."
- "Recurring events are defined in local time, so I store the IANA zone and expand occurrences in wall-clock time."
- "Total clicks is an additive counter; HyperLogLog is for distinct counts."
- "I'd serve the dashboard from a per-minute rollup and accept up to a minute of staleness."
- "When a JSON field starts appearing in WHERE clauses, it's telling us it wants to be a column."
