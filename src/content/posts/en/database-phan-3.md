---
title: "Databases: indexes, EXPLAIN, N+1, pagination and soft delete"
description: "Why a correct SQL query can still be slow: B+trees, clustered and composite indexes, covering indexes, sargability, reading EXPLAIN, N+1, keyset pagination and the real cost of soft delete."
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
```mermaid
flowchart TB
  R["Root: [ 100 | 200 ]"] --> I1["Internal: [ 30 | 60 ]"]
  R --> I2["Internal: [ 130 | 160 ]"]
  I1 --> L1["Leaf: 1..29"]
  I1 --> L2["Leaf: 30..59"]
  L1 -. "next" .-> L2
```

- An index is a 3–4 level B+tree with linked leaves: equality lookups and range scans are cheap; in exchange every write updates the index.
- Composite indexes: equality columns first, sort/range last, used by leftmost prefix.
- Wrapping a column in a function or an implicit cast (`DATE(col)`) makes the index useless; measure with `EXPLAIN ANALYZE`.
- N+1: one query for the list plus N for children; fix with JOIN FETCH, batch fetching, DTO projections.
- OFFSET slows with page depth, keyset stays flat; soft delete forces a filter on every query and breaks uniqueness.

**Read on if:** your SQL is correct but slow, or you're about to review indexes, pagination or JPA entities an AI wrote.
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

## 1. The problem

The "my orders" screen took 3 ms at launch and 1.8 seconds a year later. The log shows 51 SQL statements per page view; page 2,000 of the admin list takes 4 seconds; a customer who deletes their account and signs up again with the same email gets a duplicate error.

## 2. Key idea

An index keeps data sorted by its columns, finding rows in O(log n) instead of reading them all. In InnoDB the primary key is the **clustered index** (leaves hold the whole row); secondary indexes hold the column values plus the PK, so the PK should be **short and increasing** (UUID v4 fails both). An index on `(customer_id, status, created_at)` is sorted like a phone book: it only works by **leftmost prefix**.

| Query | Uses index `(customer_id, status, created_at)`? |
| --- | --- |
| `WHERE customer_id = ? AND status = ? ORDER BY created_at` | Yes, **no sort needed** |
| `WHERE customer_id = ? AND created_at > ?` | Only the `customer_id` part |
| `WHERE status = ?` | No (missing the first column) |
| `WHERE DATE(created_at) = ?` (index on `created_at`) | No: the column is wrapped in a function |

| Technique | Use when | Don't use when |
| --- | --- | --- |
| Covering index | a hot query needs only a few columns | you'd have to stuff large columns into the index |
| OFFSET | small page counts, "jump to page 5" | deep pages on big tables |
| Keyset (cursor) | infinite scroll, APIs, deep pages | you need to jump to arbitrary pages |
| Soft delete (`deleted_at`) | you need restore or history | the law requires real deletion |

## 3. In SQL

```sql
-- Sargable: compare the bare column with a half-open range
SELECT * FROM orders
WHERE created_at >= '2026-01-10' AND created_at < '2026-01-11';  -- type: range, rows: 1440
-- DATE(created_at) = '2026-01-10'                                 -- type: ALL, rows: 50170

-- Keyset: flat speed on every page, needs an index on (created_at, id)
SELECT id, total, created_at FROM orders
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;

-- Soft delete that still forbids two active accounts with one email (MySQL)
ALTER TABLE account
  ADD active_email VARCHAR(255) AS (CASE WHEN deleted_at IS NULL THEN email END) STORED,
  ADD UNIQUE (active_email);
-- PostgreSQL: CREATE UNIQUE INDEX ON account (email) WHERE deleted_at IS NULL;
```

`EXPLAIN` only estimates; `EXPLAIN ANALYZE` runs the query. Look at `type` (`ALL` is a full scan), `key`/`key_len` (how many index columns are used), `Extra` (`Using filesort`, `Using index`). PostgreSQL doesn't index foreign key columns automatically.

::::deep[N+1 in JPA and the cost of indexes]
- **N+1**: loading 50 orders and touching lazy `order.getItems()` is 1 + 50 statements. Fix: `JOIN FETCH` (one collection per query), `@EntityGraph`, `hibernate.default_batch_fetch_size` (batched into `IN (...)`), or DTO projections with just the needed columns. Turn on SQL logging or count queries in tests to catch it.
- **Cost of indexes**: every `INSERT` updates every index; `(a)` is redundant when `(a, b)` exists. Low-cardinality columns (`status`) rarely deserve their own index, unless it serves sort + `LIMIT`.
- **Soft delete**: every query must remember `deleted_at IS NULL` (Hibernate's `@SQLRestriction` helps), and indexes should be partial or include `deleted_at`.
::::

## 4. Working with AI

**Hand to AI:** proposing indexes from a list of hot queries, reading long `EXPLAIN` output, generating 1 million test rows, a test counting an endpoint's queries.

**Check yourself in AI-written code:**

- [ ] Composite indexes put equality columns first, sort/range last.
- [ ] No `WHERE` column is wrapped in a function or implicitly cast.
- [ ] `EXPLAIN ANALYZE` was run on production-sized data, not a 10-row table.
- [ ] List endpoints have a query-count test (no N+1).
- [ ] Deep-pagination APIs use keyset; uniqueness on soft-deleted tables applies only to active rows.

## 5. Exercises

### Exercise 1: Read an EXPLAIN with `Using filesort`

`SELECT id, total, created_at FROM orders WHERE status = 'PAID' ORDER BY created_at DESC LIMIT 50` shows `type: ALL`, `Extra: Using where; Using filesort`. The AI suggests "add an index on `status`". Is that enough? Fix it.

::::deep[Solution 1]
- `type: ALL`: no index starts with `status`. `Using filesort`: the DB sorts every `PAID` row before taking 50, so `LIMIT` doesn't shorten the scan.
- An index on `(status)` alone filters but still sorts. Use `(status, created_at)`: the DB jumps to `PAID`, reads backward by `created_at` and stops after 50 rows (`Backward index scan`, no filesort).
- To also skip the table lookup for `total`: `(status, created_at, total)`.
::::

### Exercise 2: Move a paginated API to keyset

`GET /orders?page=2000&size=20` takes 4 seconds. The AI suggests caching every page. What do you propose, and what do you keep for old clients?

::::deep[Solution 2]
- OFFSET 40,000 makes the DB read and discard 40,000 rows; caching doesn't help because deep pages rarely repeat and the data keeps changing.
- New API: `GET /orders?size=20&cursor=<opaque>`. The server decodes the cursor into `(created_at, id)`, runs the keyset query from section 3, and returns `items` and `next_cursor` (null at the end). It needs an index on `(created_at, id)`.
- Keep the old API for a while and deprecate it, since keyset can't "jump to page 2,000".
::::

## Summary

- B+tree indexes: composites by leftmost prefix, equality first, sort/range last.
- InnoDB PKs short and increasing; secondary indexes contain the PK.
- Don't wrap columns in functions; measure with `EXPLAIN ANALYZE` on real data.
- N+1: JOIN FETCH, batch fetching, DTO projections; count queries in tests.
- Deep pages use keyset; soft delete needs uniqueness for active rows only.

Further reading: [Transactions, isolation levels and locking](/en/posts/transaction-isolation-locking).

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
