---
title: "Databases: indexes, EXPLAIN, N+1, pagination and soft delete"
description: "Why a correct SQL query can still be slow: B+trees, clustered and composite indexes, covering indexes, sargability, reading EXPLAIN, N+1, keyset pagination and the real cost of soft delete."
date: 2026-11-17
area: database
level: senior
kind: concept
series: backend-fundamentals
tags: [b-tree-index, composite-index, covering-index, explain, keyset-pagination, soft-delete]
---

> **Databases** series: [1. Tables and basic SQL](/en/posts/database) · [2. ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by) · [3. Normalization](/en/posts/database-phan-2) · [4. Library exercise](/en/posts/database-bai-tap-thu-vien) · **5. Indexes and query performance** · [6. Transactions and locking](/en/posts/transaction-isolation-locking)

This post answers **why a correct query can still be slow, and how to fix it**. Read [joins and GROUP BY](/en/posts/database-erd-join-group-by) first; staying correct under concurrent requests is covered in [Transactions, isolation levels and locking](/en/posts/transaction-isolation-locking).

:::summary
- An index is a 3–4 level B+tree with linked leaves: equality lookups and range scans are both cheap.
- InnoDB: the PK is the clustered index (leaves hold the row); secondary indexes carry the PK, so keep it short and increasing.
- Composite index: equality columns first, sort/range last, used by leftmost prefix.
- A function or implicit cast on the column (`DATE(col)`) makes the index useless.
- Measure with `EXPLAIN ANALYZE` (really runs; `EXPLAIN` only estimates) on production-sized data.
- N+1: fix with JOIN FETCH, entity graph, batch fetching, DTO projection.
- OFFSET slows down page by page, keyset stays fast; soft delete makes every query filter and breaks uniqueness.

**Picture it:** an index is the index at the back of a book: with it you flip straight to the page, without it you read every page. But every new page means updating the index too.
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

Dialect: MySQL 8 with InnoDB; the `EXPLAIN` output is real, from MySQL 8.4 on an `orders` table with 50,000 rows. PostgreSQL differences are noted.

```sql
CREATE TABLE orders (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT        NOT NULL,
  status      VARCHAR(16)   NOT NULL,   -- NEW / PAID / SHIPPED / CANCELLED
  total       DECIMAL(12,2) NOT NULL,
  created_at  DATETIME      NOT NULL,
  KEY idx_orders_created (created_at, id),
  KEY idx_orders_cust_status_created (customer_id, status, created_at)
);
```

## 1. Indexes

**Key idea:** an index only helps when its column order matches the query and the column isn't wrapped in a function; the price is slower writes.

### 1.1. Without an index

Finding customer 42's orders means reading **every row** (a full table scan): O(n). An index stays sorted and finds rows in O(log n).

### 1.2. B+trees: the structure underneath

Most indexes in InnoDB and PostgreSQL are **B+trees**: **3–4 levels deep**, **only the leaves hold data**, and the leaves are linked, so range scans are cheap.

```mermaid
flowchart TB
  R["Root: [ 100 | 200 ]"] --> I1["Internal: [ 30 | 60 ]"]
  R --> I2["Internal: [ 130 | 160 ]"]
  R --> I3["Internal: [ 230 | 260 ]"]
  I1 --> L1["Leaf: 1..29"]
  I1 --> L2["Leaf: 30..59"]
  I1 --> L3["Leaf: 60..99"]
  L1 -. "next" .-> L2
  L2 -. "next" .-> L3
```

::::deep[Why a B+tree is shallow, and why not a hash or a binary tree]
- Each node is a **page** (16 KB by default in InnoDB) holding hundreds of keys. Thanks to the high fan-out (children per node), the tree is only 3–4 levels deep even with hundreds of millions of rows; the upper levels usually sit in the buffer pool (the database's RAM cache).
- The leaves hold data (or pointers) and are **linked in a list**: a range scan (`BETWEEN`, `>`, `ORDER BY`) finds the starting point and walks the leaves sequentially.
- A hash is faster for equality but can't do ranges or ordering. A binary tree is far too tall, one disk read per level.
- Going deeper: [Inside an index](/en/posts/index-ben-trong-b-tree-clustered-heap) (B-trees vs B+trees, clustered tables vs heaps, choosing a primary key, bloat, rebuilds).
::::

### 1.3. Clustered vs secondary indexes in InnoDB

| | Clustered index (PK) | Secondary index |
| --- | --- | --- |
| What the leaves hold | **The entire row** | The indexed columns **+ the PK value** |
| How many | Exactly one per table | Many |
| Consequence | Rows physically ordered by PK | Must look up the clustered index by PK |

That's a **lookup back to the table**: 10,000 rows mean 10,000 random jumps, so the optimizer sometimes scans the whole table instead.

:::pitfall[A UUID v4 primary key slows InnoDB down]{level=senior}
The PK should be **short** (every secondary index stores a copy) and **increasing** (no page splits). A UUID v4 breaks both.
:::

::::deep[Bookmark lookups, page splits and PostgreSQL heaps]
- The lookup by PK is also called a bookmark lookup.
- Increasing means inserts go to the end of the tree; a page split is splitting a full page in two.
- PostgreSQL is different: a table is an unordered **heap**, and every index (including the PK) points to a physical location (TID). There's no permanent clustered index; `CLUSTER` reorders the table once.
::::

### 1.4. Composite indexes and the leftmost prefix rule

The index `(customer_id, status, created_at)` is sorted like a phone book: by `customer_id`, then `status`, then `created_at`.

| Query | Can it use the index? |
| --- | --- |
| `WHERE customer_id = ?` | Yes (1-column prefix) |
| `WHERE customer_id = ? AND status = ?` | Yes (2-column prefix) |
| `WHERE customer_id = ? AND status = ? ORDER BY created_at` | Yes, **with no sort** |
| `WHERE customer_id = ? AND created_at > ?` | Only the `customer_id` part (skipping `status` breaks the chain) |
| `WHERE status = ?` | No (missing the first column) |

**Column order:** **equality** columns (`=`, `IN`) first, the **sort** or **range** column (`>`, `BETWEEN`) last. After a range column, the columns behind it can no longer be used for seeking.

::::deep[Checking with EXPLAIN: key_len tells you how many columns are used]
```sql
EXPLAIN SELECT id, status, created_at FROM orders
WHERE customer_id = 42 AND status = 'PAID'
ORDER BY created_at DESC LIMIT 10;
```

```text
type: ref   key: idx_orders_cust_status_created   key_len: 74   ref: const,const
rows: 1     Extra: Backward index scan; Using index
```

```sql
EXPLAIN SELECT * FROM orders WHERE customer_id = 42 AND created_at > '2026-01-10';
```

```text
type: ref   key: idx_orders_cust_status_created   key_len: 8   ref: const
rows: 25    filtered: 50.00   Extra: Using index condition
```

- `key_len: 8` = only the 8 bytes of `customer_id` (BIGINT) are used for the lookup; `created_at` is only filtered afterwards.
- `key_len: 74` = 8 (BIGINT) + 66 (`VARCHAR(16)` in utf8mb4: 16×4 + 2 length bytes), so both columns are used.
- Among equality columns, the more selective one often goes first, but what matters more is that **the index serves as many queries as possible** through its leftmost prefixes.
- Since MySQL 8.0.13 there's **index skip scan**: it can sometimes use an index without its first column if that column has very few distinct values. Don't design around it.
::::

### 1.5. Covering indexes

If every column the query needs is in the index, the database **never goes back to the table**; `EXPLAIN` shows `Using index`. The `SELECT id, status, created_at` above is covering because `id` is the PK, which every secondary index carries.

::::deep[PostgreSQL index-only scans]
PostgreSQL calls this an **index-only scan** and has `INCLUDE` for non-searchable payload columns: `CREATE INDEX ... ON orders (customer_id) INCLUDE (total)`. It also depends on the visibility map (a map of pages whose rows are visible to everyone), so a table that isn't vacuumed often still has to visit the heap.
::::

### 1.6. Selectivity: when an index doesn't help

**Selectivity** = distinct values / total rows: `email` is close to 1, `status` (4 values) close to 0. The optimizer usually ignores an index on a low-cardinality column.

```sql
EXPLAIN SELECT * FROM orders WHERE status = 'PAID';
```

```text
type: ALL   key: NULL   rows: 50170   filtered: 10.00   Extra: Using where
```

::::deep[When a low-cardinality index is still worth it, and statistics]
Above: no index starts with `status`, so it's a full table scan. Even with an index on `(status)`, fetching 25% of the table (12,500 random lookups) is usually slower than a sequential scan, so the optimizer picks the full scan. It's only worth indexing when:

- the value you're looking for is rare (e.g. `status = 'FAILED'` at 0.1%), or
- it's the leading column of a composite index that also serves the sort, or
- (Postgres) you use a **partial index**: `CREATE INDEX ... ON orders (created_at) WHERE status = 'FAILED'`.

The optimizer relies on **statistics** (how the data is distributed); stale stats (after a big data load) lead to bad plans. Refresh them with `ANALYZE TABLE` (MySQL) or `ANALYZE` (Postgres); MySQL 8 also has histograms: `ANALYZE TABLE orders UPDATE HISTOGRAM ON status`.
::::

### 1.7. Sargability: don't wrap the column in a function

A predicate is **sargable** when the database can use an index to seek on it.

```sql
-- Can NOT use the index on created_at
EXPLAIN SELECT * FROM orders WHERE DATE(created_at) = '2026-01-10';
-- type: ALL, rows: 50170

-- Can use the index: compare the bare column against a half-open range
EXPLAIN SELECT * FROM orders
WHERE created_at >= '2026-01-10' AND created_at < '2026-01-11';
-- type: range, key: idx_orders_created, rows: 1440
```

| Breaks sargability | Example |
| --- | --- |
| A function on the column | `DATE(col)`, `LOWER(col)`, `col + 1 = 5` |
| Leading wildcard | `LIKE '%abc'` |
| Implicit cast | A `VARCHAR` column vs a number: `WHERE phone = 0901...` |
| `OR` across two columns | Sometimes rescued by an index merge, don't count on it |

::::deep[Functional indexes, and filtering by date in PostgreSQL]
- Sargable stands for Search ARGument ABLE. An implicit cast makes MySQL convert every row to a number.
- If you really need to filter on an expression, use a **functional index** (MySQL 8.0.13+): `CREATE INDEX idx ON t ((LOWER(email)))`. Postgres has equivalent expression indexes.
- PostgreSQL: `WHERE created_at::date = '2024-06-10'` is not sargable and also computes "June 10" in the session's `TimeZone`. The app (on UTC) and a developer's laptop (on Vietnam time) get different answers. How to write it as a half-open range with an explicit offset is in [Storing dates and times in PostgreSQL, MySQL and JSON](/en/posts/luu-ngay-gio-trong-database-va-json).
::::

### 1.8. What indexes cost

| Cost | Why |
| --- | --- |
| Slower writes | Every `INSERT` updates every index; an `UPDATE` of an indexed column updates that index |
| Memory | Competes with data for the buffer pool |
| Redundant indexes | `(a)` is redundant if you have `(a, b)` |

:::pitfall[PostgreSQL does not index foreign keys automatically (MySQL InnoDB does)]{level=mid}
Without one, deleting a `customers` row scans `orders`. Add a `CREATE INDEX` yourself for every FK column you join or delete by.
:::

::::deep[Invisible indexes, finding unused ones, foreign key details]
- MySQL 8 invisible indexes let you remove an index safely: `ALTER TABLE orders ALTER INDEX idx_x INVISIBLE`. The optimizer ignores the index but it's still maintained; if a query regresses, flip it back instantly with no rebuild.
- Find indexes nobody uses with `sys.schema_unused_indexes` (MySQL) or `pg_stat_user_indexes` (Postgres).
- In PostgreSQL, "orders of one customer" is also a full table scan.
- `FOREIGN KEY (customer_id) REFERENCES customers(id)` only creates a constraint. InnoDB requires an index on the FK column and creates one if it's missing; PostgreSQL does not: only the referenced side (the PK of `customers`) has an index. Checking the constraint on delete or key change also holds locks. When moving a schema from MySQL, remember to add these indexes.
- To practise picking indexes on a real schema, use [Designing an airline booking database](/en/posts/thiet-ke-database-dat-ve-may-bay): an index table for each main query (flights by route and date, the seat map, counting free seats with a partial index) and an exercise.
::::

## 2. Reading EXPLAIN

**Key idea:** look at `type`, `key`/`key_len` and `Extra`; `EXPLAIN` only estimates, for real numbers use `EXPLAIN ANALYZE`.

| Column | Meaning |
| --- | --- |
| `type` | Best to worst: `const` → `eq_ref` → `ref` → `range` → `index` → `ALL` (full table scan) |
| `key` | The index actually used (`possible_keys` are just candidates) |
| `key_len` | Bytes of the index used: how many columns of a composite index |
| `rows` / `filtered` | **Estimated** rows to read / % left |
| `Extra` | `Using index` (covering), `Using filesort` (extra sort), `Using temporary` |

| Step for a slow query | What to do |
| --- | --- |
| 1 | Get the real query and parameters from the slow query log or APM |
| 2 | `EXPLAIN ANALYZE`: which step costs most, are `rows` far off? |
| 3 | If far off, refresh statistics before adding indexes |
| 4 | Check sargability, column order, covering |
| 5 | Measure again on production-sized data |

::::deep[Each type and Extra value, and EXPLAIN ANALYZE]
- `const`: PK/unique lookup on a constant; `eq_ref`: join on PK/unique; `ref`: non-unique index lookup; `index`: full index scan.
- `Using where`; `Using index condition` (ICP, filtering on the index itself); `Using temporary` usually comes from GROUP BY/DISTINCT.
- `EXPLAIN ANALYZE` (MySQL 8.0.18+) actually runs the query and prints real timings and row counts per step; PostgreSQL uses `EXPLAIN (ANALYZE, BUFFERS)`. On an `UPDATE`/`DELETE` it really executes, so wrap it in a transaction and roll back.
- Don't guess the slow query; "fast" on 1,000 rows proves nothing.
- [How SQL runs and how to read a PostgreSQL execution plan](/en/posts/sql-chay-the-nao-va-execution-plan): what the planner bases its choice on, the scan types and each node of `EXPLAIN (ANALYZE, BUFFERS)`.
- [A PostgreSQL index lab on an airline dataset](/en/posts/explain-analyze-postgres-thuc-hanh): runs each step for real (B-tree, hash, `LIKE` and `pg_trgm`, composite column order, `INCLUDE`) and compares the plans before and after each index.
::::

## 3. The N+1 problem

**Key idea:** 1 query loads N records, then lazy loading fires 1 more query per record; fix it by loading related data deliberately.

```java
// Load 100 orders
List<Order> orders = orderRepository.findTop100ByStatus(Status.PAID);   // 1 query
for (Order o : orders) {
    // customer is LAZY -> every iteration fires another query
    System.out.println(o.getCustomer().getName());                    // +100 queries
}
```

Each query takes 1 ms, but with round-trips 101 queries become 100+ ms. Detect it with `datasource-proxy`/p6spy, `hibernate.generate_statistics`, or tests that count queries.

```java
// 1. JOIN FETCH: a single query
@Query("select o from Order o join fetch o.customer where o.status = :status")
List<Order> findPaidWithCustomer(@Param("status") Status status);

// 2. Entity graph: declarative instead of JPQL
@EntityGraph(attributePaths = "customer")
List<Order> findTop100ByStatus(Status status);

// 3. DTO projection: fetch only the columns you need, no entities (Java record)
public record OrderView(Long id, BigDecimal total, String customerName) {}

@Query("""
       select new com.example.OrderView(o.id, o.total, c.name)
       from Order o join o.customer c
       where o.status = :status
       """)
List<OrderView> findViews(@Param("status") Status status);
```

```properties
# 4. Batch fetching: turns N lazy queries into ceil(N/50) queries using WHERE id IN (...)
spring.jpa.properties.hibernate.default_batch_fetch_size=50
```

Don't use `FetchType.EAGER` to "fix" N+1: keep every association `LAZY` and fetch per use case.

::::deep[Traps when fixing N+1: paging a collection, MultipleBagFetchException, EAGER]
- 101 queries also hold the connection longer. The ORM hides N+1, so it slips into production easily. `spring.jpa.show-sql` logs SQL too, but `datasource-proxy`/p6spy also shows parameters.
- `JOIN FETCH` on a **collection** combined with pagination: Hibernate can't apply `LIMIT` in SQL (the join multiplies rows), so it loads everything and paginates in memory, with warning `HHH90003004` (Hibernate 6). The right way: page the ids first, then fetch by that id list, or use batch fetching.
- Fetching two `List` collections (bags) at once throws `MultipleBagFetchException`. Dodging it with `Set` still gives you a Cartesian product. Split it into several queries.
- `FetchType.EAGER` is the wrong direction because N+1 still happens with JPQL queries; it just happens every time.
::::

## 4. Pagination: OFFSET vs keyset

**Key idea:** OFFSET reads and throws away N rows; keyset fetches the rows **after** a cursor on an indexed key, so every page is fast.

### 4.1. OFFSET gets slower with every page

```sql
SELECT * FROM orders ORDER BY id LIMIT 20 OFFSET 40000;
```

```text
-> Limit/Offset: 20/40000 row(s)
    -> Index scan on orders using PRIMARY  (rows=40020)
```

Returning 20 rows **reads and throws away 40,000 rows**; if data changes between two requests, users see **duplicated or skipped** rows.

### 4.2. Keyset (cursor) pagination

```sql
-- First page
SELECT id, created_at, total FROM orders
ORDER BY created_at DESC, id DESC
LIMIT 20;

-- Next page: pass the (created_at, id) of the last row of the previous page
SELECT id, created_at, total FROM orders
WHERE created_at < :last_created_at
   OR (created_at = :last_created_at AND id < :last_id)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

With an index on `(created_at, id)`, **page 1 and page 10,000 are equally fast**. The client gets the cursor as an opaque `next_cursor` string.

:::tradeoff[OFFSET vs keyset pagination]{level=senior}
| | OFFSET | Keyset |
| --- | --- | --- |
| Deep-page performance | Degrades, O(offset) | Constant |
| Jump to an arbitrary page | Yes | No (next/previous only) |
| Stable while data changes | Can duplicate/skip | Stable |
| Requirements | A deterministic `ORDER BY` | A **unique** sort key (add `id` as tie-breaker) and a matching index |
| Best for | Small admin tables that need page numbers | Feeds, infinite scroll, public APIs, large exports |
:::

::::deep[MySQL and row value comparison, cursors, Spring Data]
- The database jumps straight to the cursor position and reads exactly 20 rows; OFFSET's cost is linear in the offset.
- **MySQL doesn't use a range scan for the row value comparison `(a, b) < (?, ?)`.** PostgreSQL lets you write `WHERE (created_at, id) < (:c, :i)` and uses the index well. MySQL 8.4 with the same syntax gives `type: index`, `possible_keys: NULL`: it walks the index and filters row by row, so the deeper the cursor, the slower (the first page is still fast thanks to `LIMIT`). The expanded form `created_at < :c OR (created_at = :c AND id < :i)` gives `type: range`; on MySQL, write it that way.
- It's a bookmark: you open the book where you stopped instead of counting pages from the start.
- The cursor is usually base64 of `created_at|id`, so clients don't depend on internal details.
- Spring Data JPA: OFFSET is `Pageable` + `Page` (with an extra `COUNT(*)`), while `Slice` fetches `size + 1` rows to skip the count: see [the pagination and dynamic filters post](/en/posts/phan-trang-va-loc-dong-jpa-specification).
::::

::::deep[If you're stuck with OFFSET: deferred join, and the cost of COUNT(*)]
The **deferred join** trick: paginate over a covering index to get just the ids, then join back for the full columns of those 20 rows.

```sql
SELECT o.*
FROM orders o
JOIN (SELECT id FROM orders ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 40000) page
  ON page.id = o.id
ORDER BY o.created_at DESC, o.id DESC;
```

The database still skips 40,000 entries; it just skips them in a compact index instead of full rows. [Advanced REST API design](/en/posts/thiet-ke-rest-api-nang-cao) measures the trick on PostgreSQL. The trick relies on an index-only scan, so it is only fast once the visibility map has been VACUUMed (right after a bulk load, the deferred join was slower than a plain OFFSET). That post also covers cursor pagination at the API level: cursors clients can't tamper with, and a whitelist of sort fields.

`SELECT COUNT(*)` for "total pages" also has to scan all matching data, because InnoDB doesn't keep an exact row count due to MVCC (each transaction may see a different count). On big tables, consider dropping the total page count or showing an estimate.
::::

## 5. Soft delete

**Key idea:** set `deleted_at = NOW()` instead of `DELETE`; you can restore data, but the cost is often underestimated.

| Cost | Consequence |
| --- | --- |
| Every query must filter `WHERE deleted_at IS NULL` | Miss one and deleted data comes back |
| Uniqueness breaks | Signing up again with the same email fails |
| Tables and indexes bloat | Indexes should include `deleted_at` or be partial |
| Legal | You may be required to **actually delete** personal data |
| Cascades | `ON DELETE` no longer helps, you write that logic yourself |

:::pitfall[Soft delete breaks unique constraints when a user signs up again with the same email]{level=mid}
In MySQL, fix it with a generated column (tested):

```sql
CREATE TABLE account_user (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  email        VARCHAR(255) NOT NULL,
  deleted_at   DATETIME NULL,
  active_email VARCHAR(255) AS (CASE WHEN deleted_at IS NULL THEN email END) STORED,
  UNIQUE KEY uq_user_active_email (active_email)
);
```

Postgres: `CREATE UNIQUE INDEX ON account_user (email) WHERE deleted_at IS NULL`.
:::

::::deep[Benefits, Hibernate support, legal and the alternatives]
- A user deletes the account `a@x.com`, signs up again, and hits a duplicate email.
- **Benefits:** recover from accidental deletes; keep history and an audit trail; FKs from historical data don't break (old orders still point at a discontinued product).
- **Hibernate:** `@SQLRestriction("deleted_at is null")` (6.3+, replacing the deprecated `@Where`), `@SQLDelete` to turn a `delete` into an `update`, and `@SoftDelete` since 6.4. Native queries, reports and BI tools still filter by hand.
- **Legal:** GDPR or Vietnam's 2025 Personal Data Protection Law (Decree 13/2023 before it).
- **Cascades:** soft delete a customer, and what happens to their orders and addresses?
- **Alternatives:** an archive table (move deleted rows elsewhere; the main table stays lean and uniqueness stays correct); an audit log/event for every change, then hard delete; meaningful business states (`status = 'CANCELLED'`, `'DEACTIVATED'`) instead of a generic "deleted" flag.
- My rule: soft delete data users may want to restore in the short term, with a job that hard deletes or archives after N days.
::::

## Exercises

### Exercise 1: Index for a "my orders" screen

**Task:** `WHERE customer_id = ? AND status = ? ORDER BY created_at DESC LIMIT 10`; which index avoids sorting, and avoids going back to the table if only `id, status, created_at` are needed?

::::deep[Solution to Exercise 1]
`(customer_id, status, created_at)`: the two equality columns first, the sort column last. `EXPLAIN` gives `type: ref`, `Extra: Backward index scan; Using index`:

- no `Using filesort`: the index is already sorted, it just reads backwards;
- `Using index`: covering, because `id` is the PK and is already in the secondary index.

If you also need `total`: either accept 10 lookups (cheap) or append `total` to the index (trading index size for coverage).
::::

### Exercise 2: Fix a non-sargable query

**Task:** a report runs `WHERE YEAR(created_at) = 2026 AND MONTH(created_at) = 3` and always does a full scan. Rewrite it.

::::deep[Solution to Exercise 2]
```sql
WHERE created_at >= '2026-03-01' AND created_at < '2026-04-01'
```

The half-open range `[start of month, start of next month)` is correct at any timestamp precision (including fractional seconds), unlike `BETWEEN '2026-03-01' AND '2026-03-31 23:59:59'`, which can miss rows in the last second.
::::

### Exercise 3: Move a paginated API to keyset

**Task:** `GET /orders?page=2000&size=20` is slow. Switch to cursors.

::::deep[Solution to Exercise 3]
- New API: `GET /orders?size=20&cursor=<opaque>`.
- The server decodes the cursor into `(created_at, id)`, runs the keyset query from section 4.2, and returns `items` plus a `next_cursor` (encoded from the last row), or `null` at the end.
- It needs an index on `(created_at, id)`.
- Keep the old API around for a while for existing clients (deprecate it gradually), since keyset can't "jump to page 2000".
::::

### Exercise 4: Unique email with soft delete

**Task:** deleting an account and signing up again with the same email fails with a duplicate. Fix it while still forbidding two *active* accounts with the same email.

::::deep[Solution to Exercise 4]
The `active_email` generated column plus a unique key (section 5). I ran it: soft-deleting `a@x.com` and inserting `a@x.com` again succeeds, leaving two rows with only one active. On Postgres, use a partial unique index.
::::

### Exercise 5: Read an EXPLAIN with `Using filesort`

**Task:** `SELECT id, total, created_at FROM orders WHERE status = 'PAID' ORDER BY created_at DESC LIMIT 50` shows `type: ALL`, `Extra: Using where; Using filesort`. Explain it and fix it.

::::deep[Solution to Exercise 5]
- `type: ALL`: a full table scan, because no index starts with `status`.
- `Using filesort`: after filtering, the database sorts every `PAID` row by `created_at` itself before taking the first 50, so the `LIMIT` does nothing to reduce the scan.
- Fix: an index on `(status, created_at)`, equality column first, sort column last. The database jumps to the `status = 'PAID'` slice, reads it backwards by `created_at` and stops after 50 rows (`Backward index scan`, no more filesort).
- Each row still needs a lookup back to the table for `total`; to drop that step, use `(status, created_at, total)`.
- On selectivity: `status` has few distinct values, but the index still pays off because it serves the **sort + LIMIT**, not the filter.
- Finally, measure again with `EXPLAIN ANALYZE` on production-sized data.
::::

## Remember

- [ ] Why an InnoDB PK should be short and increasing.
- [ ] Order composite index columns for a `WHERE ... ORDER BY`, check with `key_len`, `Extra`.
- [ ] Rewrite a non-sargable predicate as a half-open range.
- [ ] Run `EXPLAIN ANALYZE` on production-sized data before adding an index.
- [ ] The four N+1 fixes, and the trap of `JOIN FETCH` on a collection with pagination.
- [ ] When OFFSET, when keyset; what soft delete forces you to handle.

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
