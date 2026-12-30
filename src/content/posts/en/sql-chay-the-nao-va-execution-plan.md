---
title: "How SQL runs and how to read a PostgreSQL execution plan"
description: "Three million bookings were imported, nobody deployed anything, and the booking history API went from 40 ms to 2.5 seconds. Reading the PostgreSQL execution plan to see where the planner guessed wrong, and why an index on email went unused."
date: 2026-11-18
area: database
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [execution-plan, explain-analyze, query-planner, index-only-scan, bitmap-scan, pg-stat-statements]
---

> **Query optimization** series: **1. How SQL runs and reading execution plans** · [2. PostgreSQL index lab on an airline dataset](/en/posts/explain-analyze-postgres-thuc-hanh) · [3. Join algorithms and partitioning](/en/posts/join-algorithm-va-partition)

:::summary
PostgreSQL picks how to run a query from the number of rows it expects, so when a query suddenly gets slow, compare expected rows with actual rows first. `EXPLAIN ANALYZE` really runs the statement, `DELETE` included. Times and row counts in a plan are for one loop, so multiply them by `loops`. After a large import, run `ANALYZE`.
:::

::::sheet
### How PostgreSQL processes a SQL statement
A statement goes through the parser, the analyzer and then the **planner**. The planner uses **statistics** to estimate row counts and picks the cheapest way.

```mermaid
flowchart TD
  C["Client, via a connection pool"] --> P["Parser: syntax"]
  P --> A["Analyzer: tables, columns, views"]
  A --> O["Planner: scores plans"]
  O --> E["Executor: runs the plan tree"]
  E --> B["Buffers: shared_buffers, disk"]
```

### Logical order of the clauses in a SELECT
Logically, `FROM` runs first and `SELECT` runs near the end. The planner may change the order as long as the result is identical.

- FROM → ON → WHERE → GROUP BY → HAVING
- → SELECT → DISTINCT → ORDER BY → LIMIT
- A `SELECT` alias can't be used in `WHERE`
- `WHERE` filters rows, `HAVING` filters groups

### EXPLAIN ANALYZE and the scan types
`EXPLAIN` only estimates, while `EXPLAIN (ANALYZE, BUFFERS)` really runs the statement, even a `DELETE`.

| Scan | Good when |
| --- | --- |
| Seq Scan | You need most of the table, or it is small |
| Index Scan | You need few rows, or the index order |
| Index Only Scan | The index has every column, table vacuumed |
| Bitmap Heap Scan | A medium number of rows |

### Reading actual time, rows and loops in a plan
Read a plan from the most indented line outwards. `actual time` and `rows` are for one loop, so multiply by **`loops`** to get the total.

```text
Index Scan on tickets
  (actual time=0.031..0.032
   rows=1 loops=37)
-- real: 0.032 × 37 ≈ 1.2 ms
```

### Choosing queries to tune with pg_stat_statements
Sort queries by total run time in `pg_stat_statements`. A 20 ms query run 5,000 times a minute is more worth fixing than a 2-second query run once a day.

| Why the estimate is off | Fix |
| --- | --- |
| A large import just ran | Run `ANALYZE` |
| Columns depend on each other | `CREATE STATISTICS` |
| Fake values skew the data | Turn the fake values into `NULL` |

### Remember
- Look first for estimated `rows` more than 10 times off the actual.
- An import job should run `ANALYZE` as its last step.
- High `Heap Fetches` in an Index Only Scan means the table needs `VACUUM`.
- Fix queries and indexes first, database settings later.
### Interview points
- How do `EXPLAIN` and `EXPLAIN ANALYZE` differ? → `EXPLAIN` only estimates, `EXPLAIN ANALYZE` runs and measures.
- Is a Seq Scan always bad? → No, it is cheapest when you need most rows.
- Should you turn off `enable_seqscan` to force an index? → No, fix statistics or data.
### Common mistakes
- Running `EXPLAIN ANALYZE DELETE` without `BEGIN` ... `ROLLBACK` around it.
- Forgetting `loops`, when 0.01 ms × 100,000 loops is 1 second.
- Not checking ORM SQL, such as `upper(email)`, which can't use an index on `email`.
::::

::::lab
**Task:** Write the monthly statement `GET /accounts/{id}/statement?month=2026-10` (Phase 1, `wallet-service`), then read its `EXPLAIN ANALYZE`.

**Write yourself:** the SQL, the endpoint, notes on each plan · **Agent may help with:** the seed, the plan printer.

1. Write the query joining `ledger_entry` with `transfer`: filter on `account_id`, `created_at` in `[start of month, start of next month)` Vietnam time, `status = 'COMPLETED'`, `GROUP BY` day.
2. Call the endpoint for account 1: it must return 31 days.
3. `EXPLAIN (ANALYZE, BUFFERS)` account 42 (86 rows) and account 1 (9 740 rows): note scan type, join, estimated and actual rows.
4. On the same connection `SET random_page_cost = 1.1`, EXPLAIN account 1 again; time each variant (median).

### What you should see
```text
GET /accounts/1/statement?month=2026-10 -> [{"day":"2026-10-01","entries":283,"net":-14835.00},...
account 42:  Nested Loop  (cost=5.94..1043.29 rows=84 width=9) (actual time=0.100..1.832 rows=84 loops=1)
account 1:   Parallel Hash Join  (cost=9153.69..17233.37 rows=3834 width=9) (actual time=199.001..247.809 rows=2922 loops=3)
               ->  Parallel Seq Scan on transfer t  (cost=0.00..7278.72 rows=204218 width=8) (actual time=0.029..96.411 rows=163340 loops=3)
account 1, random_page_cost = 1.1:  Nested Loop  (cost=172.26..10859.21 rows=3834 width=9) (actual time=1.280..34.772 rows=2922 loops=3)
               ->  Index Scan using transfer_pkey on transfer t  (cost=0.42..1.15 rows=1 width=8) (actual time=0.005..0.005 rows=1 loops=9740)
statement account 1   range 178.14 ms | range + random_page_cost = 1.1  42.45 ms
```

### Break it
Filter with `(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN ...`: `Index Cond` keeps only `account_id = 1`, `Rows Removed by Filter: 30087`, the planner expects 204 rows instead of 3247, 42.45 ms becomes 104.39 ms. Also: turn autovacuum off, bulk insert 100 000 transfers for account 7, query before `ANALYZE`: it expects `rows=95`, gets 100127, Nested Loop (222.66 ms); after `ANALYZE` it is a Hash Join (154.78 ms).

### Questions the agent asks you
- Why does account 42 get a Nested Loop and account 1 a Hash Join?
- What does lowering `random_page_cost` tell the planner?
- If you must filter by day, how do you keep the index?
::::

Last night 3 million bookings were imported. This morning the "booking history" API went from 40 ms to 2.5 seconds, though nobody deployed anything and the SQL is the same as last month. When the code stays put and the speed changes, look at how the database is running that query.

## The planner picks an execution plan from statistics

**The planner chooses from the row count it guesses. When guess and reality are more than 10 times apart, don't trust the choice.**

```mermaid
flowchart LR
  P["Parser"] --> A["Analyzer"] --> O["Planner<br/>uses statistics"]
  O --> E["Executor<br/>runs the plan tree"]
  S["ANALYZE → pg_stats"] -.-> O
```

The planner estimates a few ways and takes the cheapest, called the execution plan; see it with `EXPLAIN (ANALYZE, BUFFERS)`. The slow query shows `rows=1` estimated, `rows=48000` actual. A nested loop is very fast for one row and very slow for 48,000.

The estimate comes from statistics written by the `ANALYZE` command. Autovacuum runs it by itself, but by default only after about 10% of the table has changed. The fix is in exercise 2.

## Reading EXPLAIN ANALYZE: node order, actual time and loops

**Read from the most indented line outwards, and multiply the `actual` numbers by `loops` to get the total.**

| What you see | What it means |
| --- | --- |
| `actual time=0.031..0.032 rows=1 loops=37` | Ran 37 times, about 1.2 ms and 37 rows in total |
| `loops` on a `Parallel` node | Processes running at once: multiply for the rows, but the wait is about one loop |
| `Index Cond` | The condition used to walk the index |
| `Filter`, `Rows Removed by Filter` | Rows are read first and checked afterwards. If many are wasted, consider an index |

The plans here come from PostgreSQL 16. Version 18 includes `BUFFERS` by itself and shows `rows=1.00`; you read it the same way.

`EXPLAIN ANALYZE` really runs the statement. In front of a `DELETE` it deletes your data, so wrap it:

```sql
BEGIN;
EXPLAIN (ANALYZE, BUFFERS) DELETE FROM bookings WHERE book_date < '2017-01-01';
ROLLBACK;
```

While it runs it still holds locks and writes to disk, so for production use a copy.

## Choosing between Seq Scan, Index Scan and Bitmap Heap Scan

**A Seq Scan isn't always bad: when you need most of the table, reading straight through is cheaper than using an index.**

| Type | Suits | Measured on the airline dataset |
| --- | --- | --- |
| Seq Scan, reads the whole table | A report that needs 90% of the table | Finding one ticket: 30,000 pages, 98 ms |
| Index Scan | Few rows | Finding one ticket: 4 pages, 0.5 ms |
| Bitmap Heap Scan, collects pages and reads them in order | A medium number of rows | 5,404 bookings of one day: 17 ms |
| Index Only Scan | The index holds every column needed | |

Through an index, every row may mean reading a page in a different place. A high `Heap Fetches` on an Index Only Scan means the table is missing a `VACUUM`.

## An index on email can't serve WHERE upper(email)

**An index must be built on exactly the expression the SQL uses, so look at the real query before writing a migration.**

```java
// Spring Data: findByEmailIgnoreCase(email)
// generated SQL: ... WHERE upper(u.email) = upper(?)
//
// EXPLAIN (ANALYZE, BUFFERS) on production-sized data:
//   Seq Scan on users (actual time=0.02..41.7 rows=1 loops=1)
//     Filter: (upper(email) = 'AN@X.VN')
//     Rows Removed by Filter: 499999      -> the index on email can't be used
//
// Fix with a migration:
//   CREATE INDEX users_upper_email_idx ON users (upper(email));
//   Index Scan using users_upper_email_idx (actual time=0.03..0.03 rows=1)
```

Spring Data added `upper` because of `IgnoreCase` in the method name, and only SQL logging shows it. An index on `email` or `lower(email)` doesn't help; the whole table is still read.

## Choosing queries to tune with pg_stat_statements

**Sort by total running time, because the slowest query isn't always the one that costs the most.**

Turn on `pg_stat_statements` and sort by `total_exec_time`. A 20 ms query run 5,000 times a minute costs 100 seconds a minute, while a 2-second query run once a day can stay.

Test on realistic amounts of data, because for a 100-row table the planner nearly always picks a Seq Scan. The [index lab on the airline dataset](https://steelreed.com/en/posts/explain-analyze-postgres-thuc-hanh/) comes with data.

## Exercises

### Exercise 1: Find the slowest node in a Nested Loop plan

```text
Nested Loop (actual time=5.0..49.0 rows=17 loops=3)
  -> Parallel Seq Scan on bookings b (actual time=4.9..48.5 rows=12 loops=3)
       Filter: (book_date >= '2017-03-01 10:00' AND book_date < '2017-03-01 10:10')
       Rows Removed by Filter: 700000
  -> Index Scan using tickets_book_ref_idx on tickets t (actual time=0.031..0.032 rows=1 loops=37)
```

An AI says "the Index Scan on tickets runs 37 times, so that is the slow part". Do you agree, and where do you fix it?

::::deep[Solution to Exercise 1]
No. It runs 37 times at 0.032 ms each, about 1.2 ms altogether. The time is in `Parallel Seq Scan on bookings`: three processes run at once, each throws away 700,000 rows to keep about 12, and that takes 48.5 ms.

Add an index on `bookings(book_date)`. The `bookings` part becomes an Index Scan that reads a few pages for about 37 rows, it no longer needs to run in parallel, and the whole query drops below 1 ms.
::::

### Exercise 2: A slow query after importing 3 million rows

No deploy, just last night's job that imported 3 million rows. `mean_exec_time` of the heaviest query went from 3 ms to 1,800 ms. The plan estimates `rows=1`, and the actual is `rows=48000`. An AI suggests `SET enable_nestloop = off` for the whole database. What do you do?

::::deep[Solution to Exercise 2]
Look at the table's `last_analyze` and `last_autoanalyze` in `pg_stat_user_tables`. If both are older than the import, the statistics still describe the table before the import. Run `ANALYZE tickets`, which takes a few seconds and doesn't block writes, then look at the plan again.

Don't switch nested loops off for the whole database. Every other query would change its plan too, and the wrong estimate would still be there.

To stop it happening again, have the import job run `ANALYZE` as its last step. If the estimate is still off because the data is skewed, for example every passenger without papers carries the number `'0000 000000'`, turn that fake value into `NULL`.
::::

## Useful phrases for interviews

- "Before adding anything, I'd run EXPLAIN with ANALYZE and BUFFERS on production-sized data."
- "I read the plan inside out, starting from the deepest node, and I multiply the actual time by the number of loops."
- "The estimate says one row but the actual count is fifty thousand, so the statistics are the first thing I'd look at."
- "A sequential scan isn't necessarily bad; for most of the table it's the cheapest way to read it."
- "It says index-only scan, but the heap fetches are high, which tells me the visibility map is out of date."
- "I'd rank queries by total execution time in pg_stat_statements, not by the slowest single call."
- "Forcing a plan would stop the bleeding, but I'd rather fix the estimate or the data so it doesn't come back."
- "Remember that EXPLAIN ANALYZE actually runs the statement, so for a DELETE I wrap it in a transaction and roll back."
