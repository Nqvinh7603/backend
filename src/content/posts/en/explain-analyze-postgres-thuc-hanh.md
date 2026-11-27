---
title: "A PostgreSQL index lab on an airline dataset: B-tree, hash, LIKE, composite and covering indexes"
description: "Hands-on EXPLAIN ANALYZE on PostgreSQL 18 and 2 million bookings: with and without an index, B-tree vs hash, LIKE with collations and pg_trgm, when the planner skips an index, composite column order and skip scan, ORDER BY, covering indexes with INCLUDE, and how to review indexes an AI proposes."
date: 2026-11-18
area: database
level: senior
kind: practice
series: backend-advanced
tags: [composite-index, covering-index, hash-index, pg-trgm, index-selectivity, explain-analyze]
---

> **Query optimization** series: [1. How SQL runs and reading execution plans](/en/posts/sql-chay-the-nao-va-execution-plan) · **2. PostgreSQL index lab on an airline dataset** · [3. Join algorithms and partitioning](/en/posts/join-algorithm-va-partition)

:::summary
```mermaid
flowchart LR
  Q["Query"] --> P["What % of the table?"]
  P -->|"a small part"| I["Index: equality first, range last"]
  P -->|"most of it"| S["Seq Scan is right"]
  I --> B["Measure in Buffers, not ms"]
```

- Judge an index by pages read (`Buffers`), not milliseconds; PostgreSQL 18 prints `Buffers` in `EXPLAIN ANALYZE` by default.
- A B-tree finds one row in 3.1 million in 4 pages instead of ~29,000; hash wins by one page and only serves `=`.
- Fetching 94% of the table, Seq Scan is right; forcing the index reads 1.97 million pages, 9 times slower.
- Composite: **equality** columns first, **range/sort** last; "high cardinality first" is the wrong rule.
- PostgreSQL 18 skip scan rescues a leading column with few values; it doesn't rescue a wrong column order.

**Read on if:** you're about to add an index for a slow query, or reviewing a `CREATE INDEX` an AI wrote.
:::

::::sheet
### Measure in pages, not milliseconds
`EXPLAIN ANALYZE` prints the real plan plus the **number of pages** (8 KB blocks) read; since PostgreSQL 18 you don't need to add `BUFFERS`. Trust `Buffers` over timings, which shift with the cache.

```sql
EXPLAIN ANALYZE
SELECT * FROM tickets0
WHERE ticket_no = '0005434508964';
-- No index: Parallel Seq Scan
--   ~29,000 pages, 55–72 ms
-- B-tree: Index Scan, 4 pages, 0.07 ms
-- Table 10x larger: B-tree ~1 level taller
```

### Hash indexes and LIKE
Hash only serves `=` and beats a B-tree by just one page, so default to **B-tree**. With a language **collation** such as `en_US.utf8`, a plain B-tree usually won't serve `LIKE 'abc%'`.

- `LIKE 'abc%'`: an index with `COLLATE "C"` or `text_pattern_ops`
- `LIKE '%abc'`: no B-tree helps, use `pg_trgm` + GIN
- Hash with `>=`: unusable, falls back to Seq Scan
- MySQL InnoDB uses indexes for `LIKE 'abc%'` normally

### When the planner skips the index
An index pays off only when you fetch a **small part** of the table. With scattered data (**correlation** near 0), an Index Scan rereads the same pages hundreds of times.

| `book_date` range | Plan | Time |
| --- | --- | --- |
| 1 day (0.26%) | Bitmap Heap Scan | 19 ms |
| 1 year (94%) | Seq Scan | 132 ms |
| 1 year, index forced | Index Scan, 1.97M pages | 1,194 ms |

### Column order in composite indexes
A B-tree narrows the range on only one column; columns after a range just filter. **Equality** columns first, **range/sort** columns last, regardless of cardinality.

```mermaid
flowchart TD
  Q["total_amount >= 400000 AND book_date in 1 day"]
  Q --> A["(book_date, total_amount)"]
  Q --> B["(total_amount, book_date)"]
  A --> A1["Narrows to 0.26%: 33 pages"]
  B --> B1["Narrows to 16%: 1,370 pages"]
```

### ORDER BY and covering indexes
Index `(a, b)` returns rows ordered by `b` only when `a` is an **equality**; a range on `a` still needs a Sort. **`INCLUDE`** adds columns to the leaves for an Index Only Scan.

```sql
CREATE UNIQUE INDEX seats0_pk
  ON seats0 (aircraft_code, seat_no)
  INCLUDE (fare_conditions);
-- Index Only Scan, Heap Fetches: 0, 4 pages
-- UNIQUE still covers (aircraft_code, seat_no)
```

### Remember
- Tie every index to a real query.
- PostgreSQL doesn't index foreign keys for you.
- Every extra index is one more write per `INSERT`.
- Reports scanning most rows: summary tables or BRIN.
### Interview points
- When does Seq Scan beat an index? → Fetching most rows, scattered data.
- Composite column order? → Equality first, range or sort last.
- Why doesn't `LIKE 'abc%'` use the index? → Non-`C` collation; needs `text_pattern_ops`.
### Common mistakes
- "High cardinality first": wrong once you measure on real data.
- Trusting a full `Index Cond` without checking `Buffers`.
- Reading the plan of another table: check the table name in the plan.
::::

## 1. The real problem

The "bookings today, price from 4 million" screen reads 1,370 index pages even though both columns are indexed. Swap the two columns and the same query reads 33 pages. Having an index is not the same as having the right one.

## 2. Why an index is fast or useless

**Key idea:** a B-tree is a sorted list; it's fast only when the query can mark off a small **contiguous stretch** of that list.

Picture a phone book sorted by surname, then first name: "Nguyen An" is one page; "surnames A to M, first name An" means flipping through half the book.

```mermaid
flowchart LR
  W["WHERE"] --> E["Equality column: jump to one point"]
  E --> R["Range column: read one stretch"]
  R --> F["Columns after the range: filter entry by entry"]
  F --> H["Read the heap for every match"]
```

Not specific to PostgreSQL: InnoDB, SQL Server and MongoDB all use trees sorted by a composite key.

| Symptom | Root cause |
| --- | --- |
| An index exists but you get a Seq Scan | most of the table is fetched, or the collation stops `LIKE` becoming a range |
| The right columns, yet thousands of pages read | the range column sits before the equality column |
| A Sort remains although the index has the sort column | the column before it is a range, not an equality |
| Index Scan slower than Seq Scan | scattered data, one heap read per row |

## 3. Mental model

**Key idea:** before creating an index, write down the query, the share of rows it fetches and the kind of each condition (equality, range, sort); column order follows the kind of condition.

| Tool | Use when | Don't use when |
| --- | --- | --- |
| Single-column B-tree | equality, range, `ORDER BY ... LIMIT` on a small part of the table | fetching most of the table |
| Composite `(equality, range)` | several conditions at once, one hot query | ordering columns by cardinality |
| `INCLUDE` | skip the heap for a hot query, keep `UNIQUE` semantics | the column changes often (loses HOT updates) |
| Hash | equality only, long keys, measured | range, sort, unique |
| `pg_trgm` + GIN | `LIKE '%abc'`, substring search | relevance ranking, language-aware search |
| BRIN | time column written in order | shuffled data, single-row lookups |
| No index (summary table, replica) | reports scanning most of the table | queries inside a request |

An index with no query attached is a spare index: all it adds is one more write per `INSERT`.

::::deep[Case study: designing indexes for a flight booking schema]
**Task:** a booking schema like the demo database; about 20 reads per write, booking must be fast when sales open, revenue reports run overnight, no "just in case" indexes.

| # | Query | Index |
| --- | --- | --- |
| Q1 | Find flights: `departure_airport = ? AND arrival_airport = ? AND scheduled_departure` within one day, sorted by time | `flights (departure_airport, arrival_airport, scheduled_departure)`: two equality columns first, range and sort last |
| Q2 | Tickets of one booking | `tickets (book_ref)`: PostgreSQL **doesn't create** indexes for foreign keys |
| Q3 | Passengers on one flight (check-in, seating) | `ticket_flights (flight_id)`: the PK starting with `ticket_no` doesn't help |
| Q4 | Seats assigned on a flight, no double assignment | `UNIQUE boarding_passes (flight_id, seat_no)`: both a business rule and an index |
| Q5 | Look up by passenger document | `tickets (passenger_id)`; add `pg_trgm` carefully if partial matches are needed |
| Q6 | Revenue report by booking date | No B-tree for an overnight report; use a daily summary table, or BRIN if data is written in time order |

**Chosen:** five indexes for Q1–Q5; Q6 scans most of the data (step 4), so it goes another way. A pull request adding an index must include the query and the before/after plans.

This is demo data for measuring. The post [Designing a flight booking database](/en/posts/thiet-ke-database-dat-ve-may-bay) designs the schema from scratch (seat maps, per-seat availability vs counters, overbooking) and picks indexes, including a partial index on free seats.

`bookings(book_ref PK, book_date, total_amount)`, `tickets(ticket_no PK, book_ref FK, passenger_id, passenger_name)`, `flights(flight_id PK, flight_no, scheduled_departure, departure_airport, arrival_airport, status, aircraft_code)`, `ticket_flights(ticket_no, flight_id, fare_conditions, amount, PK (ticket_no, flight_id))`, `boarding_passes(ticket_no, flight_id, seat_no, boarding_no)`.

:::pitfall[PostgreSQL doesn't create indexes for foreign keys]{level=mid}
`REFERENCES bookings` only creates the constraint; the automatic index exists only on the referenced side (the PK of `bookings`). Without an index on `tickets.book_ref`, "tickets of a booking" needs a seq scan. Worse, every delete or key change on `bookings` makes PostgreSQL scan `tickets` to check the constraint.

MySQL InnoDB does create an index on an FK column if none exists. Good habit: index every FK column, unless the table is tiny or you never join or delete through it.
:::

:::tradeoff[Every extra index is one more write for every INSERT]{level=senior}
- Gain: a specific read query gets many times faster.
- Cost: every `INSERT`, and every `UPDATE` touching an indexed column, writes to that tree too and generates WAL. Indexes take `shared_buffers` and push other data out of cache; changing an indexed column loses HOT updates; `VACUUM` has more work.
- How to decide: tie each index to a query and its frequency; prefer one composite serving several queries over many single-column ones; periodically drop indexes with `idx_scan = 0` (after making sure they don't back a unique constraint or a rare job). Use `CREATE INDEX CONCURRENTLY` to add indexes without blocking writes in production.
:::
::::

## 4. In PostgreSQL 18: a seven-step lab

**Key idea:** each step compares an unindexed copy with an indexed one; guess first, then run `EXPLAIN ANALYZE`; numbers measured on PostgreSQL 18.7.

```bash
docker run -d --name pg-lab -e POSTGRES_USER=lab -e POSTGRES_PASSWORD=lab -e POSTGRES_DB=demo postgres:18
docker exec -it pg-lab psql -U lab -d demo
```

```sql
CREATE TABLE tickets0 AS TABLE tickets;          -- copy without indexes or constraints
VACUUM ANALYZE tickets0;
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE ticket_no = '0005434508964';
-- PostgreSQL 18 prints Buffers and "Index Searches" without asking for BUFFERS
```

| Step | Question | Result |
| --- | --- | --- |
| 1 | Look up one ticket, with and without a B-tree | ~29,000 pages vs 4 pages |
| 2 | Hash or B-tree | `=`: 3 pages vs 4; `>=`: hash unusable |
| 3 | `LIKE 'abc%'`, `LIKE '%abc'` | needs `COLLATE "C"`; suffixes need `pg_trgm` |
| 4 | 1 day, 1 month, 1 year | 94% of the table: Seq Scan is right, forced index 9x slower |
| 5 | Composite column order | 33 pages vs 1,370 pages |
| 6 | `ORDER BY` with a range | a range on the leading column still needs a Sort |
| 7 | Covering index with `INCLUDE` | Index Only Scan, 4 pages |

Other databases: MySQL InnoDB follows the same column-order rule, has had skip scan since 8.0.13 and has no bitmap scans; SQL Server has had `INCLUDE` for a long time.

::::deep[Setup: two ways to get the data and the generator script]
- `CREATE TABLE tickets0 AS TABLE tickets` copies no indexes or constraints.
- Timings are first runs on a laptop: trust `Buffers` (8 KB blocks read) over milliseconds.
- The `postgres:18` image uses the `en_US.utf8` collation and `io_method = worker` (the new asynchronous I/O in 18, used by seq scans, bitmap heap scans and `VACUUM`). The data uses `random()`, so row counts per range drift by a few percent between runs.
- On PostgreSQL 17 and earlier, write `EXPLAIN (ANALYZE, BUFFERS)` to get the same information. PostgreSQL 18 also prints fractional `rows` (`rows=0.33` when split across 3 parallel processes).

Option one: Postgres Pro's **Airlines demo database** (the "big" version, one year of data, about 2.1 million bookings). Download the `.sql` file from their demodb page, `docker cp` it into the container, then `psql -U lab -f demo-big-en.sql`.

Option two, which produced the numbers in this post: generate data of the same shape yourself (about 30 seconds).

```sql
CREATE TABLE bookings (
  book_ref     char(6) PRIMARY KEY,
  book_date    timestamptz NOT NULL,
  total_amount numeric(10,2) NOT NULL
);
INSERT INTO bookings
SELECT upper(lpad(to_hex(g::bigint * 7919 % 16777216), 6, '0')),       -- unique 6-char hex code
       timestamptz '2016-07-20 00:00+00' + random() * interval '390 days',
       3000 + floor(power(random(), 2) * 5667) * 100                      -- 5,667 price levels, skewed low
FROM generate_series(1, 2100000) g;

CREATE TABLE tickets (
  ticket_no      char(13) PRIMARY KEY,
  book_ref       char(6) NOT NULL REFERENCES bookings,
  passenger_id   varchar(20) NOT NULL,                                    -- like '6074 127932'
  passenger_name text NOT NULL
);
INSERT INTO tickets
SELECT lpad((5432000000 + b.rn * 3 + s)::text, 13, '0'), b.book_ref,
       lpad(floor(random() * 10000)::text, 4, '0') || ' ' || lpad(floor(random() * 1000000)::text, 6, '0'),
       (array['IVAN','OLGA','ANNA','PETR'])[1 + floor(random() * 4)] || ' ' || (array['IVANOV','POPOV'])[1 + floor(random() * 2)]
FROM (SELECT book_ref, row_number() OVER () AS rn FROM bookings) b
CROSS JOIN LATERAL generate_series(1, 1 + (b.rn % 3 = 0)::int + (b.rn % 7 = 0)::int) s;   -- 1-3 tickets per booking

CREATE TABLE seats (
  aircraft_code   char(3) NOT NULL,
  seat_no         varchar(4) NOT NULL,
  fare_conditions varchar(10) NOT NULL,
  PRIMARY KEY (aircraft_code, seat_no)
);
INSERT INTO seats
SELECT a, r || l, CASE WHEN r <= 3 THEN 'Business' WHEN r <= 8 THEN 'Comfort' ELSE 'Economy' END
FROM unnest(array['319','320','321','733','763','773','CN1','CR2','SU9']) a,
     generate_series(1, 40) r, unnest(array['A','B','C','D','E','F']) l;

VACUUM ANALYZE;   -- 2,100,000 bookings, 3,100,000 tickets, 2,160 seats
```
::::

::::deep[Step 1: no index vs a B-tree]
**Question:** find one ticket by `ticket_no` in a 3.1-million-row table, with and without an index.

```sql
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE ticket_no = '0005434508964';
CREATE INDEX tickets0_ticket_no_idx ON tickets0 (ticket_no);   -- 1.0 s
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE ticket_no = '0005434508964';
```

| | Plan | Buffers | Time |
| --- | --- | --- | --- |
| No index | Parallel Seq Scan, 2 workers, 1,033,333 rows removed per process | ~29,000 pages | 55–72 ms |
| B-tree | Index Scan, `cost=0.43..8.45`, `Index Searches: 1` | 4 pages | 0.07 ms |

Hundreds of times faster. A table 10 times larger makes the B-tree only about one level taller, so the page count barely moves.
::::

::::deep[Step 2: B-tree vs hash index]
**Question:** for an equality condition, is hash faster than a B-tree? And for a range?

```sql
CREATE TABLE tickets1 AS TABLE tickets;
CREATE INDEX tickets1_ticket_no_hash ON tickets1 USING hash (ticket_no);   -- 3.5 s (B-tree: 1.0 s)
VACUUM ANALYZE tickets1;
EXPLAIN ANALYZE SELECT * FROM tickets1 WHERE ticket_no = '0005434508964';
EXPLAIN ANALYZE SELECT * FROM tickets1 WHERE ticket_no >= '0005438299000';
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE ticket_no >= '0005438299000';
```

| Query | B-tree (`tickets0`) | Hash (`tickets1`) |
| --- | --- | --- |
| `=` | Index Scan, cost 8.45, 4 pages | Index Scan, cost 8.02, 3 pages |
| `>=` (494 rows) | Index Scan, 10 pages, 0.2 ms | **unusable**, Parallel Seq Scan 163 ms |
| Index size | 93 MB | 97 MB |

:::tradeoff[Hash index or B-tree in PostgreSQL]{level=mid}
- **Hash**: slightly better for equality (3 pages vs 4, cost 8.02 vs 8.45). It stores only a 4-byte hash code, so it can be smaller for long keys, but not for short ones like `char(13)` (97 MB vs 93 MB). No range, sorting, `UNIQUE`, multiple columns or index-only scans. Safe only since PostgreSQL 10, when hash indexes became WAL-logged (before that they weren't crash-safe or replicated).
- **B-tree**: serves `=`, ranges, `ORDER BY`, prefix `LIKE`, unique, composite.
- Default to B-tree. Consider hash only for equality-only columns with long keys (URLs, tokens) on very large tables, and only after measuring.
:::
::::

::::deep[Step 3: LIKE, collations and pg_trgm]
**Question:** does a plain index on `passenger_id` serve `LIKE '6074 12%'`? And `LIKE '%57 003177'`?

A language collation (string comparison rules) such as `en_US.utf8`, the Docker image default, doesn't sort by byte order, so a B-tree usually can't turn a `LIKE` prefix into a range.

```sql
CREATE INDEX tickets0_pid_idx ON tickets0 (passenger_id);
EXPLAIN SELECT * FROM tickets0 WHERE passenger_id = '3453 429919';     -- Index Scan
EXPLAIN SELECT * FROM tickets0 WHERE passenger_id LIKE '6074 12%';     -- Parallel Seq Scan!
```

You need a byte-order index; the planner then rewrites the prefix as a range:

```sql
CREATE INDEX tickets0_pid_c_idx ON tickets0 (passenger_id COLLATE "C");
-- or: CREATE INDEX ... ON tickets0 (passenger_id text_pattern_ops);
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE passenger_id LIKE '6074 12%';
```

```text
Index Scan using tickets0_pid_c_idx on tickets0  (actual time=0.107..0.225 rows=3.00 loops=1)
  Index Cond: (((passenger_id)::text >= '6074 12'::text) AND ((passenger_id)::text < '6074 13'::text))
  Filter: ((passenger_id)::text ~~ '6074 12%'::text)
  Index Searches: 1
  Buffers: shared read=6
```

A leading wildcard (`'%57 003177'`) gives the tree no starting point: still a Parallel Seq Scan, 114 ms. For suffix or substring search use a **trigram index** (an index on every three-character chunk):

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX tickets0_pid_trgm ON tickets0 USING gin (passenger_id gin_trgm_ops);  -- 3.1 s, 74 MB
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE passenger_id LIKE '%57 003177';
-- Bitmap Index Scan on tickets0_pid_trgm → Bitmap Heap Scan, 285 pages, 7 ms
```

:::pitfall[A plain B-tree usually won't serve LIKE 'abc%' when the database uses a non-C collation]{level=mid}
With `en_US.UTF-8` (the default of many installs), `CREATE INDEX ON t (col)` serves `col = ?` but **not** `col LIKE 'abc%'`; the plan silently falls back to a Seq Scan.

- You need a separate index with `COLLATE "C"` or `text_pattern_ops`. That index, in turn, doesn't serve `ORDER BY col` in the language collation.
- No B-tree helps with `'%abc'`: use `pg_trgm` with GIN (fast reads, slower writes) or GiST, or an expression index on `reverse(col)` if you only search suffixes.
- MySQL InnoDB can use an index for `LIKE 'abc%'` with ordinary collations.
:::

`pg_trgm` doesn't rank relevance, has no analyzer for accented Vietnamese and doesn't suggest as you type. If you need those, or search load starts to hurt the transactional database, see [Elasticsearch: analyzers, inverted index and mapping](/en/posts/elasticsearch-indexing-co-ban) (it opens with the "PostgreSQL or add Elasticsearch" trade-off).
::::

::::deep[Step 4: when the planner skips the index]
**Question:** `book_date` is indexed. Which plan for one day, one month, one year? Guess first.

```sql
CREATE TABLE bookings0 AS TABLE bookings;
CREATE INDEX bookings0_book_date_idx ON bookings0 (book_date);
VACUUM ANALYZE bookings0;
EXPLAIN ANALYZE SELECT * FROM bookings0
WHERE book_date >= '2017-03-01' AND book_date < '2017-03-02';     -- vary the range: 1 day / 1 month / 1 year
```

| Range | Rows (share of table) | Plan | Buffers | Time |
| --- | --- | --- | --- | --- |
| 1 day | 5,461 (0.26%) | Bitmap Heap Scan, 4,523 heap blocks | ~4,540 | 19 ms |
| 1 month | 166,448 (8%) | Bitmap Heap Scan, 13,376 heap blocks | ~13,830 | 72 ms |
| 1 year | 1,965,028 (94%) | **Seq Scan** | 13,385 | 132 ms |
| 1 year, index forced (`enable_seqscan`, `enable_bitmapscan` = off) | 1,965,028 | Index Scan | **1,970,265** | 1,194 ms |

`correlation` measures how well the on-disk row order matches the column order (1 = matches, 0 = shuffled). `book_date` is 0.005: one day's 5,461 rows are spread over 4,523 pages.

One year: the Index Scan touches the heap almost 2 million times, while the Seq Scan reads 13,385 pages exactly once. The planner is right.

:::pitfall[An index only pays off when you fetch a small part of the table]{level=mid}
One year: Seq Scan 132 ms, forced index 1,194 ms. The switch-over point depends on correlation, row width, `random_page_cost` and how much data is cached. With scattered data it's usually a few percent of the table; it can be much higher when data is written in order. Reports that scan most of a table need another approach: summary tables, time partitioning, or running on a replica.
:::

:::til[BRIN index: a few hundred KB for a time column written in order]{level=senior}
Data inserted in time order (logs, events, transactions) has `correlation` near 1. Then **BRIN** (`CREATE INDEX ... USING brin (created_at)`) stores only the min/max of each 128-page block: a few hundred KB for hundreds of millions of rows instead of several GB for a B-tree, and time-range scans stay efficient. The catch: BRIN is useless on shuffled data (like the random `book_date` here) and doesn't serve single-row lookups.
:::
::::

::::deep[Step 5: column order in a composite index]
A range on one column narrows the scan only up to that column; later columns just filter. The kind of condition decides the order, not cardinality (the number of distinct values).

**Question:** `total_amount >= 400000 AND book_date` within one day: `(book_date, total_amount)` or `(total_amount, book_date)`?

```sql
SELECT count(DISTINCT book_date), count(DISTINCT total_amount) FROM bookings;   -- 2,100,000 and 5,667
SELECT count(*) FROM bookings WHERE total_amount >= 400000;                      -- 342,393 (16%)

CREATE INDEX bookings0_date_amount ON bookings0 (book_date, total_amount);
CREATE TABLE bookings1 AS TABLE bookings;
CREATE INDEX bookings1_amount_date ON bookings1 (total_amount, book_date);
-- the same query on both tables:
-- WHERE total_amount >= 400000 AND book_date >= '2017-03-01' AND book_date < '2017-03-02'
```

| Index | Plan | Index pages read | Time |
| --- | --- | --- | --- |
| `(book_date, total_amount)` | Bitmap Index Scan, `Index Searches: 1` | **33** | 4.9 ms |
| `(total_amount, book_date)` | Bitmap Index Scan, `Index Searches: 28` | **1,370** | 10.8 ms (5.7 ms warm) |

Both plans list **both conditions** in `Index Cond`; the difference is the region read: every entry with `total_amount >= 400000` (16% of the index) vs a single day (0.26%). `Index Searches: 28` is PostgreSQL 18 skip scan jumping over a few gaps, but it still reads most of that 16%.

Change to `total_amount = 450000` with `book_date` in one month, and the ranking flips.

| Index | Pages read | Time |
| --- | --- | --- |
| `(total_amount, book_date)` | 3 index pages + 22 heap pages | 0.16 ms |
| `(book_date, total_amount)` | 663 pages | 5.8 ms |

:::pitfall["High-cardinality column first" is the wrong rule for composite indexes]{level=senior}
1. **Equality** columns first.
2. **Range** or sort columns last: after a range on column k, columns k+1 onwards only filter.
3. Several ranges: put the one that's **narrowest on real data** first.

Don't trust `Index Cond` listing every column: look at `Buffers`.
:::

Cardinality only hints at the selectivity (the share of rows a condition keeps) of an equality condition; measure the selectivity of the real condition.

The upside: the second column's condition is still checked **inside the index**, before reading the heap (MySQL calls it **index condition pushdown**, `Using index condition`; PostgreSQL does the same). That's how one composite index serves several queries.
::::

::::deep[PostgreSQL 18 skip scan: when it helps, when it hurts]
PostgreSQL 18 adds **skip scan** for B-trees: with no condition on the leading column, the planner can still use the index by jumping through each value of that column. MySQL has had it since 8.0.13 (`Using index for skip scan`). PostgreSQL 17 and earlier could only scan the whole index or skip it.

| Index | Query | Plan on PostgreSQL 18.7 |
| --- | --- | --- |
| `tickets2 (passenger_name, ticket_no)`, leading column has 8 values | `WHERE ticket_no = ?` | Index Scan, `Index Searches: 17`, 69 pages, 0.05 ms |
| `bookings1 (total_amount, book_date)`, leading column has 5,667 values | `WHERE book_date` within one day | Bitmap Index Scan, `Index Searches: 1958`, 10,522 index pages + 4,523 heap pages; cold cache 212–316 ms, warm cache 38 ms |

The second row reads **more pages** than the whole table (15,045 vs 13,385), and reads them randomly: every jump is a fresh descent from the root. On the same data, PostgreSQL 17.12 picks a Parallel Seq Scan, 41–53 ms.

Skip scan fits when the leading column has few values (status, a small tenant set, a type); it's no substitute for the right column order. Read the `Index Searches` line to see whether skip scan kicked in and how many jumps it made.
::::

::::deep[Step 6: ORDER BY together with a range]
**Question:** add `ORDER BY book_ref` to the step 5 query. Which index removes the Sort?

```sql
-- With (book_date, total_amount): Sort (quicksort 58kB) of 853 rows above a Bitmap Heap Scan, 7.3 ms
DROP INDEX bookings0_date_amount;
CREATE INDEX bookings0_date_ref_amount ON bookings0 (book_date, book_ref, total_amount);
VACUUM ANALYZE bookings0;
EXPLAIN ANALYZE SELECT * FROM bookings0
WHERE book_date >= '2017-03-01' AND book_date < '2017-03-02' AND total_amount >= 400000
ORDER BY book_ref;
```

```text
Sort  (actual time=0.704..0.723 rows=853.00 loops=1)
  Sort Key: book_ref
  Sort Method: quicksort  Memory: 58kB
  ->  Index Only Scan using bookings0_date_ref_amount on bookings0  (actual time=0.037..0.366 rows=853.00 loops=1)
        Heap Fetches: 0
        Index Searches: 1
        Buffers: shared hit=3 read=30
```

The Index Only Scan is almost 10 times faster (the index holds all three columns), but **the Sort is still there**: the index orders `book_ref` **within each `book_date` value**, and one day has thousands of timestamps. Check: `ORDER BY book_date LIMIT 20` on the same index has no Sort and stops after 5 pages.

Index `(book_date, book_ref)` does **not** remove the Sort for `WHERE book_date BETWEEN ... ORDER BY book_ref`. An index gives column k+1's order only when columns 1..k are all equalities, e.g. `(customer_id, created_at)` for `WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20`.

For a range plus a sort on another column, choose: index the range and then sort (cheap when the result is small, like 853 rows), or index the sort column and then filter (good only with a small `LIMIT` and a condition that isn't too rare). Two separate indexes can't combine to both filter and keep order: BitmapAnd loses the order.

With separate `(book_date)` and `(book_ref)` indexes plus `LIMIT 20`, the planner walks the `book_ref` index in order and filters `book_date`: 6,777 rows removed, ~6,800 pages, 3.8 ms (measured on PostgreSQL 16). That plan is only good when matching rows are spread evenly; for a sparse day it can walk most of the index.
::::

::::deep[Step 7: a covering index with INCLUDE]
A covering index holds every column the query needs, so it skips the table (Index Only Scan); `INCLUDE` adds columns to the leaves without changing the key.

**Question:** `SELECT seat_no, fare_conditions FROM seats0 WHERE aircraft_code = '733'` with a unique index `(aircraft_code, seat_no)`. How do you avoid reading the table?

```sql
CREATE TABLE seats0 AS TABLE seats;
CREATE UNIQUE INDEX seats0_pk ON seats0 (aircraft_code, seat_no);
VACUUM ANALYZE seats0;
EXPLAIN ANALYZE SELECT seat_no, fare_conditions FROM seats0 WHERE aircraft_code = '733';
-- Bitmap Heap Scan: 3 index pages + 12 heap pages (needs fare_conditions)

DROP INDEX seats0_pk;
CREATE UNIQUE INDEX seats0_pk ON seats0 (aircraft_code, seat_no) INCLUDE (fare_conditions);
VACUUM ANALYZE seats0;
EXPLAIN ANALYZE SELECT seat_no, fare_conditions FROM seats0 WHERE aircraft_code = '733';
-- Index Only Scan using seats0_pk, Heap Fetches: 0, 4 pages
```

Always check the table name in the plan (`on seats0`), or you may read the plan for `seats` by mistake.

:::tradeoff[INCLUDE or adding the column to the index key]{level=senior}
- **`INCLUDE (col)`** (PostgreSQL 11+, SQL Server for years): the column lives only in the leaves and doesn't take part in ordering. `UNIQUE` keeps its meaning (adding `fare_conditions` to the key would make uniqueness span three columns, which is wrong). Inner levels of the tree stay smaller. You can't search or sort by that column.
- **Adding it to the key `(a, b, c)`**: serves both filtering and `ORDER BY c` when `a`, `b` are equalities, but changes uniqueness and grows every level.
- Both make the index bigger and must be updated whenever the column changes (losing HOT updates, the kind of update that doesn't touch indexes, if it changes often). Cover only the hottest queries. InnoDB has no `INCLUDE`, but the PK is always in secondary indexes, so you just add columns to the key.
:::
::::

::::deep[Step 5 on MySQL 8.4 and the old PostgreSQL 16 numbers]
**MySQL 8.4, 1 million rows.** `EXPLAIN ANALYZE` shows MySQL has no bitmap scan; both indexes are a `Covering index range scan`.

- `(book_date, total_amount)`: the range scan reads **2,532** entries to return 402 rows (0.36 ms).
- `(total_amount, book_date)`: reads **162,557** entries for the same 402 rows (21 ms).

Same ranking as PostgreSQL, since both are B+trees narrowed by the leading column. The plan says "Covering index" even for `SELECT *`, because the table has only three columns and InnoDB secondary indexes always contain the PK (`book_ref`). When the index doesn't cover, the `Extra` column of `EXPLAIN` shows `Using index condition` for the second column's condition (ICP). Not re-run on MySQL 9.7 LTS.

**PostgreSQL 16.** The first version of this lab ran on PostgreSQL 16 with the same script; page counts nearly match 18, timings differ with the machine and cache:

| Measure | PostgreSQL 16 | PostgreSQL 18.7 |
| --- | --- | --- |
| Step 1, no index | ~29,600 pages, ~98 ms | ~29,000 pages, 55–72 ms |
| Step 1, B-tree | 4 pages, ~0.5 ms | 4 pages, 0.07 ms |
| Step 4, 1 year forced index | 1,970,356 pages, 922 ms | 1,970,265 pages, 1,194 ms |
| Step 5, `(book_date, total_amount)` | 24 pages, 0.8 ms | 33 pages, 4.9 ms |
| Step 5, `(total_amount, book_date)` | 1,309 pages, 17 ms | 1,370 pages, 10.8 ms |
| Step 5 flipped, `(book_date, total_amount)` | 653 pages, 5.1 ms | 663 pages, 5.8 ms |
::::

## 5. Working with AI

**Key idea:** an AI writes `CREATE INDEX` fast and often orders columns "highest cardinality first"; what you own is the real query, the before/after plans and the write cost.

**Give the AI:** generating fake data of the same shape, scripting `EXPLAIN ANALYZE` for each variant, summarising long plans into a table, listing indexes with `idx_scan = 0`.

**Check in AI-written code:**

- [ ] Every new index comes with the query it serves and before/after plans.
- [ ] Column order: equality conditions first, range or sort last.
- [ ] Compare `Buffers` (especially `read`), not the milliseconds of a single run.
- [ ] The table name in the plan is the table you meant to measure.
- [ ] The migration uses `CREATE INDEX CONCURRENTLY` and isn't inside a transaction.
- [ ] No duplicate of an existing index (`(a)` is redundant next to `(a, b)`).
- [ ] `LIKE 'abc%'` on a non-`C` collation has `text_pattern_ops` or `COLLATE "C"`.

**Sample prompt:**

```text
The query below runs 200 times/second on PostgreSQL 18, bookings table with 2 million rows.
1. Classify each condition: equality, range or sort; estimate the share of rows each keeps.
2. Propose at most two indexes, with column order justified by condition kind, not cardinality.
3. Write a script that copies the table, creates each index, runs EXPLAIN ANALYZE and prints Buffers.
4. State the write cost: which index slows INSERT, which loses HOT updates.
Don't write the migration until I've looked at the page counts.
```

## 6. Exercises for the AI era

**Key idea:** practise reading plans and choosing indexes, not typing `CREATE INDEX`.

### Exercise 1: Review an index the AI proposed

The AI proposes the index below, explaining "`created_at` goes first because its cardinality is higher than `status` (3 values)":

```sql
-- WHERE status = 'PAID' AND created_at >= now() - interval '1 day'
-- ORDER BY created_at DESC LIMIT 50
CREATE INDEX orders_created_status ON orders (created_at, status);
```

Find the bug, say how a plan proves it, then fix it.

::::deep[Solution to Exercise 1]
The bug: `created_at` is a range, so `status` after it only filters. The index reads every order of the day for all three statuses and throws away two thirds.

Fix: `CREATE INDEX CONCURRENTLY orders_status_created ON orders (status, created_at DESC)`. Equality first, so the index returns `created_at DESC` order for one `status`: the plan is an Index Scan under a `Limit`, no Sort, stopping after a few pages.

Proof: run `EXPLAIN ANALYZE` with each index on a copy of the table and compare the index node's `Buffers` and whether a `Sort` node appears. Keep the old index only if a real query needs it.
::::

### Exercise 2: Choose among three indexes the AI proposed for a "departures today" screen

The query to serve:

```sql
SELECT flight_no, scheduled_departure, status FROM flights
WHERE departure_airport = 'SGN'
  AND scheduled_departure >= current_date AND scheduled_departure < current_date + 1
ORDER BY scheduled_departure;
-- (a) (scheduled_departure, departure_airport)
-- (b) (departure_airport, scheduled_departure) INCLUDE (flight_no, status)
-- (c) two separate indexes (departure_airport) and (scheduled_departure)
```

Pick one, rule out the other two with reasons, and say when you'd drop `status` from `INCLUDE`.

::::deep[Solution to Exercise 2]
Pick (b): `CREATE INDEX ON flights (departure_airport, scheduled_departure) INCLUDE (flight_no, status)`.

- Equality column `departure_airport` first, range/sort `scheduled_departure` after. The leading column is an equality, so `scheduled_departure` order is preserved and no Sort is needed.
- `INCLUDE` gives an Index Only Scan if the table is vacuumed regularly.
- (a) puts the range first: it reads every flight of the day at every airport, then filters.
- (c) needs a BitmapAnd of two indexes, loses order so it still sorts, and writes two trees per `INSERT`.
- If `status` changes constantly during the day (DELAYED, BOARDING...), consider dropping it from `INCLUDE` to keep HOT updates, accepting heap reads for a few dozen rows.
::::

### Exercise 3: Read an incident after an upgrade

After upgrading from PostgreSQL 17 to 18, a 2 a.m. report job slows from ~50 ms to 200–300 ms; re-running it right away takes 38 ms. The slow run's plan:

```text
Bitmap Heap Scan on bookings1  (actual time=126.051..315.726 rows=5461.00 loops=1)
  Buffers: shared hit=3904 read=11141
  ->  Bitmap Index Scan on bookings1_amount_date  (actual time=...)
        Index Cond: ((book_date >= '2017-03-01') AND (book_date < '2017-03-02'))
        Index Searches: 1958
        Buffers: shared hit=3904 read=6618
```

Diagnose it, explain why the second run is fast, say what you do in the next 15 minutes and how you fix the root cause.

::::deep[Solution to Exercise 3]
- **Diagnosis:** the query has no condition on `total_amount`, the index's leading column. PostgreSQL 17 couldn't use this index, so it chose a Seq Scan (13,385 pages read sequentially). PostgreSQL 18 uses skip scan: `Index Searches: 1958` means almost 2,000 descents from the root, about 15,000 pages read randomly.
- **Why the second run is fast:** by then every page is in `shared_buffers` (`read` drops to 0), so random reads cost nothing. A nightly job always meets a cold cache, so measure with `Buffers` and the `read` part, not with the second run.
- **Next 15 minutes:** confirm with `EXPLAIN ANALYZE` on a replica; if you need relief now, `SET enable_bitmapscan = off` (and `enable_indexscan`) in the report job's session, not server-wide.
- **Root fix:** add the right index for this query, `(book_date)` or `(book_date, total_amount)` (step 5), or move the report to a summary table. After an upgrade, check statistics too: PostgreSQL 18 `pg_upgrade` keeps regular statistics but not extended statistics, so re-`ANALYZE` tables that have `CREATE STATISTICS`.
::::

## Remember

- [ ] Trust `Buffers` over milliseconds; B-tree page counts barely grow with the table.
- [ ] Default to B-tree; hash only for `=`, long keys, and after measuring.
- [ ] Non-`C` collation: `LIKE 'abc%'` needs `text_pattern_ops`; `'%abc'` needs `pg_trgm`.
- [ ] Fetching most of the table with low `correlation`: Seq Scan is right.
- [ ] Composite: equality first, range/sort last; "high cardinality first" is wrong.
- [ ] Read `Index Searches` to tell whether skip scan is helping or hurting.
- [ ] A range on the leading column still needs a Sort; `INCLUDE` keeps `UNIQUE` semantics, unlike adding the column to the key.
- [ ] Review AI-proposed indexes with the section 5 checklist; demand before/after plans.

## References

- [PostgreSQL 18 release notes](https://www.postgresql.org/docs/18/release-18.html): skip scan, `BUFFERS` by default in `EXPLAIN ANALYZE`, index lookup counts, asynchronous I/O, `pg_upgrade` keeping statistics.
- [PostgreSQL 18: Using EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html)
- [PostgreSQL 18: Multicolumn indexes](https://www.postgresql.org/docs/18/indexes-multicolumn.html)
- [MySQL 8.4: Skip Scan Range Access Method](https://dev.mysql.com/doc/refman/8.4/en/range-optimization.html#range-access-skip-scan)

## Useful phrases for interviews

- "Let me guess the plan first and then check it with EXPLAIN ANALYZE and the buffer counts."
- "Both plans list the two conditions in Index Cond, but the buffer counts show that only the leading column bounds the scan."
- "I'd put the equality columns first and the range column last, and among ranges the one that's narrowest on real data."
- "For ninety-four percent of the table, a sequential scan is the right call; forcing the index made it nine times slower."
- "Skip scan in Postgres 18 helps when the leading column has a handful of values; with thousands it can be slower than a seq scan on a cold cache."
- "The database uses a linguistic collation, so I'd add a text_pattern_ops index for prefix searches."
- "For a leading wildcard, a B-tree can't help; I'd reach for a trigram GIN index."
- "INCLUDE gives us an index-only scan without changing what the unique constraint means."
- "Postgres doesn't index foreign keys automatically, so that's the first thing I check on a new schema."
