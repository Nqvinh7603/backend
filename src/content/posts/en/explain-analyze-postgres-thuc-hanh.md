---
title: "A PostgreSQL index lab on an airline dataset: B-tree, hash, LIKE, composite and covering indexes"
description: "For the same booking search, one index reads 1,370 pages; swap its two columns and it reads 33. Measured with EXPLAIN ANALYZE on 2 million bookings, to see which column goes first, when the planner is right to skip an index, and how far skip scan helps."
date: 2026-11-18
area: database
level: senior
access: pro_only
kind: practice
series: backend-advanced
tags: [composite-index, covering-index, hash-index, pg-trgm, index-selectivity, explain-analyze]
---

> **Query optimization** series: [1. How SQL runs and reading execution plans](/en/posts/sql-chay-the-nao-va-execution-plan) · **2. PostgreSQL index lab on an airline dataset** · [3. Join algorithms and partitioning](/en/posts/join-algorithm-va-partition)

:::summary
To see whether an index helps, run `EXPLAIN ANALYZE` and look at the page counts on the `Buffers` line. In a multi-column index, put columns compared with equals first and the range column after them. If a query returns most of the table, scanning the whole table is right, and PostgreSQL 18's skip scan only helps when the first column has few values.
:::

::::sheet
### Reading `Buffers` in `EXPLAIN ANALYZE`
`EXPLAIN ANALYZE` runs the query and prints the plan, with the number of **pages** (8 KB blocks) read on the `Buffers` line. Compare page counts first, because timings change with the cache.

```sql
EXPLAIN ANALYZE
SELECT * FROM tickets0
WHERE ticket_no = '0005434508964';
-- No index: Parallel Seq Scan
--   ~29,000 pages, 55–72 ms
-- B-tree: Index Scan, 4 pages, 0.07 ms
-- Table 10x larger: B-tree ~1 level taller
```

### Choosing an index for `=` and `LIKE`
Use a B-tree by default, because a hash index only works for `=` and reads just one page less. With a language **collation** such as `en_US.utf8`, a plain B-tree usually can't serve `LIKE 'abc%'`.

- `LIKE 'abc%'` needs `COLLATE "C"` or `text_pattern_ops`
- `LIKE '%abc'` needs `pg_trgm` with GIN
- A hash index can't be used for `>=`
- MySQL InnoDB can use an index for `LIKE 'abc%'`

### When PostgreSQL chooses a Seq Scan
An index helps when a query fetches a small part of the table. If it fetches nearly all of it, an Index Scan rereads the same pages hundreds of times when rows are scattered, so scanning the table is faster.

| `book_date` range | Plan | Time |
| --- | --- | --- |
| 1 day (0.26%) | Bitmap Heap Scan | 19 ms |
| 1 year (94%) | Seq Scan | 132 ms |
| 1 year, index forced | Index Scan, 1.97M pages | 1,194 ms |

### Column order in a composite index
In a **composite index**, put equality columns first and range or sort columns after them. When the first column is a range condition, the next one can only filter.

```mermaid
flowchart TD
  Q["total_amount >= 400000 AND book_date in 1 day"]
  Q --> A["(book_date, total_amount)"]
  Q --> B["(total_amount, book_date)"]
  A --> A1["Narrows to 0.26%: 33 pages"]
  B --> B1["Narrows to 16%: 1,370 pages"]
```

### Indexes for `ORDER BY` and covering indexes
Index `(a, b)` returns rows already ordered by `b` when `a` is an equality condition. A **covering index** adds columns with `INCLUDE` so PostgreSQL can answer without reading the table.

```sql
CREATE UNIQUE INDEX seats0_pk
  ON seats0 (aircraft_code, seat_no)
  INCLUDE (fare_conditions);
-- Index Only Scan, Heap Fetches: 0, 4 pages
-- UNIQUE still covers (aircraft_code, seat_no)
```

### Remember
- Add an index only when you know which query it serves.
- PostgreSQL doesn't index foreign keys for you.
- Every index adds one more write to each `INSERT`.
- Precompute reports that read most of the table.
### Interview points
- When does a Seq Scan beat an index? → When the query fetches most of the table.
- How do you order columns in a composite index? → Equality first, range or sort after.
- Why doesn't `LIKE 'abc%'` use the index? → The collation isn't `C`, so it needs `text_pattern_ops`.
### Common mistakes
- Putting the column with the most distinct values first without looking at the query.
- Trusting a complete `Index Cond` without checking `Buffers`.
- Reading the plan of the wrong table.
::::

The "bookings today, price from 400,000" screen runs on a table of 2 million bookings. The index has both columns, price and date, yet reading the index alone costs 1,370 pages. Swap the two columns and run exactly the same query: 33 pages.

The numbers come from generated data shaped like Postgres Pro's airline demo database; with that one, your figures will differ slightly. Copy the table to experiment:

```sql
CREATE TABLE bookings0 AS TABLE bookings;       -- no indexes or constraints copied
CREATE INDEX b_date_amount ON bookings0 (book_date, total_amount);
VACUUM ANALYZE bookings0;

EXPLAIN ANALYZE SELECT * FROM bookings0
WHERE total_amount >= 400000                     -- range, keeps 16% of the table
  AND book_date >= '2017-03-01' AND book_date < '2017-03-02';
-- Bitmap Index Scan on b_date_amount: the index node reads 33 pages

DROP INDEX b_date_amount;
CREATE INDEX b_amount_date ON bookings0 (total_amount, book_date);
-- same query: the index node reads 1,370 pages (range first, the next column only filters)
```

| The query has | Column order in the index |
| --- | --- |
| Two ranges, as above | The narrower range first: one day is 0.26% of the table, a price from 400,000 is 16% |
| One equality and one range, such as `customer_id = ?` for this month | The equality column first, then the range or sort column |
| One or two extra columns to display | Put them in `INCLUDE` to avoid visiting the table |

A B-tree is sorted like a phone book, by surname and then first name. To find "surnames A to M, first name An" you go through half the book.

Ignore the advice to "put the column with the most distinct values first". What decides is how the query asks about each column.

## Reading the Buffers line in EXPLAIN ANALYZE

**Compare the page count on the `Buffers` line rather than milliseconds, because a second run is almost always faster with the data already in RAM.**

- A page is 8 KB. `hit` means it was in PostgreSQL's own cache (shared buffers); `read` means it came through the operating system, from its cache or from disk.
- Before PostgreSQL 18, write `EXPLAIN (ANALYZE, BUFFERS)`.

| Looking up one ticket in 3.1 million rows | Pages |
| --- | --- |
| No index | About 29,000 |
| B-tree | 4 |
| Hash index, equality only | 3 |

## Why PostgreSQL chooses a Seq Scan when an index exists

**When a query returns nearly the whole table, scanning it is faster than following the index, so a Seq Scan is the right choice.**

| One year, 94% of the bookings | Time |
| --- | --- |
| Seq Scan | 132 ms |
| Forced to use the index | 1,194 ms, reading 1.97 million pages |

The bookings of one day are spread all over the table, so following the index returns to the same page hundreds of times. If a full-year report is still too slow, compute it ahead of time into a summary table.

Sometimes the index is ignored even though the query returns a few rows:

- `LIKE 'abc%'` with a language collation such as `en_US.utf8`: create an index with `text_pattern_ops`.
- `LIKE '%abc'`: you need `pg_trgm` with GIN.

## Skip scan in PostgreSQL 18 without a filter on the first column

**Skip scan can use an index with no condition on the first column, but only pays off when that column has few values.**

It goes through each value of the first column and searches inside each group. The `Index Searches` line shows how many times it went down from the root of the tree.

| Index | Values in the first column | Index Searches | Pages |
| --- | --- | --- | --- |
| `(passenger_name, ticket_no)` | 8 | 17 | 69 |
| `(total_amount, book_date)` | 5,667 | 1,958 | About 15,000, out of order, 212 to 316 ms when not cached |

Before adding an index, write down the query it serves and compare the plans before and after, because each index gives `INSERT` one more place to write. In production use `CREATE INDEX CONCURRENTLY`, outside a transaction.

## Exercises

### Exercise 1: Choose the index column order for status and created_at

You need the 50 most recent failed orders of the day. An AI suggests the index below because "`created_at` has higher cardinality than `status`". A colleague tries it with `status = 'PAID'`, sees 5 pages and no Sort, and approves. `FAILED` orders are only about one in a thousand. Where does this index go wrong, and how do you prove it?

```sql
-- WHERE status = 'FAILED' AND created_at >= now() - interval '1 day'
-- ORDER BY created_at DESC LIMIT 50
CREATE INDEX orders_created_status ON orders (created_at, status);
```

::::deep[Solution to Exercise 1]
This index walks back from the newest order, skips the ones with the wrong `status`, and stops at 50. `PAID` orders are everywhere, so it stops very early. `FAILED` turns up once per thousand, so it passes about 50,000 entries before it has enough. On a day with fewer than 50 failures it walks through the entire day.

Tried with 400,000 orders on PostgreSQL 19: the `FAILED` query reads 222 pages with `(created_at, status)` and 49 pages with `(status, created_at DESC)`. Nearly all of those 49 are the 50 rows in the table itself. For `PAID` the two indexes are equal, at 5 pages. Both plans list both conditions in `Index Cond`, so that line alone won't show you the problem.

The fix: `CREATE INDEX CONCURRENTLY orders_status_created ON orders (status, created_at DESC)`. And when reviewing an index, try the rarest value the real screen will ask for.
::::

### Exercise 2: A query slows down after upgrading to PostgreSQL 18

After moving from PostgreSQL 17 to 18, a 2 a.m. report job goes from about 50 ms to between 200 and 300 ms. Rerun it in the morning and it takes 38 ms. The slow plan has `Bitmap Index Scan on bookings1_amount_date`, an `Index Cond` with only `book_date`, `Index Searches: 1958` and `Buffers: shared hit=3904 read=11141`. Why is it slow, why is the rerun fast, and how do you fix it?

::::deep[Solution to Exercise 2]
The query doesn't filter on `total_amount`, the first column of the index. Version 17 has no skip scan, so the planner chose a sequential scan of the whole table. Version 18 picked a skip scan: nearly 2,000 descents and about 15,000 pages read out of order.

The rerun is fast because the pages are now in shared buffers and `read` drops to 0. When the job runs at 2 a.m., most of those pages aren't in shared buffers, so judge it by the `read` count of the first run.

If you need a quick workaround, `SET enable_bitmapscan = off` in the job's session and check the plan again; don't set it for the whole server. The real fix is an index that starts with `book_date`, or moving the report to a summary table.
::::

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
