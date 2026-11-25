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

This lab turns "it depends" into page counts: seven steps on an airline dataset, each with the rhythm **ask, predict, run `EXPLAIN (ANALYZE, BUFFERS)`, explain**. Read first [Indexes, EXPLAIN, N+1 and pagination](/en/posts/database-phan-3) and [part 1](/en/posts/sql-chay-the-nao-va-execution-plan) to read a plan; the theory (heaps, HOT updates, GIN/GiST) lives in the [Indexes in depth](/en/posts/index-ben-trong-b-tree-clustered-heap) series.

:::summary
- A B-tree finds one row among 3.1 million in 4 pages instead of ~29,600.
- Hash serves only `=` and saves just one page over a B-tree: default to B-tree.
- Non-`C` collation: `LIKE 'abc%'` needs `COLLATE "C"`/`text_pattern_ops`; `'%abc'` needs `pg_trgm`.
- Fetching 94% of the table, a Seq Scan is right; forcing the index is 7.5 times slower.
- Composite: **equality** columns first, **range/sort** last. Trap #1: "high cardinality first" is wrong.
- A range on the leading column destroys the next column's order: `(a, b)` can't remove the Sort for `a BETWEEN … ORDER BY b`.
- `INCLUDE` gives an Index Only Scan and keeps `UNIQUE` intact; every extra index is one more write on every `INSERT`.

**Picture it:** an index is a phone book sorted by surname, then first name: "Smith, Anna" is instant, "surnames A to M, first name Anna" means flipping through half the book.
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

**Key idea:** PostgreSQL 16 in Docker, data shaped like the airline demo database (2.1 million bookings, 3.1 million tickets); each step compares an index-free copy with an indexed one.

```bash
docker run -d --name pg-lab -e POSTGRES_USER=lab -e POSTGRES_PASSWORD=lab -e POSTGRES_DB=demo \
  postgres:16 -c shared_preload_libraries=pg_stat_statements
docker exec -it pg-lab psql -U lab -d demo
```

- `CREATE TABLE tickets0 AS TABLE tickets` copies no indexes or constraints.
- Timings are first runs on a laptop: trust `Buffers` (the number of 8 KB blocks read) over milliseconds.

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

**Key idea:** with a B-tree, one ticket lookup reads 4 pages, ~0.5 ms instead of ~98 ms; the page count barely changes as the table grows.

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

**Key idea:** for `=`, hash saves just one page; for a range (`>=`), hash can't be used and the query falls back to a Seq Scan.

**Question:** for equality, is hash faster than a B-tree? What about a range?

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

**Key idea:** a linguistic collation (the rules for comparing strings) such as `en_US.utf8`, the Docker image default, doesn't sort in byte order, so a plain B-tree usually can't turn a prefix `LIKE` into a range.

**Question:** does a plain index on `passenger_id` serve `LIKE '6074 12%'`? What about `LIKE '%53 429919'`?

```sql
CREATE INDEX tickets0_pid_idx ON tickets0 (passenger_id);
EXPLAIN SELECT * FROM tickets0 WHERE passenger_id = '3453 429919';     -- Index Scan
EXPLAIN SELECT * FROM tickets0 WHERE passenger_id LIKE '6074 12%';     -- Parallel Seq Scan!
```
You need an index in byte order; the planner then rewrites the prefix as a range:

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

A leading wildcard (`'%53 429919'`) gives the tree no starting point: still a Parallel Seq Scan at 105 ms. For suffix or substring search, use a **trigram index** (an index over every run of three characters):

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX tickets0_pid_trgm ON tickets0 USING gin (passenger_id gin_trgm_ops);  -- 4.2 seconds, 74 MB
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE passenger_id LIKE '%53 429919';
-- Bitmap Index Scan on tickets0_pid_trgm → Bitmap Heap Scan, 5.8 ms
```

::::deep[Collations, LIKE and the limits of pg_trgm]
:::pitfall[A plain B-tree doesn't serve LIKE 'abc%' when the database collation isn't C]{level=mid}
With `en_US.UTF-8` (the default of many installers), `CREATE INDEX ON t (col)` serves `col = ?` but **not** `col LIKE 'abc%'`; the plan silently falls back to a Seq Scan.

- You need a separate index with `COLLATE "C"` or `text_pattern_ops`. That index in turn can't serve `ORDER BY col` in the linguistic collation.
- No B-tree helps with `'%abc'`: use `pg_trgm` with GIN (fast reads, slower writes) or GiST, or an expression index on `reverse(col)` for suffix-only search.
- MySQL InnoDB, by contrast, can use an index for `LIKE 'abc%'` with ordinary collations.
:::

`pg_trgm` doesn't score relevance, has no analyzer for accented Vietnamese and no search-as-you-type. When you need those, or search load starts to hurt the transactional database, see [Elasticsearch: analyzers, the inverted index and mappings](/en/posts/elasticsearch-indexing-co-ban) (it opens with the "PostgreSQL or add Elasticsearch" trade-off).
::::

## Step 4: When the planner skips the index

**Key idea:** an index only pays off for a small fraction of the table; at 94%, a Seq Scan reads each page once and a forced index is 7.5 times slower.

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

`correlation` measures how closely the on-disk row order follows the column's order (1 = matches, 0 = random). For `book_date` it's near 0: one day's 5,404 rows are spread over 4,458 pages.

One year: the Index Scan touches the heap almost 2 million times, the Seq Scan reads 13,376 pages exactly once. The planner is right.

::::deep[The switch-over point and BRIN]
:::pitfall[An index only pays off when you fetch a small fraction of the table]{level=mid}
One year: Seq Scan 122 ms, forced index 922 ms. The switch-over point depends on correlation, row width, `random_page_cost` and how much is cached. It's typically a few percent of the table for scattered data and can be much higher when data is written in order. Reports that scan most of a table need a different tool: a summary table, time-based partitioning, or running on a replica.
:::

:::til[BRIN: a few hundred KB of index for a time column written in order]{level=senior}
Data inserted in time order (logs, events, transactions) has a time-column `correlation` close to 1. A **BRIN** index (`CREATE INDEX ... USING brin (created_at)`) then stores only the min/max of each 128-page block: a few hundred KB for hundreds of millions of rows instead of several GB for a B-tree, and time-range scans stay efficient. The catch: BRIN is useless on scattered data (like the random `book_date` here) and can't serve single-row lookups.
:::
::::

## Step 5: Column order in a composite index

**Key idea:** a range on one column bounds the scan only up to that column; later columns merely filter. The kind of predicate decides the order, not cardinality (the number of distinct values).

**Question:** `total_amount >= 400000 AND book_date` within one day: `(book_date, total_amount)` or `(total_amount, book_date)`?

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

Both plans print **both conditions** in `Index Cond`; the difference is the region read: every `total_amount >= 400000` entry (16% of the index) versus a single day (0.26%).

Switch to `total_amount = 450000` with `book_date` over one month: the ranking flips.

| Index | Pages read | Time |
| --- | --- | --- |
| `(total_amount, book_date)` | 4 index pages + 10 heap pages | 0.05 ms |
| `(book_date, total_amount)` | 653 pages | 5.1 ms |

:::pitfall["High-cardinality column first" is the wrong rule for composite indexes]{level=senior}
1. **Equality** columns first.
2. The **range** or sort column last: after a range on column k, columns k+1 onwards only filter.
3. With several ranges, the one **narrowest on real data** first.

Don't trust `Index Cond` listing every column: look at `Buffers`.
:::

::::deep[Selectivity and index condition pushdown]
Cardinality is only a hint about the selectivity (the share of rows a predicate keeps) of an equality; the selectivity of the actual predicate is what you measure. Don't trust `Index Cond` listing every column: look at `Buffers`.

The good news: the second column's condition is still checked **inside the index**, before any heap access (MySQL calls this **index condition pushdown**, `Using index condition`; PostgreSQL does the equivalent). That's how one composite index can serve several queries.
::::

## Step 6: ORDER BY together with a range

**Key idea:** an `(a, b)` index returns rows in `b` order only when `a` is an equality; with a range on `a` you still need a Sort.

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

::::deep[A range plus a sort on another column: the options]
An index on `(book_date, book_ref)` does **not** remove the Sort from `WHERE book_date BETWEEN ... ORDER BY book_ref`. An index gives you the order of column k+1 only when columns 1..k are all equalities, e.g. `(customer_id, created_at)` for `WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20`.

For a range plus a sort on another column, pick: an index for the range plus a sort (cheap for small results, like 881 rows), or an index on the sort column plus filtering (only good with a small `LIMIT` and a predicate that isn't too rare). Two separate indexes can't be combined to both filter and keep order: a BitmapAnd loses the order.

With two separate indexes, `(book_date)` and `(book_ref)`, plus `LIMIT 20`, the planner walks the `book_ref` index in order and filters on `book_date`: 6,777 rows discarded, ~6,800 pages, 3.8 ms. That plan only works while matching rows are evenly spread; for a day with little data it can walk most of the index.
::::

## Step 7: A covering index with INCLUDE

**Key idea:** a covering index holds every column the query needs, so the table read disappears (Index Only Scan); `INCLUDE` adds columns to the leaves without changing the key.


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

Always check the table name in the plan (`on seats0`), or you may be reading the plan for `seats`.

::::deep[INCLUDE vs adding to the key: the detailed comparison]
:::tradeoff[INCLUDE vs adding the column to the index key]{level=senior}
- **`INCLUDE (col)`** (PostgreSQL 11+, long available in SQL Server): the column lives only in the leaves and takes no part in ordering. It keeps the key's `UNIQUE` semantics (adding `fare_conditions` to the key would make uniqueness span three columns, which is wrong). Inner levels stay smaller. You can't search or sort by that column.
- **Adding it to the key `(a, b, c)`**: serves both filtering and `ORDER BY c` when `a` and `b` are equalities, but changes uniqueness and grows every level.
- Both make the index bigger and must be updated whenever the column changes (losing HOT updates, the kind of update that doesn't touch indexes, if it changes often). Only cover the hottest queries. InnoDB has no `INCLUDE`, but the PK is always in every secondary index, so there you add columns to the key.
:::
::::

## Case study: designing indexes for a flight booking schema

**Key idea:** tie each index to a real query; a report that scans most of the data doesn't get a B-tree.

**Task:** a booking schema modeled on the demo database; about 20 reads per write, booking must stay fast when sales open, revenue reports run overnight, no "just in case" indexes.

| # | Query | Index |
| --- | --- | --- |
| Q1 | Flight search by origin, destination, within a day | `flights (departure_airport, arrival_airport, scheduled_departure)` |
| Q2 | Tickets of a booking | `tickets (book_ref)` |
| Q3 | Passengers on a flight | `ticket_flights (flight_id)` |
| Q4 | Prevent double seat assignment | `UNIQUE boarding_passes (flight_id, seat_no)` |
| Q5 | Lookup by passenger document | `tickets (passenger_id)` |
| Q6 | Revenue by day | No B-tree: a summary table or BRIN |

**Decision:** five indexes for Q1–Q5; Q6 scans most of the data (step 4), so it goes the indirect way. A pull request that adds an index must include the query and the before/after plans.

::::deep[Full schema, foreign key indexes and the cost of each index]
| # | Query | Index |
| --- | --- | --- |
| Q1 | Flight search: `departure_airport = ? AND arrival_airport = ? AND scheduled_departure` within a day, ordered by time | `flights (departure_airport, arrival_airport, scheduled_departure)`: two equalities first, the range and sort last |
| Q2 | Tickets of a booking | `tickets (book_ref)`: PostgreSQL does **not** create indexes for foreign keys |
| Q3 | Passengers on a flight (check-in, seat assignment) | `ticket_flights (flight_id)`: the PK starts with `ticket_no` and can't help |
| Q4 | Seats already assigned on a flight, preventing double assignment | `UNIQUE boarding_passes (flight_id, seat_no)`: a business rule and an index in one |
| Q5 | Lookup by passenger document | `tickets (passenger_id)`; add `pg_trgm` only if partial matching is really needed |
| Q6 | Revenue by booking date | No B-tree just for the nightly report; use a daily summary table, or BRIN if data is written in time order |

This is a demo dataset for measuring. [Designing an airline booking database](/en/posts/thiet-ke-database-dat-ve-may-bay) designs a booking schema from scratch (flights, seat maps, seat inventory per seat or as a counter, overbooking) and picks indexes for it, including a partial index over free seats.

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

- [ ] Trust `Buffers` over milliseconds; a B-tree's page count barely grows with the table.
- [ ] Default to B-tree; hash only for `=`, long keys, and after measuring.
- [ ] Non-`C` collation: `LIKE 'abc%'` needs `text_pattern_ops`; `'%abc'` needs `pg_trgm`.
- [ ] Fetching most of the table with low `correlation`: a Seq Scan is right.
- [ ] Composite: equality first, range/sort last; "high cardinality first" is wrong.
- [ ] A range on the leading column still needs a Sort; `INCLUDE` keeps `UNIQUE`, unlike adding to the key.

## Useful phrases for interviews

- "Let me guess the plan first and then check it with EXPLAIN ANALYZE and BUFFERS."
- "Both plans list the two conditions in Index Cond, but the buffer counts show that only the leading column bounds the scan."
- "I'd put the equality columns first and the range column last, and among ranges the one that's narrowest on real data."
- "For ninety-four percent of the table, a sequential scan is the right call; forcing the index made it seven times slower."
- "The database uses a linguistic collation, so I'd add a text_pattern_ops index for prefix searches."
- "For a leading wildcard, a B-tree can't help; I'd reach for a trigram GIN index."
- "INCLUDE gives us an index-only scan without changing what the unique constraint means."
- "Postgres doesn't index foreign keys automatically, so that's the first thing I check on a new schema."

