---
title: "How SQL runs and how to read a PostgreSQL execution plan"
description: "How a query moves through the parser, planner and executor; the logical order of clauses; EXPLAIN ANALYZE and BUFFERS; scan types; reading cost, rows and loops; finding slow queries with pg_stat_statements."
date: 2026-11-18
area: database
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [execution-plan, explain-analyze, query-planner, index-only-scan, bitmap-scan, pg-stat-statements]
---

> **Query optimization** series: **1. How SQL runs and reading execution plans** · [2. PostgreSQL index lab on an airline dataset](/en/posts/explain-analyze-postgres-thuc-hanh) · [3. Join algorithms and partitioning](/en/posts/join-algorithm-va-partition)

The same correct query can take 0.5 ms or 900 ms depending on **how the database decides to run it**, and that decision lives in the execution plan. This post teaches you to read a PostgreSQL plan, find its most expensive node and pick the queries worth optimizing. Background reading: [Indexes, EXPLAIN, N+1 and pagination](/en/posts/database-phan-3) (B+trees, covering, sargable predicates, MySQL's `EXPLAIN`); this series uses **PostgreSQL 16**.

:::summary
```mermaid
flowchart LR
  P["Parser"] --> A["Analyzer"] --> O["Planner<br/>uses statistics"]
  O --> E["Executor<br/>runs the plan tree"]
  S["ANALYZE → pg_stats"] -.-> O
```

- The **planner** picks the cheapest plan from **estimated row counts** based on statistics. Stale statistics, bad plan.
- `EXPLAIN` only estimates; `EXPLAIN (ANALYZE, BUFFERS)` **really runs** the statement, `DELETE` included.
- Seq Scan when you need most of the table, Index Scan for few rows, Bitmap for a medium amount.
- Read plans inside out; `actual time` and `rows` are per **one** loop, so multiply by `loops`.
- Pick queries to optimize by **total time** (`pg_stat_statements`), not by the single slowest run.

**Read on if:** you tend to guess and add an index when SQL is slow.
:::

::::sheet
### Where a SQL statement goes
A statement passes the parser, the analyzer, then the **planner**: it picks the cheapest way to run it based on **statistics** (estimated row counts). The planner decides fast or slow.

```mermaid
flowchart TD
  C["Client, via a connection pool"] --> P["Parser: syntax"]
  P --> A["Analyzer: tables, columns, views"]
  A --> O["Planner: scores plans"]
  O --> E["Executor: runs the plan tree"]
  E --> B["Buffers: shared_buffers, disk"]
```

### Logical clause order
Logically `FROM` runs first and `SELECT` near the end; the plan is the **physical order**, which the planner may change as long as results match.

- FROM → ON → WHERE → GROUP BY → HAVING
- → SELECT → DISTINCT → ORDER BY → LIMIT
- A `SELECT` alias can't be used in `WHERE`
- Filter rows in `WHERE`, filter groups in `HAVING`

### EXPLAIN and scan types
`EXPLAIN` only estimates; **`EXPLAIN (ANALYZE, BUFFERS)`** really runs it, even a `DELETE`. A Seq Scan isn't bad when you need most of the table.

| Scan | Good when |
| --- | --- |
| Seq Scan | Most of the table, small tables |
| Index Scan | Few rows, index order needed |
| Index Only Scan | Covering index, table vacuumed |
| Bitmap Heap Scan | A medium number of rows |

### Reading a plan
Read it inside out. `actual time` and `rows` are for **one loop**: multiply by `loops` before comparing.

```text
Index Scan on tickets
  (actual time=0.031..0.032
   rows=1 loops=37)
-- real: 0.032 × 37 ≈ 1.2 ms
```

### Picking queries to tune
Rank by **total time** in `pg_stat_statements`: a 20 ms query run 5,000 times a minute beats a 2-second query run once a day.

| When estimates are off | Fix |
| --- | --- |
| Right after a big import | `ANALYZE` to stop the bleeding |
| Correlated columns | `CREATE STATISTICS` |
| The data is the cause | Fix the data or query |

### Remember
- Estimated `rows` off by over 10× is signal number one.
- Stale statistics, bad plans: `ANALYZE` at the end of load jobs.
- High `Heap Fetches` in an Index Only Scan: VACUUM is behind.
- Tune directly (query, index) first, indirectly later.
### Interview points
- EXPLAIN vs EXPLAIN ANALYZE? → Estimate vs a real run with measurements.
- Is a Seq Scan always bad? → No, cheapest when you need most rows.
- Turn off `enable_seqscan` to force indexes? → No, fix statistics or data.
### Common mistakes
- `EXPLAIN ANALYZE DELETE` really deletes: wrap it in `BEGIN` ... `ROLLBACK`.
- Forgetting `loops`: "0.01 ms" × 100,000 loops is 1 second.
- Trusting ORM SQL without its plan, like `lower(email)` skipping the index.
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

## 1. The problem

After importing 3 million bookings, p95 of the "booking history" API goes from **40 ms to 2.5 seconds**. Nobody deployed anything. The plan shows the planner guessed `rows=1`; reality was `rows=48000`.

## 2. Key idea

The **planner** lists ways to run the query, scores them by cost = unit cost × estimated rows, and picks the cheapest. Row counts come from **statistics** (`pg_stats`) written by `ANALYZE` or autovacuum. Wrong estimate, wrong choice.

| Scan | Use when | Poor fit when | Measured on the airline dataset |
| --- | --- | --- | --- |
| **Seq Scan** | you need most of the table, small tables | finding one row in a big table | 1 ticket, no index: 30,000 pages, 98 ms |
| **Index Scan** | few rows, index order needed | big ranges: one random read per row | same lookup: 4 pages, 0.5 ms |
| **Index Only Scan** | the index has every column, table vacuumed | write-heavy, not vacuumed: still reads the heap | |
| **Bitmap Heap Scan** | medium row counts, combining indexes | you need index order | 5,404 bookings in a day: 17 ms |

### 2.1 How do you read a plan?

- The **most indented node runs first**. Read inside out.
- `actual time=0.031..0.032 rows=1 loops=37` means 37 loops, about 1.2 ms and 37 rows in total.
- An estimated `rows` off by **more than 10×** is the most important signal.
- `Filter` with a large `Rows Removed by Filter`: wasted reads, a candidate for an index. `Index Cond` is the part that walks the index.
- Large `Heap Fetches` on an Index Only Scan means missing `VACUUM`.

The logical order is FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT, so row filters go in `WHERE`, not `HAVING`.

## 3. In Java

```java
// Spring Data: findByEmailIgnoreCase(email)
// generated SQL: ... WHERE lower(u.email) = lower(?)
//
// EXPLAIN (ANALYZE, BUFFERS) on production-sized data:
//   Seq Scan on users (actual time=0.02..41.7 rows=1 loops=1)
//     Filter: (lower(email) = 'an@x.vn')
//     Rows Removed by Filter: 499999      -> the index on email can't be used
//
// Fix with a migration:
//   CREATE INDEX users_lower_email_idx ON users (lower(email));
//   Index Scan using users_lower_email_idx (actual time=0.03..0.03 rows=1)
```

Other languages: GORM, Prisma and SQLAlchemy can all print their SQL; plans read the same.

::::deep[`EXPLAIN ANALYZE` on writes, and prepared statements]
`EXPLAIN ANALYZE DELETE ...` **really deletes**. Wrap it in a transaction:

```sql
BEGIN;
EXPLAIN (ANALYZE, BUFFERS) DELETE FROM bookings WHERE book_date < '2017-01-01';
ROLLBACK;
```

A rollback still costs: locks while running, WAL and dead tuples. In production, use a copy.

Prepared statements: after 5 executions PostgreSQL may switch to a **generic plan** shared by all values. With skewed data (one `status` is 95% of the table), a fast query suddenly slows down. Check with `PREPARE` + `EXPLAIN EXECUTE`; fix with `plan_cache_mode = force_custom_plan` for the affected role.
::::

## 4. Working with AI

**Give the AI:** reading long plans and naming the costliest node after multiplying by `loops`; writing index migrations; querying `pg_stat_statements`.

**Check in AI-written code:**

- [ ] Conclusions come from `EXPLAIN (ANALYZE, BUFFERS)` on realistic data, not a 100-row table.
- [ ] `actual time` was multiplied by `loops` before calling a node slow.
- [ ] No `EXPLAIN ANALYZE` on writes outside `BEGIN ... ROLLBACK`.
- [ ] Large import jobs end with `ANALYZE table_name`.

## 5. Exercises

### Exercise 1: Read a plan

```text
Nested Loop (actual time=5.0..49.0 rows=17 loops=3)
  -> Parallel Seq Scan on bookings b (actual time=4.9..48.5 rows=12 loops=3)
       Filter: (book_date >= '2017-03-01 10:00' AND book_date < '2017-03-01 10:10')
       Rows Removed by Filter: 700000
  -> Index Scan using tickets_book_ref_idx on tickets t (actual time=0.031..0.032 rows=1 loops=37)
```

The AI says "the Index Scan on tickets runs 37 times, so it's the culprit". Is that right? What do you fix?

::::deep[Solution to Exercise 1]
Wrong. The `Index Scan on tickets` totals about 0.032 × 37 ≈ **1.2 ms**: fine. The culprit is the `Parallel Seq Scan on bookings`: each process discards 700,000 rows to find ~12, about 48.5 ms.

Fix: an index on `bookings(book_date)`. The `bookings` side becomes an Index Scan of a few pages for ~37 rows, parallelism is no longer needed, and the total drops below 1 ms.
::::

### Exercise 2: Slow after an import

No deploy, only last night's 3-million-row import. The top query's `mean_exec_time` went from 3 ms to 1,800 ms. The plan shows `rows=1` estimated, `rows=48000` actual. The AI suggests `SET enable_nestloop = off` for the whole database. What do you do?

::::deep[Solution to Exercise 2]
Suspect stale statistics: check the table's `pg_stat_user_tables.last_autoanalyze`, dated before the import. Run `ANALYZE tickets` now (seconds, doesn't block writes) and recheck the plan.

Don't force plans database-wide: it changes every other query's plan and hides the problem. Root fix: add `ANALYZE` at the end of the import job; if the skew comes from the data (a `'0000 000000'` placeholder for passengers without documents), turn the placeholder into `NULL`.
::::

## Summary

- The planner chooses by estimated rows; stale statistics give bad plans.
- `EXPLAIN (ANALYZE, BUFFERS)` really runs; wrap writes in `BEGIN ... ROLLBACK`.
- Multiply `actual time` by `loops`; `rows` off by more than 10× is the main clue.
- Slow after an import: `ANALYZE` first, don't force plans.
- Optimize the queries with the largest total time in `pg_stat_statements`.

Read more: [PostgreSQL index lab](/en/posts/explain-analyze-postgres-thuc-hanh).

## Useful phrases for interviews

- "Before adding anything, I'd run EXPLAIN with ANALYZE and BUFFERS on production-sized data."
- "I read the plan inside out, starting from the deepest node, and I multiply the actual time by the number of loops."
- "The estimate says one row but the actual count is fifty thousand, so the statistics are the first thing I'd look at."
- "A sequential scan isn't necessarily bad; for most of the table it's the cheapest way to read it."
- "It says index-only scan, but the heap fetches are high, which tells me the visibility map is out of date."
- "I'd rank queries by total execution time in pg_stat_statements, not by the slowest single call."
- "Forcing a plan would stop the bleeding, but I'd rather fix the estimate or the data so it doesn't come back."
- "Remember that EXPLAIN ANALYZE actually runs the statement, so for a DELETE I wrap it in a transaction and roll back."
