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

The "bookings today, price from 400,000" screen runs on a table of 2 million bookings. There is an index, and it has both columns, price and date. Even so, reading the index alone costs 1,370 pages. Swap the two columns and run exactly the same query: 33 pages.

The numbers here come from generated data shaped like Postgres Pro's airline demo database. Download that one and you can repeat everything, with slightly different figures. Copy the table so you can add and drop indexes freely:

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

A B-tree index is a sorted list, like a phone book ordered by surname and then first name. To find "Nguyen An" you open it at one page. To find "surnames A to M, first name An" you go through half the book, because the Ans are scattered across every surname. In the query above both conditions are ranges, so the narrower one goes first: one day is 0.26% of the table, a price from 400,000 is 16%.

More often a query has one equality and one range, such as `customer_id = ?` for this month. Then the equality column goes first and the range or sort column after it. You will hear advice to "put the column with the most distinct values first". Ignore it, because what decides is how the query asks about each column. If the screen needs just one or two more columns, put them in `INCLUDE` and the database can answer from the index without visiting the table.

## Reading the Buffers line in EXPLAIN ANALYZE

Run a query twice and the second run is almost always faster, because the data is already in RAM. That makes it easy to draw the wrong conclusion from milliseconds alone. The total page count is much more stable between runs. A page is 8 KB: `hit` means it was already in PostgreSQL's own cache (shared buffers), `read` means it had to be read through the operating system, from the OS cache or from disk. Since PostgreSQL 18, `EXPLAIN ANALYZE` prints this line by itself; on older versions write `EXPLAIN (ANALYZE, BUFFERS)`.

Looking up one ticket among 3.1 million rows without an index takes about 29,000 pages. With a B-tree it takes 4. A hash index takes 3, which saves a single page and can't do anything except equality, so I hardly ever use one.

## Why PostgreSQL chooses a Seq Scan when an index exists

Change the date range to a year, which is 94% of the bookings, and the planner switches to a Seq Scan that finishes in 132 ms. Force it to use the index and it takes 1,194 ms, 9 times slower, reading 1.97 million pages. The bookings of any one day are spread all over the table, so following the index means coming back to the same page hundreds of times.

So when you see a Seq Scan, first check how much of the table the query returns. If it's nearly everything, the planner is doing the right thing. If a full-year report is still too slow, compute it ahead of time into a summary table.

One case looks similar but has a different cause: `LIKE 'abc%'` ignoring the index even though it returns a few rows. When the database was created with a language collation such as `en_US.utf8`, a plain B-tree usually can't serve this search, and you need an index with `text_pattern_ops`. For `LIKE '%abc'` you need `pg_trgm` with GIN.

## Skip scan in PostgreSQL 18 without a filter on the first column

Since PostgreSQL 18, a query with no condition on the first column can still use the index. It goes through each value of the first column and searches inside each group. The `Index Searches` line in the plan tells you how many times it went down from the root of the tree.

With an index on `(passenger_name, ticket_no)` where the name column has only 8 values, a search by ticket number took 17 descents and 69 pages. With `(total_amount, book_date)`, where the price column has 5,667 values, a search by date took 1,958 descents and about 15,000 pages read out of order, 212 to 316 ms when the data wasn't cached yet. So skip scan only pays off when the first column has few values. Exercise 2 is about a nightly job that runs into exactly this case.

Before adding any index, write down the query it serves and run the plan before and after. If you can't write the query down, don't add the index, because from then on every `INSERT` has one more place to write. In production, remember `CREATE INDEX CONCURRENTLY`, outside a transaction.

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
