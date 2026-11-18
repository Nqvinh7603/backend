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

Only by running things yourself do you find out what "it depends" in the textbooks actually amounts to in milliseconds and pages. This post is a seven-step lab on an airline-style dataset, and every step has the same rhythm: **ask a question, make a prediction, run `EXPLAIN (ANALYZE, BUFFERS)`, explain the result**. A few popular "rules" get corrected along the way, using the lab's own numbers.

Read first: [Indexes, EXPLAIN, N+1 and pagination](/en/posts/database-phan-3) for the basics of B+trees, composite and covering indexes, and [part 1](/en/posts/sql-chay-the-nao-va-execution-plan) to be able to read a plan (cost, rows, loops, buffers, scan types). The theory under this lab (heaps and TIDs, HOT updates, bloat, GIN/GiST index types) lives in the [Indexes in depth](/en/posts/index-ben-trong-b-tree-clustered-heap) series.

## 0. Setup

PostgreSQL 16 in Docker:

```bash
docker run -d --name pg-lab -e POSTGRES_USER=lab -e POSTGRES_PASSWORD=lab -e POSTGRES_DB=demo \
  postgres:16 -c shared_preload_libraries=pg_stat_statements
docker exec -it pg-lab psql -U lab -d demo
```

There are two ways to get data. One is the Postgres Pro **Airlines demo database** (the "big" edition, a year of data, about 2.1 million bookings): download the `.sql` file from their demodb page, `docker cp` it into the container and run `psql -U lab -f demo-big-en.sql`. The other, which is what produced the numbers below, is to generate data with the same shape yourself (a few tens of seconds):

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

Each step creates an **index-free copy** (`CREATE TABLE tickets0 AS TABLE tickets` copies no indexes or constraints). Timings are first runs on a laptop; trust the page counts (`Buffers`) more than the milliseconds.

## Step 1: No index vs a B-tree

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

About 200 times faster, and more importantly, the number of pages **doesn't grow with the table**. Make the table ten times bigger and the B-tree gets roughly one level taller.

## Step 2: B-tree vs hash index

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

:::tradeoff[Hash index or B-tree in PostgreSQL]{level=mid}
- **Hash**: slightly cheaper equality lookups than a B-tree (in the lab: 3 pages vs 4, cost 8.02 vs 8.45). It can be smaller for long keys (it only stores a 4-byte hash code), but not for short keys like `char(13)` (97 MB vs 93 MB). No ranges, no ordering, no `UNIQUE`, no multi-column, no index-only scans. Only safe since PostgreSQL 10, when hash indexes became WAL-logged (before that they weren't crash-safe and didn't replicate).
- **B-tree**: handles `=`, ranges, `ORDER BY`, prefix `LIKE`, uniqueness and multiple columns.
- Default to B-tree. Consider hash only for columns that are only ever compared for equality, with long keys (URLs, tokens) on very large tables, and only after measuring.
:::

## Step 3: LIKE, collations and pg_trgm

**Question:** does a plain index on `passenger_id` serve `LIKE '6074 12%'`? What about `LIKE '%53 429919'`?

```sql
CREATE INDEX tickets0_pid_idx ON tickets0 (passenger_id);
EXPLAIN SELECT * FROM tickets0 WHERE passenger_id = '3453 429919';     -- Index Scan
EXPLAIN SELECT * FROM tickets0 WHERE passenger_id LIKE '6074 12%';     -- Parallel Seq Scan!
```

The database uses the `en_US.utf8` collation (the Docker image default): sort order isn't byte order, so PostgreSQL can't turn a prefix `LIKE` into a range on a plain index. You need an index in byte order:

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

The planner rewrote the prefix as the range `>= '6074 12' AND < '6074 13'`. A leading wildcard, `LIKE '%53 429919'`, gives the tree no starting point, so it stays a Parallel Seq Scan at 105 ms. For suffix or substring search, use a **trigram index**:

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX tickets0_pid_trgm ON tickets0 USING gin (passenger_id gin_trgm_ops);  -- 4.2 seconds, 74 MB
EXPLAIN ANALYZE SELECT * FROM tickets0 WHERE passenger_id LIKE '%53 429919';
-- Bitmap Index Scan on tickets0_pid_trgm → Bitmap Heap Scan, 5.8 ms
```

:::pitfall[A plain B-tree doesn't serve LIKE 'abc%' when the database collation isn't C]{level=mid}
In a database created with `en_US.UTF-8` (the default of many images and installers), `CREATE INDEX ON t (col)` serves `col = ?` but **not** `col LIKE 'abc%'`; the plan silently falls back to a Seq Scan. You need a separate index with `COLLATE "C"` or the `text_pattern_ops` operator class, and that index in turn can't serve `ORDER BY col` in the linguistic collation. No B-tree helps with a leading wildcard (`'%abc'`): use `pg_trgm` with GIN (fast reads, slower writes) or GiST, or an expression index on `reverse(col)` if you only need suffix search. MySQL InnoDB, by contrast, can use an index for `LIKE 'abc%'` with ordinary collations.
:::

`pg_trgm` handles substring search, but it doesn't score relevance, has no analyzer for accented Vietnamese and no search-as-you-type. When search needs those, or search load starts to hurt the transactional database, see [Elasticsearch: analyzers, the inverted index and mappings](/en/posts/elasticsearch-indexing-co-ban), which opens with the "search in PostgreSQL or add Elasticsearch" trade-off.

## Step 4: When the planner skips the index

**Question:** there's an index on `book_date`. Which plan will a one-day, one-month and one-year query use? Guess before you run them.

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

The 5,404 rows of a single day are spread over 4,458 pages, because the `correlation` of `book_date` is close to 0. For a whole year, the Index Scan touches heap pages almost 2 million times (each page re-read hundreds of times), while the Seq Scan reads 13,376 pages exactly once. The planner is right.

:::pitfall[An index only pays off when you fetch a small fraction of the table]{level=mid}
Having an index doesn't mean the query will use it. With `book_date` at a correlation near zero, a one-year query (94% of the table) runs a Seq Scan in 122 ms; forcing the index touches about 1.97 million buffers and takes 922 ms, 7.5 times slower. The switch-over point depends on correlation, row width, `random_page_cost` and how much is cached; it's typically a few percent of the table for scattered data and can be much higher when data is written in order. Reports that scan most of a table need a different tool: a summary table, time-based partitioning, or running on a replica.
:::

:::til[BRIN: a few hundred KB of index for a time column written in order]{level=senior}
When rows are inserted in time order (logs, events, transactions), the time column's `correlation` is close to 1. A **BRIN** index (`CREATE INDEX ... USING brin (created_at)`) then stores only the min/max of each 128-page block, so an index over hundreds of millions of rows is a few hundred KB instead of several GB for a B-tree, and time-range scans stay efficient. The catch: BRIN is useless when the data is scattered (like the random `book_date` in this lab) and it can't serve single-row lookups.
:::

## Step 5: Column order in a composite index

**Question:** the query is `total_amount >= 400000 AND book_date` within one day. Is `(book_date, total_amount)` or `(total_amount, book_date)` better? A popular "rule" says: put the high-cardinality column first.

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

Both plans print **both conditions** in `Index Cond`, so at a glance they look identical. The difference is in the pages: a B-tree can only use a range on the **first column** to bound the part of the index it reads. With `(total_amount, book_date)`, the bounded region is every entry with `total_amount >= 400000` (16% of the index), and `book_date` is filtered inside it. With `(book_date, total_amount)`, the region is just one day (0.26%).

Now make the `total_amount` condition an **equality**: `total_amount = 450000` with `book_date` over one month.

| Index | Pages read | Time |
| --- | --- | --- |
| `(total_amount, book_date)` | 4 index pages + 10 heap pages | 0.05 ms |
| `(book_date, total_amount)` | 653 pages | 5.1 ms |

The ranking flips, although each column's cardinality is unchanged. What decides is the **kind of predicate**, not cardinality.

:::pitfall["High-cardinality column first" is the wrong rule for composite indexes]{level=senior}
The correct rule: (1) **equality** columns first; (2) the **range** or sort column last, because after a range on column k, columns k+1 onwards can no longer bound the scan, only filter inside the region already read; (3) with several ranges, put the one that is **narrowest on real data** first. In the lab, with two range conditions, `(book_date, total_amount)` read 24 pages while `(total_amount, book_date)` read 1,309; turn `total_amount` into an equality and the ranking flips (4 pages vs 653). Cardinality is only a hint about the selectivity of an equality; the selectivity of the actual predicate is what you need to measure. And don't trust `Index Cond` listing both columns: look at `Buffers`.
:::

The good news: the second column's condition is checked **inside the index**, before any heap access. MySQL calls this **index condition pushdown** (`Using index condition`); PostgreSQL does the equivalent with later B-tree columns. That's how a single composite index can serve several queries and keep the index count down.

## Step 6: ORDER BY together with a range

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

The query is about 20 times faster (it became an Index Only Scan: the index holds all three columns of the table), but **the Sort is still there**. The index is ordered by `(book_date, book_ref)`, meaning by `book_ref` **within each `book_date` value**. When `book_date` is a range of thousands of distinct timestamps, the output comes out in `book_date` order, not `book_ref` order. Only when the leading column is an equality does the next column come out in order. To confirm: `ORDER BY book_date LIMIT 20` on the same index has no Sort and stops after 5 pages.

With two separate indexes, `(book_date)` and `(book_ref)`, plus `LIMIT 20`, the planner walks the `book_ref` index in order and filters on `book_date`: 6,777 rows discarded, ~6,800 pages, 3.8 ms. That plan only works while matching rows are evenly spread; for a day with little data it can walk most of the index.

:::pitfall[A range on the leading column destroys the ordering of the second column]{level=senior}
An index on `(book_date, book_ref)` does **not** remove the Sort from `WHERE book_date BETWEEN ... ORDER BY book_ref`: across a range of many `book_date` values, output is ordered by `book_date` first. An index gives you the order of column k+1 only when columns 1..k are all equalities, e.g. `(customer_id, created_at)` for `WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20`. For a range plus a sort on another column, pick one: an index for the range and accept the sort (cheap for small results, like 881 rows here), or an index on the sort column with filtering (only good with a small `LIMIT` and a predicate that isn't too rare). Two separate indexes can't be combined to both filter and keep order: a BitmapAnd loses the order.
:::

## Step 7: A covering index with INCLUDE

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

A note if you re-run the course's sample script: its final `EXPLAIN` queries `seats` instead of `seats0`, so the plan it prints doesn't reflect the index that was just created. Always check the table name in the plan (`on seats0`).

:::tradeoff[INCLUDE vs adding the column to the index key]{level=senior}
- **`INCLUDE (col)`** (PostgreSQL 11+, long available in SQL Server): the column lives only in the leaves and takes no part in ordering. It keeps the key's `UNIQUE` semantics (adding `fare_conditions` to the key would make uniqueness span three columns, which is wrong). Inner levels of the tree stay smaller. It can't be used to search or sort by that column.
- **Adding it to the key `(a, b, c)`**: serves both filtering and `ORDER BY c` when `a` and `b` are equalities, but changes uniqueness and grows every level.
- Both make the index bigger and must be updated whenever the column changes (losing HOT updates if it changes often). Only cover the hottest queries; InnoDB has no `INCLUDE`, but the PK is always in every secondary index, so there you add columns to the key.
:::

## Case study: designing indexes for a flight booking schema

**Task (the course homework, paraphrased):** design the indexes for a flight booking schema. The schema follows the demo database: `bookings(book_ref PK, book_date, total_amount)`, `tickets(ticket_no PK, book_ref FK, passenger_id, passenger_name)`, `flights(flight_id PK, flight_no, scheduled_departure, departure_airport, arrival_airport, status, aircraft_code)`, `ticket_flights(ticket_no, flight_id, fare_conditions, amount, PK (ticket_no, flight_id))`, `boarding_passes(ticket_no, flight_id, seat_no, boarding_no)`.

**Constraints.** About 20 reads per write; booking must stay fast when sales open; revenue reports run overnight. No "just in case" indexes.

**Start from the main queries, not from the tables:**

| # | Query | Index |
| --- | --- | --- |
| Q1 | Flight search: `departure_airport = ? AND arrival_airport = ? AND scheduled_departure` within a day, ordered by time | `flights (departure_airport, arrival_airport, scheduled_departure)`: two equalities first, the range and sort last |
| Q2 | Tickets of a booking | `tickets (book_ref)`: PostgreSQL does **not** create indexes for foreign keys |
| Q3 | Passengers on a flight (check-in, seat assignment) | `ticket_flights (flight_id)`: the PK starts with `ticket_no` and can't help |
| Q4 | Seats already assigned on a flight, preventing double assignment | `UNIQUE boarding_passes (flight_id, seat_no)`: a business rule and an index in one |
| Q5 | Lookup by passenger document | `tickets (passenger_id)`; add `pg_trgm` only if partial matching is really needed |
| Q6 | Revenue by booking date | No B-tree just for the nightly report; use a daily summary table, or BRIN if data is written in time order |

**Decision.** Five indexes for Q1–Q5, each tied to a real query (Q4 also enforces a business invariant). Q6 goes the indirect way because it scans most of the data, as step 4 showed. A pull request that adds an index must include the query it serves and the before/after plans.

The schema here is a demo dataset for measuring. [Designing an airline booking database](/en/posts/thiet-ke-database-dat-ve-may-bay) designs a booking schema from scratch (flights, seat maps, seat inventory per seat or as a counter, overbooking) and picks indexes for it, including a partial index over free seats.

:::pitfall[PostgreSQL doesn't create indexes for foreign keys]{level=mid}
`REFERENCES bookings` only creates the constraint; the automatic index exists only on the referenced side (the PK of `bookings`). Without an index on `tickets.book_ref`, "tickets of a booking" is a seq scan, and worse, every delete or key change on a `bookings` row makes PostgreSQL scan `tickets` to check the constraint. MySQL InnoDB, on the other hand, creates an index on the foreign key column if none exists. A good habit: every FK column gets an index, unless the table is tiny or you never join or delete by that column.
:::

:::tradeoff[Every extra index is one more write for every INSERT]{level=senior}
- Benefit: one specific read query gets many times faster.
- Cost: every `INSERT`, and every `UPDATE` touching an indexed column, also writes into that tree and generates WAL; indexes occupy `shared_buffers` and push other data out of cache; changing an indexed column rules out a HOT update; `VACUUM` has more work.
- How to decide: tie each index to a query and its frequency; prefer one composite index serving several queries over many single-column ones; periodically drop indexes with `idx_scan = 0` (once you're sure they don't enforce uniqueness or serve a rare job). Use `CREATE INDEX CONCURRENTLY` to add indexes in production without blocking writes.
:::

## Exercises

### Exercise 1: Repeat step 5 on MySQL

**Task:** create a similar `bookings` table on MySQL 8 and compare the two index orders. How does the plan differ from PostgreSQL?

**Solution** (I ran it on MySQL 8.4 with 1 million rows): `EXPLAIN ANALYZE` shows that MySQL has no bitmap scans; both indexes give a `Covering index range scan`. With `(book_date, total_amount)` the range scan reads **2,532** entries to produce 402 rows; with `(total_amount, book_date)` it reads **162,557** entries for the same 402 rows (0.36 ms vs 21 ms). The ranking matches PostgreSQL because both are B+trees bounded by the leading column. One notable difference: the plan says "Covering index" even for `SELECT *`, because the table has only three columns and InnoDB secondary indexes always contain the PK (`book_ref`). When the index doesn't cover the query, the `Extra` column of `EXPLAIN` shows `Using index condition` for the second column's predicate (ICP).

### Exercise 2: An index for the "departures today" screen

**Task:** `SELECT flight_no, scheduled_departure, status FROM flights WHERE departure_airport = 'SGN' AND scheduled_departure >= current_date AND scheduled_departure < current_date + 1 ORDER BY scheduled_departure`. Design the index and describe the expected plan.

**Solution:** `CREATE INDEX ON flights (departure_airport, scheduled_departure) INCLUDE (flight_no, status)`. The equality column `departure_airport` comes first, the range/sort column `scheduled_departure` second; since the leading column is an equality, the `scheduled_departure` order is preserved and no Sort is needed. `INCLUDE` enables an Index Only Scan if the table is vacuumed regularly. If `status` changes constantly during the day (DELAYED, BOARDING...), consider dropping it from `INCLUDE` to keep HOT updates and accept a few dozen heap reads.

## Interview questions

### Junior

:::interview[Why does a query still do a Seq Scan when there's an index?]{level=junior}
Usually because it fetches most of the table, so reading sequentially is cheaper; or the predicate can't use the index (column wrapped in a function, an implicit cast, `LIKE '%x'`, a mismatched collation); or stale statistics led to a bad estimate; or the table is tiny.
:::

:::interview[How does a hash index differ from a B-tree?]{level=junior}
A hash index only serves equality, where it's slightly cheaper than a B-tree. A B-tree serves equality, ranges, ordering, prefix `LIKE`, uniqueness and multiple columns. Default to B-tree.
:::

### Mid

:::interview[How should you order the columns of a composite index?]{level=mid}
Equality columns first, the range or sort column last. After a range, the remaining columns only filter inside the region already read; they don't bound it. With several ranges, put the narrowest one on real data first. "High cardinality first" isn't the right rule; measure with `Buffers`.
:::

:::interview[How do you make an index serve LIKE 'abc%' and LIKE '%abc' in PostgreSQL?]{level=mid}
Prefix: a B-tree with `COLLATE "C"` or `text_pattern_ops` if the database uses a linguistic collation; the planner turns the prefix into a range. Leading wildcard: a `pg_trgm` trigram index with GIN or GiST; for suffix-only search, an expression index on `reverse(col)`.
:::

:::interview[What is a covering index, and how is INCLUDE different from adding the column to the key?]{level=mid}
An index that contains every column the query needs, enabling an Index Only Scan. `INCLUDE` keeps the column in the leaves only, outside the ordering and without changing uniqueness; adding it to the key lets you filter and sort on it, but changes uniqueness and makes the tree bigger.
:::

### Senior

:::interview[Does an index on (a, b) remove the Sort from WHERE a BETWEEN x AND y ORDER BY b?]{level=senior}
No. Across a range of many `a` values the output is ordered by `a` first and only then by `b`. The order of `b` is preserved only when `a` is an equality. The options are to sort a small result, or to use an index on `b` and filter when there's a small `LIMIT`.
:::

:::interview[How do you decide to add an index in production?]{level=senior}
Tie it to a specific query with numbers (frequency and total time from `pg_stat_statements`), check whether an existing index could be extended instead, measure the plan before and after on production-sized data, estimate the write and storage cost, create it with `CREATE INDEX CONCURRENTLY`, then watch `idx_scan` and write latency.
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
