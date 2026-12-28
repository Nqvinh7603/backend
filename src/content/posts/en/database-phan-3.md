---
title: "Databases: indexes, EXPLAIN, N+1, pagination and soft delete"
description: "The \"my orders\" screen goes from 3 ms to 1.8 seconds in a year. We go from the SQL log to EXPLAIN, put the columns of an index in the right order, take functions off columns, change how pages are fetched, and pay the price of soft delete."
date: 2026-11-17
area: database
level: senior
access: pro
kind: concept
series: backend-fundamentals
tags: [b-tree-index, composite-index, covering-index, explain, keyset-pagination, soft-delete]
---

> **Databases** series: [1. Tables and basic SQL](/en/posts/database) · [2. ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by) · [3. Normalization](/en/posts/database-phan-2) · [4. Library exercise](/en/posts/database-bai-tap-thu-vien) · **5. Indexes and query performance** · [6. Transactions and locking](/en/posts/transaction-isolation-locking)

:::summary
When a screen is slow, count its SQL statements first, then look at each one with `EXPLAIN ANALYZE`. A multi-column index only helps a query that uses it from the first column on, so columns compared for equality go first and the sort column goes last. For deep pages, remember the last row of the previous page instead of using `OFFSET`; on a soft-deleted table, uniqueness should only count the rows that are still alive.
:::

::::sheet
### An index is a B+tree
An index is a pre-sorted structure that finds rows in **O(log n)** instead of reading the whole table. A **B+tree** is only 3–4 levels deep, and its leaves are linked, so range scans are cheap.

| InnoDB | Leaf holds |
| --- | --- |
| Clustered index (PK) | The whole row |
| Secondary index | Indexed columns + PK value |

### Designing a composite index
An index on `(customer_id, status, created_at)` is sorted like a phone book and works only by **leftmost prefix**. Equality columns first, sort or range columns **last**.

- `WHERE customer_id = ? AND status = ? ORDER BY created_at`: no sort
- `WHERE status = ?`: unusable, first column missing
- Covering index: no trip back to the table, `Using index`
- Low-cardinality columns like `status`: optimizer often skips them

### Keep conditions sargable
Wrapping a column in a function or an implicit cast makes the **index useless**. Compare the bare column with a half-open range.

```sql
-- type: ALL, scans 50,170 rows
WHERE DATE(created_at) = '2026-01-10'
-- type: range, reads 1,440 rows
WHERE created_at >= '2026-01-10'
  AND created_at <  '2026-01-11'
```

### Reading EXPLAIN and fixing N+1
`EXPLAIN` only estimates; **`EXPLAIN ANALYZE`** really runs. **N+1** is one query for N rows, then lazy loading fires N more.

```mermaid
flowchart TD
  A["Slow query from slow log"] --> B["EXPLAIN ANALYZE"]
  B --> C{"rows far from actual?"}
  C -->|yes| D["ANALYZE TABLE to refresh statistics"]
  C -->|no| E["Fix sargability, column order, covering"]
  E --> F["Measure on production-size data"]
```

### Pagination and soft delete
OFFSET reads and discards N rows, so deep pages get slower; **keyset** reads rows after a cursor and every page is equally fast. Soft delete keeps history at a cost.

| | OFFSET | Keyset |
| --- | --- | --- |
| Deep pages | Slower and slower | Steady |
| Jump to any page | Yes | Prev/next only |
| Data changes | Duplicates or gaps | Stable |

### Remember
- InnoDB PKs should be short and increasing.
- PostgreSQL does not index foreign key columns for you.
- Fix N+1: JOIN FETCH, entity graph, batch fetching, DTOs.
- Soft delete: every query must filter `deleted_at IS NULL`.
### Interview points
- Composite index column order? → Equality first, sort or range last.
- OFFSET or keyset? → OFFSET for page numbers; keyset for feeds, APIs.
- How to spot N+1? → SQL logs, Hibernate statistics, query-count tests.
### Common mistakes
- UUID v4 as InnoDB PK: long, random, causes page splits.
- Using `FetchType.EAGER` to "fix" N+1.
- Soft delete with a unique email: re-registering collides.
::::

::::lab
**Task:** Make `GET /accounts/{id}/transactions` fast (Phase 1, `wallet-service`) on 1 million `ledger_entry` rows: time it without an index, add a composite index, switch OFFSET to keyset.

**Write yourself:** the index migration, the keyset query in `LedgerEntryRepository`, the `cursor` parameter, the timing test · **Agent may help with:** the seed script, the median timer.

1. Have an agent seed 1 million ledger rows: account 1 owns 100 000 rows, account 1001 only 20 rows from January.
2. Drop V1's `(account_id, id DESC)` index, sort by `created_at DESC, id DESC`; time the first page of accounts 42 and 1001, look at `EXPLAIN (ANALYZE, BUFFERS)`.
3. Create the index `(account_id, created_at DESC, id DESC)` in a migration, time again.
4. Replace `before` with `?cursor=<createdAt>_<id>` filtering `(created_at, id) < (?, ?)`; check the page at row 90 000 equals `OFFSET 90000`.
5. Time both ways of fetching that deep page, compare the plans.

### What you should see
```text
seeded ledger_entry=1,000,040 rows in 43 s
page 1, account 42 (900 rows)    no index  47.10 ms | (account_id, created_at)   3.11 ms | (created_at, account_id)   2.29 ms
page 1, account 1001 (20 rows)   no index  35.78 ms | (account_id, created_at)   3.25 ms | (created_at, account_id)  32.79 ms
account 1, row 90000             OFFSET  91.60 ms | keyset   1.82 ms
no index:  Parallel Seq Scan on ledger_entry ... Rows Removed by Filter: 333044
OFFSET:    Sort ... (actual time=108.499..121.820 rows=90020 loops=1)  Sort Method: external merge  Disk: 4120kB
keyset:    Index Scan using ledger_entry_account_created ... Buffers: shared hit=5
```

### Break it
Swap the column order to `(created_at DESC, account_id)`: account 42 stays fast, but the rarely used account 1001 goes to 32.79 ms and reads 3835 buffers instead of 4. The reason: it walks almost the whole index from newest to oldest to collect 20 rows.

### Questions the agent asks you
- Why must `account_id` come before `created_at`?
- What goes wrong with a cursor of `created_at` alone, without `id`?
- What does keyset give up compared with OFFSET?
::::

At launch, the "my orders" screen opened in 3 ms. A year later it takes 1.8 seconds. Not a line of code changed, there is just more data. The same week, operations complains that page 2,000 of the order list takes 4 seconds, and a customer who deleted their account can't sign up again with the old email because it's "already taken".

The first reflex is to add an index. Hold on. Turn on the SQL log and open that screen once.

## 51 statements for one screen

One statement fetches 50 orders, then each order adds another to fetch its items. Hibernate only loads `order.getItems()` when someone touches it, and the loop that builds the JSON touches all 50. This is called N+1. No index can save you, because each statement is already fast.

If you need the items, use `JOIN FETCH`, or set `hibernate.default_batch_fetch_size` so the 50 statements become one `IN (...)`. If the screen shows only a name and a total, load just those columns into a DTO. Don't switch to `EAGER`; it only moves the problem to every other place that uses this entity. Write a test that counts the endpoint's SQL statements, so you find out as soon as somebody adds another loop. The details are in [the post on the persistence context](https://steelreed.com/en/posts/jpa-persistence-context-va-n-plus-1/).

## A phone book sorted by last name, then first name

What remains is the statement that fetches the 50 orders: filter by customer and status, newest first. An index is a sorted copy of a few columns, kept as a shallow tree; 3 to 4 levels are enough for millions of rows:

```mermaid
flowchart TB
  R["Root: [ 100 | 200 ]"] --> I1["Internal: [ 30 | 60 ]"]
  R --> I2["Internal: [ 130 | 160 ]"]
  I1 --> L1["Leaf: 1..29"]
  I1 --> L2["Leaf: 30..59"]
  L1 -. "next" .-> L2
```

An index on `(customer_id, status, created_at)` is sorted like a phone book: by customer, within each customer by status, then by date. Our query filters on exactly the first two columns, so the orders it wants sit next to each other, already in date order, and nothing has to be sorted. Leave out the first column and ask only for `status`, and it's like searching a phone book when you only know a first name. Leave out the middle one and only the `customer_id` part helps. That's why columns compared for equality go first and the sort or range column goes last.

In InnoDB the table itself is a tree like this, sorted by primary key, and every index carries a copy of the primary key. A UUID v4 is both long and random, so it bloats all of them. An increasing number is more compact.

Every index also adds work to each write, so don't create one for every column in advance. Once you have `(a, b)`, an index on `(a)` is redundant.

## There is an index, and it still reads everything

```sql
-- Sargable: compare the bare column with a half-open range
SELECT * FROM orders
WHERE created_at >= '2026-01-10' AND created_at < '2026-01-11';  -- type: range, rows: 1440
-- DATE(created_at) = '2026-01-10'                                 -- type: ALL, rows: 50170
```

Both ask for the same day. The second wraps the column in a function, and since the index is sorted by `created_at` and knows nothing about the result of `DATE`, all 50,170 rows have to be read. Comparing a text column with a number does the same, because the database silently converts every row.

The notes on the right come from `EXPLAIN`. On MySQL, look at `type` first (`ALL` reads the whole table), then `key_len` to see how many columns of the index were used, then `Extra` for `Using filesort`. `EXPLAIN` only estimates; `EXPLAIN ANALYZE` really runs the query. If the two are far apart, run `ANALYZE TABLE` to refresh the statistics. And measure on a table of production size, because with 10 rows everything is fast.

## Page 2,000

`OFFSET 40000` doesn't jump to row 40,000. The database reads all 40,000 rows, throws them away, and takes the next 20. Remember the last row of the previous page instead:

```sql
-- Keyset: flat speed on every page, needs an index on (created_at, id)
SELECT id, total, created_at FROM orders
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

`id` is there because two orders can share the same moment. On PostgreSQL this goes straight to the right place. On MySQL check `EXPLAIN`, because the optimizer doesn't always use the full index when comparing pairs; the MySQL manual suggests writing it out as `created_at < ? OR (created_at = ? AND id < ?)`. What you lose is jumping to an arbitrary page, so a small admin list can keep `OFFSET`.

## Deleted, but the email is still there

When a customer deletes their account, the system only writes `deleted_at`. The old row is still there, and `UNIQUE(email)` still counts it. To make the constraint look only at living accounts:

```sql
-- Soft delete that still forbids two active accounts with one email (MySQL)
ALTER TABLE account
  ADD active_email VARCHAR(255) AS (CASE WHEN deleted_at IS NULL THEN email END) STORED,
  ADD UNIQUE (active_email);
-- PostgreSQL: CREATE UNIQUE INDEX ON account (email) WHERE deleted_at IS NULL;
```

Soft delete also makes every query remember `deleted_at IS NULL`; with Hibernate, `@SQLRestriction` remembers it for you. I only use it when somebody really needs to restore things. Data that the law says must be deleted has to be deleted for real.

## Exercises

### Exercise 1: Is an index on status enough

This query is slow, and `EXPLAIN` shows `type: ALL` and `Using where; Using filesort`. The AI suggests an index on `status`. Do you approve?

```sql
SELECT id, total, created_at FROM orders
WHERE status = 'PAID' ORDER BY created_at DESC LIMIT 50;
```

::::deep[Solution 1]
It isn't enough. An index on `(status)` finds the `PAID` orders, but they aren't in date order, so the database still has to fetch and sort all of them to know which 50 are the newest.

Use `(status, created_at)`: jump to `PAID`, read backwards from the newest date, stop at 50 rows. `Using filesort` disappears from `EXPLAIN` and `Backward index scan` shows up. Add `total` at the end of the index and you don't have to go back to the table for it either; that's called a covering index. I would only do that if this query runs very often.
::::

### Exercise 2: Caching all 2,000 pages

`GET /orders?page=2000&size=20` takes 4 seconds. The AI suggests caching each page. What do you suggest, and what about clients that use the old API?

::::deep[Solution 2]
Deep pages are rarely opened twice, and every new order shifts each page by one row, so the cache would almost never be hit.

Add a new API, `GET /orders?size=20&cursor=...`. The cursor is the `created_at` and `id` of the last row, encoded so that clients don't make up their own. The server decodes it, runs the keyset query above, and returns `items` with a `next_cursor`, which is null when there is nothing left.

Keep the old API for a while with a limit on the page number, because some people do need a "go to page 7" button, and a cursor can't do that.
::::

## Useful phrases for interviews

- "Let me look at the execution plan first; I'd rather measure than guess which index is missing."
- "This predicate isn't sargable because the column is wrapped in a function, so I'd rewrite it as a half-open range."
- "I'd put the equality columns first in the composite index and the sort column last, so the database can skip the filesort."
- "In InnoDB the primary key is the clustered index, which is why I want it short and monotonically increasing."
- "OFFSET pagination degrades linearly with page depth, so for an infinite feed I'd switch to keyset pagination."
- "N+1 usually comes from lazy loading inside a loop; I'd fix it with a fetch join or batch fetching and add a test that counts queries."
- "Soft delete is useful, but it has real costs: every query needs the filter and unique constraints need a partial index."
- "Before adding an index, I'd check whether the optimizer's row estimates are anywhere near the actual numbers."
- "A random UUID primary key scatters inserts across the clustered index, so I'd use a time-ordered id instead."
