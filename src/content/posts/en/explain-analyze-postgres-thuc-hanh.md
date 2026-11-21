---
title: "A PostgreSQL index lab on an airline dataset: B-tree, hash, LIKE, composite and covering indexes"
description: "Step-by-step EXPLAIN ANALYZE on 2 million bookings: with and without an index, B-tree vs hash, LIKE with collations and pg_trgm, when the planner skips an index, composite column order, ORDER BY, and covering indexes with INCLUDE."
date: 2026-11-18
area: database
level: senior
kind: practice
series: backend-advanced
tags: [composite-index, covering-index, hash-index, pg-trgm, index-selectivity, explain-analyze]
---

> **Query optimization** series: [1. How SQL runs and reading execution plans](/en/posts/sql-chay-the-nao-va-execution-plan) · **2. PostgreSQL index lab on an airline dataset** · [3. Join algorithms and partitioning](/en/posts/join-algorithm-va-partition)

This lab measures what the textbooks' "it depends" actually amounts to in milliseconds and pages. Seven steps on an airline dataset, each with the same rhythm: **ask, predict, run `EXPLAIN (ANALYZE, BUFFERS)`, explain**. Afterwards you can pick an index type and a column order, and tell when an index is useless, with numbers to back it up.

Read first: [Indexes, EXPLAIN, N+1 and pagination](/en/posts/database-phan-3) (B+tree, composite and covering basics) and [part 1](/en/posts/sql-chay-the-nao-va-execution-plan) to read a plan (cost, rows, loops, buffers, scan types). The theory underneath (heaps and TIDs, HOT updates, bloat, GIN/GiST) lives in the [Indexes in depth](/en/posts/index-ben-trong-b-tree-clustered-heap) series.

:::summary
- A B-tree finds one row among 3.1 million in 4 pages instead of ~29,600; the page count barely grows with the table.
- A hash index serves only `=` and is only marginally cheaper than a B-tree. Default to B-tree.
- With a non-`C` collation, a plain B-tree usually can't serve `LIKE 'abc%'`; you need `COLLATE "C"`/`text_pattern_ops`. `'%abc'` needs `pg_trgm`.
- Fetching most of the table (94%), a Seq Scan is right; forcing the index is 7.5 times slower.
- Composite column order: **equality** columns first, **range/sort** column last. Trap #1: "high cardinality first" is the wrong rule.
- A range on the leading column destroys the next column's order: an `(a, b)` index can't remove the Sort for `a BETWEEN … ORDER BY b`.
- `INCLUDE` gives an Index Only Scan without changing what `UNIQUE` means; every extra index is one more write on every `INSERT`.

**Picture it:** an index is a phone book sorted by surname, then first name. "Smith, Anna" is instant; "surnames A to M, first name Anna" means flipping through half the book.
:::

**At a glance:**

```mermaid
flowchart TD
  Q{What kind of query?} -->|"= one row"| BT["B-tree: ~4 pages"]
  Q -->|"LIKE 'abc%'"| CC["COLLATE C / text_pattern_ops"]
  Q -->|"LIKE '%abc'"| TR[pg_trgm]
  Q -->|"~94% of table"| SS[Seq Scan]
  CP[Composite index] --> ORD["Equality first, range last"]
  CP --> INC["INCLUDE: Index Only Scan"]
  W[Each extra index] --> WR[One more write]
```

::::sheet
### Measure in pages, not milliseconds
`EXPLAIN (ANALYZE, BUFFERS)` prints the real plan plus the **number of pages** (8 KB blocks) read. Trust `Buffers` over timings, which shift with the cache.

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM tickets0
WHERE ticket_no = '0005434508964';
-- No index: Parallel Seq Scan
--   ~29,600 pages, ~98 ms
-- B-tree: Index Scan, 4 pages, ~0.5 ms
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
| 1 day (0.26%) | Bitmap Heap Scan | 17 ms |
| 1 year (94%) | Seq Scan | 122 ms |
| 1 year, index forced | Index Scan, 1.97M pages | 922 ms |

### Column order in composite indexes
A B-tree narrows the range on only one column; columns after a range just filter. **Equality** columns first, **range/sort** columns last, regardless of cardinality.

```mermaid
flowchart TD
  Q["total_amount >= 400000 AND book_date in 1 day"]
  Q --> A["(book_date, total_amount)"]
  Q --> B["(total_amount, book_date)"]
  A --> A1["Narrows to 0.26%: 24 pages, 0.8 ms"]
  B --> B1["Narrows to 16%: 1,309 pages, 17 ms"]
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

## 0. Setup

**Key idea:** run PostgreSQL 16 in Docker, generate data shaped like the airline demo database (2.1 million bookings, 3.1 million tickets), and in each step compare an index-free copy with an indexed one.

```bash
docker run -d --name pg-lab -e POSTGRES_USER=lab -e POSTGRES_PASSWORD=lab -e POSTGRES_DB=demo \
  postgres:16 -c shared_preload_libraries=pg_stat_statements
docker exec -it pg-lab psql -U lab -d demo
```

- Index-free copy: `CREATE TABLE tickets0 AS TABLE tickets` copies no indexes or constraints.
- Timings are first runs on a laptop: trust page counts (`Buffers`, the number of 8 KB blocks read) over milliseconds.

::::deep[Two ways to get data, and the generator script]
Option one: the Postgres Pro **Airlines demo database** (the "big" edition, a year of data, about 2.1 million bookings). Download the `.sql` file from their demodb page, `docker cp` it into the container and run `psql -U lab -f demo-big-en.sql`.

Option two, which produced the numbers in this post: generate data with the same shape yourself (a few tens of seconds).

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
  passenger_id   varchar(20) NOT NULL,                                    -- looks like '6074 127932'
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

## Step 1: No index vs a B-tree

**Key idea:** with a B-tree, looking up one ticket reads 4 pages and takes ~0.5 ms instead of ~98 ms. More importantly, the page count barely changes as the table grows.

**Question:** look up one ticket by `ticket_no` in a 3.1-million-row table, with and without an index.

```sql
CREATE TABLE tickets0 AS TABLE tickets;
VACUUM ANALYZE tickets0;
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM tickets0 WHERE ticket_no = '0005434508964';
CREATE INDEX tickets0_ticket_no_idx ON tickets0 (ticket_no);   -- 1.1 seconds
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM tickets0 WHERE ticket_no = '0005434508964';
```

| | Plan | Buffers | Time |
| --- | --- | --- | --- |
| No index | Parallel Seq Scan, 2 workers, 1,033,333 rows discarded per process | ~29,600 pages | ~98 ms |
| B-tree | Index Scan, `cost=0.43..8.45` | 4 pages | ~0.5 ms |

About 200 times faster. Make the table ten times bigger and the B-tree gets roughly one level taller.

## Step 2: B-tree vs hash index

**Key idea:** for `=`, hash saves just one page over a B-tree; for a range (`>=`), hash can't be used and the query falls back to a Seq Scan. Almost always pick B-tree.

**Question:** for equality, is a hash index faster than a B-tree? What about a range?

```sql
CREATE TABLE tickets1 AS TABLE tickets;
CREATE INDEX tickets1_ticket_no_hash ON tickets1 USING hash (ticket_no);
VACUUM ANALYZE tickets1;
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM tickets1 WHERE ticket_no = '0005434508964';
EXPLAIN ANALYZE SELECT * FROM tickets1 WHERE ticket_no >= '0005438299000';
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE ticket_no >= '0005438299000';
```

| Query | B-tree (`tickets0`) | Hash (`tickets1`) |
| --- | --- | --- |
| `=` | Index Scan, cost 8.45, 4 pages | Index Scan, cost 8.02, 3 pages |
| `>=` (494 rows) | Index Scan, 0.4 ms | **unusable**, Parallel Seq Scan 164 ms |
| Index size | 93 MB | 97 MB |

::::deep[Hash vs B-tree: size, limits and when hash is worth it]
:::tradeoff[Hash index or B-tree in PostgreSQL]{level=mid}
- **Hash**: slightly cheaper equality lookups (3 pages vs 4, cost 8.02 vs 8.45). It stores only a 4-byte hash code, so it can be smaller for long keys, but not for short keys like `char(13)` (97 MB vs 93 MB). No ranges, ordering, `UNIQUE`, multiple columns or index-only scans. Only safe since PostgreSQL 10, when hash indexes became WAL-logged (before that they weren't crash-safe and didn't replicate).
- **B-tree**: handles `=`, ranges, `ORDER BY`, prefix `LIKE`, uniqueness and multiple columns.
- Default to B-tree. Consider hash only for columns compared purely for equality, with long keys (URLs, tokens), on very large tables, and only after measuring.
:::
::::

## Step 3: LIKE, collations and pg_trgm

**Key idea:** a linguistic collation (the rules for comparing and sorting strings) such as `en_US.utf8` stops a plain B-tree from serving `LIKE 'abc%'`. You need an index in byte order; `LIKE '%abc'` needs a trigram index.

**Question:** does a plain index on `passenger_id` serve `LIKE '6074 12%'`? What about `LIKE '%53 429919'`?

```sql
CREATE INDEX tickets0_pid_idx ON tickets0 (passenger_id);
EXPLAIN SELECT * FROM tickets0 WHERE passenger_id = '3453 429919';     -- Index Scan
EXPLAIN SELECT * FROM tickets0 WHERE passenger_id LIKE '6074 12%';     -- Parallel Seq Scan!
```

`en_US.utf8` (the Docker image default) doesn't sort in byte order, so PostgreSQL can't turn a prefix `LIKE` into a range on a plain index. You need an index in byte order:

```sql
CREATE INDEX tickets0_pid_c_idx ON tickets0 (passenger_id COLLATE "C");
-- or: CREATE INDEX ... ON tickets0 (passenger_id text_pattern_ops);
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE passenger_id LIKE '6074 12%';
```

```text
Index Scan using tickets0_pid_c_idx on tickets0  (actual time=0.273..0.465 rows=5 loops=1)
  Index Cond: (((passenger_id)::text >= '6074 12'::text) AND ((passenger_id)::text < '6074 13'::text))
  Filter: ((passenger_id)::text ~~ '6074 12%'::text)
```

The planner rewrote the prefix as a range. A leading wildcard (`'%53 429919'`) gives the tree no starting point, so it stays a Parallel Seq Scan at 105 ms. For suffix or substring search, use a **trigram index** (an index over every run of three consecutive characters):

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX tickets0_pid_trgm ON tickets0 USING gin (passenger_id gin_trgm_ops);  -- 4.2 seconds, 74 MB
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE passenger_id LIKE '%53 429919';
-- Bitmap Index Scan on tickets0_pid_trgm → Bitmap Heap Scan, 5.8 ms
```

:::pitfall[A plain B-tree doesn't serve LIKE 'abc%' when the database collation isn't C]{level=mid}
With `en_US.UTF-8` (the default of many installers), `CREATE INDEX ON t (col)` serves `col = ?` but **not** `col LIKE 'abc%'`; the plan silently falls back to a Seq Scan.

- You need a separate index with `COLLATE "C"` or `text_pattern_ops`. That index in turn can't serve `ORDER BY col` in the linguistic collation.
- No B-tree helps with `'%abc'`: use `pg_trgm` with GIN (fast reads, slower writes) or GiST, or an expression index on `reverse(col)` for suffix-only search.
- MySQL InnoDB, by contrast, can use an index for `LIKE 'abc%'` with ordinary collations.
:::

`pg_trgm` doesn't score relevance, has no analyzer for accented Vietnamese and no search-as-you-type. When you need those, or search load starts to hurt the transactional database, see [Elasticsearch: analyzers, the inverted index and mappings](/en/posts/elasticsearch-indexing-co-ban) (it opens with the "PostgreSQL or add Elasticsearch" trade-off).

## Step 4: When the planner skips the index

**Key idea:** an index only pays off when you fetch a small fraction of the table. At 94% of the table, a Seq Scan reads each page once, while a forced index re-reads the same pages hundreds of times and is 7.5 times slower.

**Question:** there's an index on `book_date`. Which plan will a one-day, one-month and one-year query use? Guess first.

```sql
CREATE TABLE bookings0 AS TABLE bookings;
CREATE INDEX bookings0_book_date_idx ON bookings0 (book_date);
VACUUM ANALYZE bookings0;
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM bookings0
WHERE book_date >= '2017-03-01' AND book_date < '2017-03-02';     -- vary the range: 1 day / 1 month / 1 year
```

| Range | Rows (share of table) | Plan | Buffers | Time |
| --- | --- | --- | --- | --- |
| 1 day | 5,404 (0.26%) | Bitmap Heap Scan, 4,458 heap blocks | ~4,500 | 17 ms |
| 1 month | 167,029 (8%) | Bitmap Heap Scan, 13,376 heap blocks | ~13,800 | 51 ms |
| 1 year | 1,965,143 (94%) | **Seq Scan** | 13,376 | 122 ms |
| 1 year, index forced (`enable_seqscan`, `enable_bitmapscan` = off) | 1,965,143 | Index Scan | **1,970,356** | 922 ms |

`correlation` measures how closely the on-disk row order follows the column's order (1 = matches, 0 = random). For `book_date` it's near 0, so one day's 5,404 rows are spread over 4,458 pages. For a year, the Index Scan touches heap pages almost 2 million times (each page re-read hundreds of times), while the Seq Scan reads 13,376 pages exactly once. The planner is right.

:::pitfall[An index only pays off when you fetch a small fraction of the table]{level=mid}
One year: Seq Scan 122 ms, forced index 922 ms. The switch-over point depends on correlation, row width, `random_page_cost` and how much is cached. It's typically a few percent of the table for scattered data and can be much higher when data is written in order. Reports that scan most of a table need a different tool: a summary table, time-based partitioning, or running on a replica.
:::

::::deep[BRIN: a tiny index for data written in time order]
:::til[BRIN: a few hundred KB of index for a time column written in order]{level=senior}
Data inserted in time order (logs, events, transactions) has a time-column `correlation` close to 1. A **BRIN** index (`CREATE INDEX ... USING brin (created_at)`) then stores only the min/max of each 128-page block: a few hundred KB for hundreds of millions of rows instead of several GB for a B-tree, and time-range scans stay efficient. The catch: BRIN is useless on scattered data (like the random `book_date` here) and can't serve single-row lookups.
:::
::::

## Step 5: Column order in a composite index

**Key idea:** a B-tree can only use a range on the first column to bound the part it reads. So equality columns go first and the range column last; the kind of predicate decides, not cardinality (the number of distinct values in a column).

**Question:** the query is `total_amount >= 400000 AND book_date` within one day. Is `(book_date, total_amount)` or `(total_amount, book_date)` better? The popular "rule": high-cardinality column first.

```sql
SELECT count(DISTINCT book_date), count(DISTINCT total_amount) FROM bookings;   -- 2,100,000 and 5,667
SELECT count(*) FROM bookings WHERE total_amount >= 400000;                      -- 341,131 (16%)

CREATE INDEX bookings0_date_amount ON bookings0 (book_date, total_amount);
CREATE TABLE bookings1 AS TABLE bookings;
CREATE INDEX bookings1_amount_date ON bookings1 (total_amount, book_date);
-- the same query against both tables:
-- WHERE total_amount >= 400000 AND book_date >= '2017-03-01' AND book_date < '2017-03-02'
```

| Index | Plan | Index pages read | Time |
| --- | --- | --- | --- |
| `(book_date, total_amount)` | Bitmap Index Scan | **24** | 0.8 ms |
| `(total_amount, book_date)` | Bitmap Index Scan | **1,309** | 17 ms (8.7 ms warm) |

Both plans print **both conditions** in `Index Cond`; the difference is in the pages:

- `(total_amount, book_date)`: the bounded region is every entry with `total_amount >= 400000` (16% of the index), and `book_date` is filtered inside it.
- `(book_date, total_amount)`: the region is just one day (0.26%).

Now make `total_amount` an **equality**: `total_amount = 450000` with `book_date` over one month.

| Index | Pages read | Time |
| --- | --- | --- |
| `(total_amount, book_date)` | 4 index pages + 10 heap pages | 0.05 ms |
| `(book_date, total_amount)` | 653 pages | 5.1 ms |

The ranking flips, although each column's cardinality is unchanged.

:::pitfall["High-cardinality column first" is the wrong rule for composite indexes]{level=senior}
The correct rule:

1. **Equality** columns first.
2. The **range** or sort column last. After a range on column k, columns k+1 onwards only filter inside the region already read; they no longer bound it.
3. With several ranges, put the one **narrowest on real data** first.

Cardinality is only a hint about the selectivity (the share of rows a predicate keeps) of an equality; the selectivity of the actual predicate is what you measure. Don't trust `Index Cond` listing every column: look at `Buffers`.
:::

The good news: the second column's condition is still checked **inside the index**, before any heap access (MySQL calls this **index condition pushdown**, `Using index condition`; PostgreSQL does the equivalent). That's how one composite index can serve several queries.

## Step 6: ORDER BY together with a range

**Key idea:** an `(a, b)` index returns rows in `b` order only when `a` is an equality. With a range on `a` you still need a Sort, even if the index holds every column.

**Question:** add `ORDER BY book_ref` to the step 5 query. Which index gets rid of the Sort?

```sql
-- With (book_date, total_amount): Sort (quicksort 66kB) of 881 rows above a Bitmap Heap Scan, 11.4 ms
DROP INDEX bookings0_date_amount;
CREATE INDEX bookings0_date_ref_amount ON bookings0 (book_date, book_ref, total_amount);
VACUUM ANALYZE bookings0;
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM bookings0
WHERE book_date >= '2017-03-01' AND book_date < '2017-03-02' AND total_amount >= 400000
ORDER BY book_ref;
```

```text
Sort  (actual time=0.561..0.578 rows=881 loops=1)
  Sort Key: book_ref
  Sort Method: quicksort  Memory: 66kB
  ->  Index Only Scan using bookings0_date_ref_amount on bookings0  (actual time=0.014..0.263 rows=881 loops=1)
        Heap Fetches: 0
        Buffers: shared hit=1 read=30
```

About 20 times faster thanks to an Index Only Scan (the index holds all three columns), but **the Sort is still there**: the index orders `book_ref` **within each `book_date` value**, and one day holds thousands of timestamps. To confirm: `ORDER BY book_date LIMIT 20` on the same index has no Sort and stops after 5 pages.

::::deep[Two separate indexes plus LIMIT 20: a different plan and its limits]
With two separate indexes, `(book_date)` and `(book_ref)`, plus `LIMIT 20`, the planner walks the `book_ref` index in order and filters on `book_date`: 6,777 rows discarded, ~6,800 pages, 3.8 ms. That plan only works while matching rows are evenly spread; for a day with little data it can walk most of the index.
::::

:::pitfall[A range on the leading column destroys the ordering of the second column]{level=senior}
An index on `(book_date, book_ref)` does **not** remove the Sort from `WHERE book_date BETWEEN ... ORDER BY book_ref`. An index gives you the order of column k+1 only when columns 1..k are all equalities, e.g. `(customer_id, created_at)` for `WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20`.

For a range plus a sort on another column, pick: an index for the range plus a sort (cheap for small results, like 881 rows), or an index on the sort column plus filtering (only good with a small `LIMIT` and a predicate that isn't too rare). Two separate indexes can't be combined to both filter and keep order: a BitmapAnd loses the order.
:::

## Step 7: A covering index with INCLUDE

**Key idea:** a covering index contains every column the query needs, so PostgreSQL can skip reading the table (Index Only Scan). `INCLUDE` adds columns to the index leaves without changing the key.

**Question:** `SELECT seat_no, fare_conditions FROM seats0 WHERE aircraft_code = '733'` with a unique index on `(aircraft_code, seat_no)`. How do you avoid reading the table?

```sql
CREATE TABLE seats0 AS TABLE seats;
CREATE UNIQUE INDEX seats0_pk ON seats0 (aircraft_code, seat_no);
VACUUM ANALYZE seats0;
EXPLAIN (ANALYZE, BUFFERS) SELECT seat_no, fare_conditions FROM seats0 WHERE aircraft_code = '733';
-- Bitmap Heap Scan: 3 index pages + 12 heap pages (needs fare_conditions)

DROP INDEX seats0_pk;
CREATE UNIQUE INDEX seats0_pk ON seats0 (aircraft_code, seat_no) INCLUDE (fare_conditions);
VACUUM ANALYZE seats0;
EXPLAIN (ANALYZE, BUFFERS) SELECT seat_no, fare_conditions FROM seats0 WHERE aircraft_code = '733';
-- Index Only Scan using seats0_pk, Heap Fetches: 0, 4 pages
```

A note: the course's sample script ends with an `EXPLAIN` on `seats` instead of `seats0`, so its plan doesn't reflect the index just created. Always check the table name in the plan (`on seats0`).

::::deep[INCLUDE vs adding to the key: the detailed comparison]
:::tradeoff[INCLUDE vs adding the column to the index key]{level=senior}
- **`INCLUDE (col)`** (PostgreSQL 11+, long available in SQL Server): the column lives only in the leaves and takes no part in ordering. It keeps the key's `UNIQUE` semantics (adding `fare_conditions` to the key would make uniqueness span three columns, which is wrong). Inner levels stay smaller. You can't search or sort by that column.
- **Adding it to the key `(a, b, c)`**: serves both filtering and `ORDER BY c` when `a` and `b` are equalities, but changes uniqueness and grows every level.
- Both make the index bigger and must be updated whenever the column changes (losing HOT updates, the kind of update that doesn't touch indexes, if it changes often). Only cover the hottest queries. InnoDB has no `INCLUDE`, but the PK is always in every secondary index, so there you add columns to the key.
:::
::::

## Case study: designing indexes for a flight booking schema

**Key idea:** start from the main queries and tie each index to a real one. A report that scans most of the data doesn't get a B-tree.

**Task (the course homework, paraphrased):** design the indexes for a flight booking schema modeled on the demo database. Constraints: about 20 reads per write; booking must stay fast when sales open; revenue reports run overnight; no "just in case" indexes.

| # | Query | Index |
| --- | --- | --- |
| Q1 | Flight search: `departure_airport = ? AND arrival_airport = ? AND scheduled_departure` within a day, ordered by time | `flights (departure_airport, arrival_airport, scheduled_departure)`: two equalities first, the range and sort last |
| Q2 | Tickets of a booking | `tickets (book_ref)`: PostgreSQL does **not** create indexes for foreign keys |
| Q3 | Passengers on a flight (check-in, seat assignment) | `ticket_flights (flight_id)`: the PK starts with `ticket_no` and can't help |
| Q4 | Seats already assigned on a flight, preventing double assignment | `UNIQUE boarding_passes (flight_id, seat_no)`: a business rule and an index in one |
| Q5 | Lookup by passenger document | `tickets (passenger_id)`; add `pg_trgm` only if partial matching is really needed |
| Q6 | Revenue by booking date | No B-tree just for the nightly report; use a daily summary table, or BRIN if data is written in time order |

**Decision.** Five indexes for Q1–Q5; Q6 goes the indirect way because it scans most of the data (step 4). A pull request that adds an index must include the query it serves and the before/after plans.

This is a demo dataset for measuring. [Designing an airline booking database](/en/posts/thiet-ke-database-dat-ve-may-bay) designs a booking schema from scratch (flights, seat maps, seat inventory per seat or as a counter, overbooking) and picks indexes for it, including a partial index over free seats.

::::deep[Full schema, foreign key indexes and the cost of each index]
`bookings(book_ref PK, book_date, total_amount)`, `tickets(ticket_no PK, book_ref FK, passenger_id, passenger_name)`, `flights(flight_id PK, flight_no, scheduled_departure, departure_airport, arrival_airport, status, aircraft_code)`, `ticket_flights(ticket_no, flight_id, fare_conditions, amount, PK (ticket_no, flight_id))`, `boarding_passes(ticket_no, flight_id, seat_no, boarding_no)`.

:::pitfall[PostgreSQL doesn't create indexes for foreign keys]{level=mid}
`REFERENCES bookings` only creates the constraint; the automatic index exists only on the referenced side (the PK of `bookings`). Without an index on `tickets.book_ref`, "tickets of a booking" is a seq scan. Worse, every delete or key change on a `bookings` row makes PostgreSQL scan `tickets` to check the constraint.

MySQL InnoDB, on the other hand, creates an index on the FK column if none exists. A good habit: every FK column gets an index, unless the table is tiny or you never join or delete by that column.
:::

:::tradeoff[Every extra index is one more write for every INSERT]{level=senior}
- Benefit: one specific read query gets many times faster.
- Cost: every `INSERT`, and every `UPDATE` touching an indexed column, also writes into that tree and generates WAL. Indexes occupy `shared_buffers` and push other data out of cache; changing an indexed column rules out a HOT update; `VACUUM` has more work.
- How to decide: tie each index to a query and its frequency; prefer one composite index serving several queries over many single-column ones; periodically drop indexes with `idx_scan = 0` (once you're sure they don't enforce uniqueness or serve a rare job). Use `CREATE INDEX CONCURRENTLY` to add indexes in production without blocking writes.
:::
::::

## Exercises

### Exercise 1: Repeat step 5 on MySQL

**Task:** create a similar `bookings` table on MySQL 8 and compare the two index orders. How does the plan differ from PostgreSQL?

::::deep[Solution to exercise 1: measurements on MySQL 8.4]
I ran it on MySQL 8.4 with 1 million rows. `EXPLAIN ANALYZE` shows that MySQL has no bitmap scans; both indexes give a `Covering index range scan`.

- `(book_date, total_amount)`: the range scan reads **2,532** entries to produce 402 rows (0.36 ms).
- `(total_amount, book_date)`: it reads **162,557** entries for the same 402 rows (21 ms).

The ranking matches PostgreSQL because both are B+trees bounded by the leading column. One notable difference: the plan says "Covering index" even for `SELECT *`, because the table has only three columns and InnoDB secondary indexes always contain the PK (`book_ref`). When the index doesn't cover the query, the `Extra` column of `EXPLAIN` shows `Using index condition` for the second column's predicate (ICP).
::::

### Exercise 2: An index for the "departures today" screen

**Task:** `SELECT flight_no, scheduled_departure, status FROM flights WHERE departure_airport = 'SGN' AND scheduled_departure >= current_date AND scheduled_departure < current_date + 1 ORDER BY scheduled_departure`. Design the index and describe the expected plan.

::::deep[Solution to exercise 2]
`CREATE INDEX ON flights (departure_airport, scheduled_departure) INCLUDE (flight_no, status)`.

- The equality column `departure_airport` comes first, the range/sort column `scheduled_departure` second. Since the leading column is an equality, the `scheduled_departure` order is preserved and no Sort is needed.
- `INCLUDE` enables an Index Only Scan if the table is vacuumed regularly.
- If `status` changes constantly during the day (DELAYED, BOARDING...), consider dropping it from `INCLUDE` to keep HOT updates, and accept a few dozen heap reads.
::::

## Remember

- Explain why you trust `Buffers` over milliseconds, and why a B-tree's page count barely grows with the table.
- Know when a hash index is worth it, and why `LIKE 'abc%'` may not use a plain index in PostgreSQL.
- Explain why the planner picks a Seq Scan when fetching most of the table, and how `correlation` affects that.
- Order composite columns by predicate kind (equality, range, sort), and say why "high cardinality first" is wrong.
- Know when a composite index can remove a Sort, and choose between `INCLUDE` and adding a column to the key.

## Interview questions

### Junior

:::interview[Why does a query still do a Seq Scan when there's an index?]{level=junior}
**Usually because it fetches most of the table, so reading sequentially is cheaper.**

Other reasons: the predicate can't use the index (column wrapped in a function, an implicit cast, `LIKE '%x'`, a mismatched collation); stale statistics led to a bad estimate; or the table is tiny.
:::

:::interview[How does a hash index differ from a B-tree?]{level=junior}
**A hash index only serves equality, and is only slightly cheaper than a B-tree there.**

A B-tree serves equality, ranges, ordering, prefix `LIKE`, uniqueness and multiple columns. Default to B-tree.
:::

### Mid

:::interview[How should you order the columns of a composite index?]{level=mid}
**Equality columns first, the range or sort column last.**

After a range, the remaining columns only filter inside the region already read; they don't bound it. With several ranges, put the narrowest one on real data first. "High cardinality first" isn't the right rule; measure with `Buffers`.
:::

:::interview[How do you make an index serve LIKE 'abc%' and LIKE '%abc' in PostgreSQL?]{level=mid}
**Prefix: a B-tree with `COLLATE "C"` or `text_pattern_ops`. Leading wildcard: a `pg_trgm` trigram index.**

For a prefix, the planner turns `LIKE` into a range when the index is in byte order (needed when the database uses a linguistic collation). For a leading wildcard, use `pg_trgm` with GIN or GiST; for suffix-only search, an expression index on `reverse(col)`.
:::

:::interview[What is a covering index, and how is INCLUDE different from adding the column to the key?]{level=mid}
**A covering index contains every column the query needs, enabling an Index Only Scan.**

`INCLUDE` keeps the column in the leaves only, outside the ordering and without changing uniqueness. Adding it to the key lets you filter and sort on it, but changes uniqueness and makes the tree bigger.
:::

:::interview[What are partial and expression indexes, and when do you use them?]{level=mid}
**A partial index only covers rows matching a `WHERE`; an expression index indexes the result of an expression. Use them when queries always filter on the same condition, or always compare on the same expression.**

```sql
CREATE INDEX ON orders (created_at) WHERE status = 'PENDING';
CREATE UNIQUE INDEX ON users (lower(email));
```

- Partial: much smaller when the condition is rare (pending orders, `deleted_at IS NULL`), and cheaper to write; a partial unique index solves "unique among active rows". The query must contain a condition that implies the index's `WHERE`; a bound parameter (`status = $1`) can stop a generic plan from using it.
- Expression: the query must use exactly that expression (`WHERE lower(email) = ...`); run `ANALYZE` after creating it so the expression gets statistics.
- MySQL has no partial indexes; functional indexes arrived in 8.0.13.
:::

### Senior

:::interview[Does an index on (a, b) remove the Sort from WHERE a BETWEEN x AND y ORDER BY b?]{level=senior}
**No. Across a range of many `a` values, the output is ordered by `a` first and only then by `b`.**

The order of `b` is preserved only when `a` is an equality. The options: sort a small result, or use an index on `b` and filter when there's a small `LIMIT`.
:::

:::interview[How do you decide to add an index in production?]{level=senior}
**Tie it to a specific query with numbers, measure the plan before and after, then create it with `CREATE INDEX CONCURRENTLY`.**

- Get frequency and total time from `pg_stat_statements`.
- Check whether an existing index could be extended instead.
- Measure the plan before and after on production-sized data; estimate the write and storage cost.
- After creating it, watch `idx_scan` and write latency.
:::

:::interview[Beyond B-tree, what index types does PostgreSQL have, and when do you use them?]{level=senior}
**B-tree for equality, ranges and sorting; GIN for values that contain many elements; GiST for geometry and overlapping ranges; BRIN for very large tables whose data sits in physical order.**

- Hash: `=` only, rarely worth choosing over a B-tree.
- GIN (inverted index): `jsonb` with `@>`, arrays, full-text search (`tsvector`), `pg_trgm` for `LIKE '%abc%'`. Fast reads; slow writes and builds.
- GiST: PostGIS, range types (`tstzrange &&`), nearest-neighbour search (`ORDER BY geom <-> point`), exclusion constraints that stop double-booking a room.
- BRIN: stores only min/max per range of blocks, so a few hundred KB can serve a log table of hundreds of GB filtered by an increasing `created_at`. Useless when values don't correlate with insert order.
:::

## Useful phrases for interviews

- "Let me guess the plan first and then check it with EXPLAIN ANALYZE and BUFFERS."
- "Both plans list the two conditions in Index Cond, but the buffer counts show that only the leading column bounds the scan."
- "I'd put the equality columns first and the range column last, and among ranges the one that's narrowest on real data."
- "For ninety-four percent of the table, a sequential scan is the right call; forcing the index made it seven times slower."
- "The database uses a linguistic collation, so I'd add a text_pattern_ops index for prefix searches."
- "For a leading wildcard, a B-tree can't help; I'd reach for a trigram GIN index."
- "INCLUDE gives us an index-only scan without changing what the unique constraint means."
- "Postgres doesn't index foreign keys automatically, so that's the first thing I check on a new schema."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
