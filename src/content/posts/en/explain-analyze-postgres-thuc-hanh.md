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
  Q["Query"] --> P{"What share of the table?"}
  P -->|"small"| I["Index: equality columns first, range last"]
  P -->|"large"| S["Seq Scan is right"]
  I --> B["Measure Buffers, not ms"]
```

- Measure indexes in pages (`Buffers`), not milliseconds; PostgreSQL 18 prints `Buffers` in `EXPLAIN ANALYZE` by default.
- A B-tree lookup of one row in 3.1 million: 4 pages instead of ~29,000; hash saves one page and only serves `=`.
- Fetching 94% of the table, Seq Scan is right; forcing the index reads 1.97 million pages, 9 times slower.
- Composite: **equality** columns first, **range/sort** last; "high cardinality first" is a wrong rule.
- PostgreSQL 18's **skip scan** rescues a leading column with few values, not a wrong column order.

**Read on if:** you're about to add an index for a slow query, or review a `CREATE INDEX` written by AI.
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

## 1. The problem

The "bookings today, price from 4 million" screen reads **1,370 index pages** even though both columns are indexed. Swap the two columns and the same query reads **33 pages**. Having an index doesn't mean having the right one.

## 2. Key idea

A B-tree is a list sorted by its composite key. It is fast only when the query narrows it to a small **contiguous slice**. Think of a phone book sorted by surname then first name: "Nguyen An" jumps to one page; "surnames A to M, first name An" means flipping through half the book.

Equality columns jump to a point; a range column reads a contiguous slice; columns **after** the range can only filter entry by entry. So the kind of condition decides column order, not cardinality.

| Tool | Use when | Don't use when |
| --- | --- | --- |
| Single-column B-tree | equality, range, `ORDER BY ... LIMIT` on a small share | fetching most of the table |
| Composite `(equality, range)` | several conditions together, one hot query | ordering columns by cardinality |
| `INCLUDE` (covering) | skip heap reads for a hot query | columns that change often (lose HOT updates) |
| Hash | equality only, long keys, measured | range, sort, unique |
| `pg_trgm` + GIN | `LIKE '%abc'`, substring search | you need relevance scoring |
| BRIN | time columns written in order | scattered data, single-row lookups |

An index without a query that needs it is waste: it only adds one more write to every `INSERT`.

### 2.1 What do the seven lab steps show?

Each step compares an unindexed copy with an indexed one on an airline dataset (`tickets`, 3.1 million rows). Guess first, then run.

| Step | Question | Result |
| --- | --- | --- |
| 1 | Look up one ticket with and without a B-tree | ~29,000 pages vs 4 |
| 2 | Hash or B-tree | `=`: 3 pages vs 4; `>=`: hash can't help |
| 3 | `LIKE 'abc%'`, `LIKE '%abc'` | non-`C` collation needs `text_pattern_ops`; suffixes need `pg_trgm` |
| 4 | 1 day, 1 month, 1 year | 94% of the table: Seq Scan is right, forcing the index is 9× slower |
| 5 | Composite column order | 33 pages vs 1,370 |
| 6 | `ORDER BY` with a range | a range on the first column still needs a Sort |
| 7 | Covering index with `INCLUDE` | Index Only Scan, 4 pages |

## 3. In PostgreSQL

Step 5, the one worth remembering. Run it on a copy so the real table is untouched.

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

PostgreSQL 17 and earlier: write `EXPLAIN (ANALYZE, BUFFERS)`. MySQL InnoDB follows the same column-order rule, has skip scan since 8.0.13, and has no bitmap scan.

::::deep[PostgreSQL 18 skip scan: when it helps, when it hurts]
Without a condition on the first column, PostgreSQL 18 can still use a B-tree by skipping through each value of that column. The `Index Searches` line in the plan counts how many times it descends from the root.

| Index | Query | Plan |
| --- | --- | --- |
| `(passenger_name, ticket_no)`, 8 leading values | `WHERE ticket_no = ?` | `Index Searches: 17`, 69 pages, 0.05 ms |
| `(total_amount, book_date)`, 5,667 leading values | `book_date` within one day | `Index Searches: 1958`, ~15,000 random page reads; 212–316 ms cold |

Few leading values: skip scan helps. Many leading values: thousands of tree descents, sometimes worse than the old Seq Scan. It does not replace an index in the right order.
::::

## 4. Working with AI

AI writes `CREATE INDEX` fast and often orders columns "high cardinality first". What you keep is the real query, the before/after plan, and the write cost.

**Hand to AI:** fake data of the same shape, `EXPLAIN ANALYZE` scripts for each variant, summarising a long plan into a table, listing indexes with `idx_scan = 0`.

**Check in AI-written code:**

- [ ] Every new index comes with the query it serves and a before/after plan.
- [ ] Column order: equality first, range or sort last.
- [ ] Compare `Buffers` (especially `read`), not just one run's milliseconds.
- [ ] Migrations use `CREATE INDEX CONCURRENTLY`, outside a transaction.
- [ ] No duplicate of an existing index: `(a)` is redundant next to `(a, b)`.

## 5. Exercises

### Exercise 1: Review an AI-proposed index

The AI explains: "`created_at` goes first because its cardinality is higher than `status` (3 values)". Find the bug, show how a plan proves it, fix it.

```sql
-- WHERE status = 'PAID' AND created_at >= now() - interval '1 day'
-- ORDER BY created_at DESC LIMIT 50
CREATE INDEX orders_created_status ON orders (created_at, status);
```

::::deep[Solution to Exercise 1]
`created_at` is a range, so `status` after it only filters: the index reads every order from the day in all three statuses and throws two thirds away.

Fix: `CREATE INDEX CONCURRENTLY orders_status_created ON orders (status, created_at DESC)`. Equality first, so for one `status` the index returns rows already in `created_at DESC` order: the plan is an Index Scan under `Limit`, no Sort, stopping after a few pages.

Proof: run `EXPLAIN ANALYZE` with each index on a copy of the table and compare the index node's `Buffers` and whether a `Sort` node appears.
::::

### Exercise 2: Read an incident after an upgrade

After upgrading PostgreSQL 17 to 18, a 2 a.m. report job slows from ~50 ms to 200–300 ms; rerun immediately, it takes 38 ms. The slow plan: `Bitmap Index Scan on bookings1_amount_date`, `Index Cond` only on `book_date`, `Index Searches: 1958`, `Buffers: shared hit=3904 read=11141`. Diagnose it, explain why the second run is fast, say what you do in 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** the query doesn't filter on `total_amount`, the index's first column. Version 17 couldn't use the index and did a sequential Seq Scan. Version 18 picks skip scan: nearly 2,000 tree descents, ~15,000 random page reads.
- **Why the rerun is fast:** every page is now in `shared_buffers` (`read` drops to 0). A nightly job always meets a cold cache, so measure the `read` part, not the second run.
- **15 minutes:** confirm on a replica; if you must fix it now, `SET enable_bitmapscan = off` in the job's session, not server-wide.
- **Root fix:** the right index for this query, `(book_date)` or `(book_date, total_amount)`, or move the report to a summary table. After the upgrade, re-`ANALYZE` tables with extended statistics.
::::

## Summary

- Measure with `Buffers`, not milliseconds.
- Default to B-tree; hash only for `=` and only after measuring.
- Fetching most of the table, Seq Scan is right.
- Composite: equality first, range and sort last.
- `Index Searches` tells you whether skip scan is helping or hurting.

Read more: [Part 3: Join algorithms and partitioning](/en/posts/join-algorithm-va-partition).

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
