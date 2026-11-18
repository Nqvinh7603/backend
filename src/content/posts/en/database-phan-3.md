---
title: "Databases: indexes, EXPLAIN, N+1, pagination and soft delete"
description: "Why a correct SQL query can still be slow: B+trees, clustered and composite indexes, covering indexes, sargability, reading EXPLAIN, the N+1 problem, keyset pagination and the real cost of soft delete."
date: 2026-11-17
area: database
level: senior
kind: concept
series: backend-fundamentals
tags: [b-tree-index, composite-index, covering-index, explain, keyset-pagination, soft-delete]
---

> **Databases** series: [1. Tables and basic SQL](/en/posts/database) · [2. ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by) · [3. Normalization](/en/posts/database-phan-2) · [4. Library exercise](/en/posts/database-bai-tap-thu-vien) · **5. Indexes and query performance** · [6. Transactions and locking](/en/posts/transaction-isolation-locking)

The earlier posts answered "what to store, where, and how to query it". This one answers the next question: **why can a correct query still be slow, and how do you fix it?** It covers indexes (B+trees, clustered vs secondary, composite, covering, selectivity, sargability), reading `EXPLAIN`, the N+1 problem with ORMs, OFFSET vs keyset pagination, and soft delete. The course doesn't go deep here, but these topics are almost guaranteed to come up in a senior backend interview and in production incidents.

Read first: [joins and GROUP BY](/en/posts/database-erd-join-group-by), so the syntax is familiar. Staying correct under concurrent requests (transactions, isolation levels, locking, MVCC) has its own post: [Transactions, isolation levels and locking](/en/posts/transaction-isolation-locking).

Dialect: MySQL 8 with InnoDB. The `EXPLAIN` output below is real, from MySQL 8.4 on an `orders` table with 50,000 rows. Where PostgreSQL behaves differently in a way that matters, I say so.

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

This section covers the basics. For the internals (B-trees vs B+trees, clustered tables vs heaps, choosing a primary key, index bloat and rebuilds) read [Inside an index](/en/posts/index-ben-trong-b-tree-clustered-heap); for index types other than the B-tree (GIN, GiST, bitmap, LSM trees) see [Index types beyond the B-tree](/en/posts/cac-loai-index-gin-gist-lsm-bitmap).

### 1.1. What happens without one?

To find customer 42's orders without an index, the database has to read **every row** (a full table scan): O(n). An index is an auxiliary data structure, kept sorted by one or more columns, that finds rows in O(log n). Think of the index at the back of a book.

### 1.2. B+trees: the structure underneath

Most indexes in MySQL (InnoDB) and PostgreSQL are **B+trees**:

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

- Each node is a **page** (16 KB by default in InnoDB) holding hundreds of keys. Because the fan-out is so high, the tree is only **3–4 levels deep** even with hundreds of millions of rows. Finding a row costs 3–4 page reads, and the upper levels are usually already in the buffer pool (RAM).
- **Only the leaves hold data** (or pointers), and the leaves are **linked together in a list**. So a range scan (`BETWEEN`, `>`, `ORDER BY`) just finds the starting point and walks the leaves sequentially.
- Why not a hash? Hashes are faster for equality but can't do ranges or ordering. Why not a binary tree? It would be far too tall, and each level is a disk read.

### 1.3. Clustered vs secondary indexes in InnoDB

| | Clustered index (PK) | Secondary index |
| --- | --- | --- |
| What the leaves hold | **The entire row** | The indexed columns **+ the PK value** |
| How many | Exactly one per table | Many |
| Consequence | Rows are physically ordered by PK | After finding a match in a secondary index, you look up the clustered index by PK to fetch the other columns |

That second step is called a **lookup back to the table** (a bookmark lookup). Finding 10,000 rows through a secondary index means 10,000 random jumps into the clustered index. That's why the optimizer sometimes ignores an index and just scans the whole table.

Design consequences:

:::pitfall[A UUID v4 primary key slows InnoDB down]{level=senior}
In InnoDB, rows are physically ordered by the PK (the clustered index) and every secondary index stores a copy of the PK.

- The PK should be **short** (every secondary index stores a copy) and **increasing** (inserts go to the end of the tree, no page splits). That's why a UUID v4 PK hurts InnoDB performance.
- PostgreSQL is different: a table is an unordered **heap**, and every index (including the PK) points to a physical location (TID). There's no permanent clustered index; `CLUSTER` reorders the table once.
:::

### 1.4. Composite indexes and the leftmost prefix rule

The index `(customer_id, status, created_at)` is sorted like a phone book: by `customer_id` first, then by `status` within the same customer, then by `created_at`. So:

| Query | Can it use the index? |
| --- | --- |
| `WHERE customer_id = ?` | Yes (1-column prefix) |
| `WHERE customer_id = ? AND status = ?` | Yes (2-column prefix) |
| `WHERE customer_id = ? AND status = ? ORDER BY created_at` | Yes, **with no sort** |
| `WHERE customer_id = ? AND created_at > ?` | Only the `customer_id` part (skipping `status` breaks the chain) |
| `WHERE status = ?` | No (missing the first column) |

Checking with `EXPLAIN`:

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

`key_len: 8` means only the 8 bytes of `customer_id` (BIGINT) are used for the lookup; `created_at` is only filtered afterwards. The first query has `key_len: 74` = 8 (BIGINT) + 66 (`VARCHAR(16)` in utf8mb4: 16×4 + 2 length bytes), so it uses both columns.

**Column order when designing a composite index:**

1. Columns compared with **equality** (`=`, `IN`) first.
2. The column used for **sorting** or a **range** (`>`, `BETWEEN`) last. After a range column, the columns behind it can no longer be used for seeking.
3. Among equality columns, the more selective one often goes first, but what matters more is that **the index serves as many queries as possible** through its leftmost prefixes.

Since MySQL 8.0.13 there's **index skip scan**, which can sometimes use an index without its first column if that column has very few distinct values. Don't design around it.

### 1.5. Covering indexes

If every column the query needs is in the index, the database **never has to go back to the table**. `EXPLAIN` shows `Using index`. In the first example, `id, status, created_at` are all in the index (`id` is the PK, which every InnoDB secondary index carries), so it's a covering index.

PostgreSQL calls this an **index-only scan** and has `INCLUDE` to add non-searchable payload columns: `CREATE INDEX ... ON orders (customer_id) INCLUDE (total)`. Postgres index-only scans also depend on the visibility map, so on a table that isn't vacuumed often it still has to visit the heap.

### 1.6. Selectivity: when an index doesn't help

**Selectivity** = distinct values / total rows. `email` is close to 1 (very selective); `status` with 4 values across 50,000 rows is close to 0.

```sql
EXPLAIN SELECT * FROM orders WHERE status = 'PAID';
```

```text
type: ALL   key: NULL   rows: 50170   filtered: 10.00   Extra: Using where
```

No index starts with `status`.

:::pitfall[The optimizer often ignores an index on a low-cardinality column]{level=mid}
For a low-cardinality column like `status` (4 values in an `orders` table of 50,000 rows), even with an index on `(status)`, fetching 25% of the table through a secondary index (12,500 random lookups) is usually slower than one sequential scan, and the optimizer will choose the full scan. An index on a low-cardinality column only pays off when:

- the value you're looking for is rare (e.g. `status = 'FAILED'` at 0.1%), or
- it's the leading column of a composite index that also serves the sort, or
- (Postgres) you use a **partial index**: `CREATE INDEX ... ON orders (created_at) WHERE status = 'FAILED'`.
:::

The optimizer relies on **statistics**. Stale stats (after a big data load) lead to bad plans. Refresh them with `ANALYZE TABLE` (MySQL) or `ANALYZE` (Postgres). MySQL 8 also has histograms: `ANALYZE TABLE orders UPDATE HISTOGRAM ON status`.

### 1.7. Sargability: don't wrap the column in a function

```sql
-- Can NOT use the index on created_at
EXPLAIN SELECT * FROM orders WHERE DATE(created_at) = '2026-01-10';
-- type: ALL, rows: 50170

-- Can use the index: compare the bare column against a half-open range
EXPLAIN SELECT * FROM orders
WHERE created_at >= '2026-01-10' AND created_at < '2026-01-11';
-- type: range, key: idx_orders_created, rows: 1440
```

:::pitfall[Wrapping a column in a function or an implicit cast stops the index from being used]{level=mid}
A predicate is **sargable** (Search ARGument ABLE) when the database can use an index to seek on it. For example, `WHERE DATE(created_at) = '2026-01-10'` scans the whole table, while `created_at >= '2026-01-10' AND created_at < '2026-01-11'` uses the index. Things that break sargability:

- a function on the column: `DATE(col)`, `LOWER(col)`, `col + 1 = 5`;
- `LIKE '%abc'` (leading wildcard);
- **implicit type conversion**: comparing a `VARCHAR` column to a number (`WHERE phone = 0901...`) makes MySQL convert every row to a number;
- `OR` across two different columns (sometimes rescued by an index merge, but don't count on it).

If you really need to filter on an expression: MySQL 8.0.13+ supports **functional indexes**, `CREATE INDEX idx ON t ((LOWER(email)))`. Postgres has equivalent expression indexes.
:::

Timestamp columns have one more trap in PostgreSQL: `WHERE created_at::date = '2024-06-10'` is not sargable and also computes "June 10" in the session's `TimeZone`, so the app (on UTC) and a developer's laptop (on Vietnam time) get different answers. How to write it as a half-open range with an explicit offset is in [Storing dates and times in PostgreSQL, MySQL and JSON](/en/posts/luu-ngay-gio-trong-database-va-json).

### 1.8. What indexes cost

Indexes aren't free:

- **Slower writes:** every `INSERT` updates every index; every `UPDATE` of an indexed column updates that index.
- **Memory:** indexes compete with data for the buffer pool.
- **Redundant indexes:** `(a)` is redundant if you already have `(a, b)`.

:::til[MySQL 8 invisible indexes let you remove an index safely]{level=senior}
To remove an index safely in production, MySQL 8 has **invisible indexes**: `ALTER TABLE orders ALTER INDEX idx_x INVISIBLE`. The optimizer ignores it but it's still maintained; if a query regresses you flip it back instantly with no rebuild. `sys.schema_unused_indexes` (MySQL) and `pg_stat_user_indexes` (Postgres) help find indexes nobody uses.
:::

:::pitfall[PostgreSQL does not index foreign keys automatically (MySQL InnoDB does)]{level=mid}
Declaring `FOREIGN KEY (customer_id) REFERENCES customers(id)` only creates a constraint. MySQL InnoDB requires an index on the foreign-key column and creates one if it's missing, but PostgreSQL does **not**: the only automatic index is on the referenced side (the primary key of `customers`). Without an index on `orders.customer_id` in PostgreSQL, "orders of one customer" is a full table scan, and every time you delete a `customers` row or change its key, the database has to scan `orders` to check the constraint (holding locks while it does). When you move a schema from MySQL to PostgreSQL, add a `CREATE INDEX` yourself for every FK column you join or delete by.
:::

To practise picking indexes from a list of queries on a real schema, [Designing an airline booking database](/en/posts/thiet-ke-database-dat-ve-may-bay) has an index table for each main query (searching flights by route and date, the seat map, counting free seats with a partial index) and an exercise on indexing the booking schema.

## 2. Reading EXPLAIN

The key columns in MySQL's `EXPLAIN`:

| Column | Meaning |
| --- | --- |
| `type` | Access method, best to worst: `const` (PK/unique lookup on a constant) → `eq_ref` (join on PK/unique) → `ref` (non-unique index lookup) → `range` → `index` (full index scan) → `ALL` (full table scan) |
| `key` | The index actually used (`possible_keys` are just candidates) |
| `key_len` | Bytes of the index used; tells you how many columns of a composite index are in play |
| `rows` | **Estimated** rows to read |
| `filtered` | Estimated % of rows left after the conditions |
| `Extra` | `Using index` (covering), `Using where`, `Using index condition` (ICP), `Using filesort` (needs a sort), `Using temporary` (temp table, usually from GROUP BY/DISTINCT) |

`EXPLAIN` is only an **estimate**. `EXPLAIN ANALYZE` (MySQL 8.0.18+) actually runs the query and prints real timings and row counts per step. PostgreSQL uses `EXPLAIN (ANALYZE, BUFFERS)`. Careful: `EXPLAIN ANALYZE` on an `UPDATE`/`DELETE` really executes it, so wrap it in a transaction and roll back.

My usual routine for a slow query:

1. Get the real query and real parameters from the slow query log or APM (don't guess).
2. `EXPLAIN ANALYZE` to see which step is most expensive and whether estimated `rows` are far off the actual numbers.
3. If they're far off, refresh statistics before adding indexes.
4. Check sargability, index column order, and whether a covering index is possible.
5. Measure again on production-sized data. An index that's "fast" on 1,000 rows proves nothing.

This post reads MySQL's `EXPLAIN`. For PostgreSQL, [How SQL runs and how to read a PostgreSQL execution plan](/en/posts/sql-chay-the-nao-va-execution-plan) explains what the planner bases its choice on, the scan types and how to read each node of `EXPLAIN (ANALYZE, BUFFERS)`, while [a PostgreSQL index lab on an airline dataset](/en/posts/explain-analyze-postgres-thuc-hanh) runs each step for real (B-tree, hash, `LIKE` and `pg_trgm`, composite column order, `INCLUDE`) and compares the plans before and after each index.

## 3. The N+1 problem

```java
// Load 100 orders
List<Order> orders = orderRepository.findTop100ByStatus(Status.PAID);   // 1 query
for (Order o : orders) {
    // customer is LAZY -> every iteration fires another query
    System.out.println(o.getCustomer().getName());                    // +100 queries
}
```

That's **1 + N** queries. Each takes 1 ms, but add network round-trips and 101 queries become 100+ ms, and the connection is held from the pool for longer. The ORM hides all this, so it slips into production easily.

**Detecting it:** log SQL in dev (`spring.jpa.show-sql`, or better, `datasource-proxy`/p6spy to see parameters too), enable Hibernate statistics (`hibernate.generate_statistics`), or write tests that assert the query count for important endpoints.

**Fixing it:**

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

Traps when fixing N+1:

- `JOIN FETCH` on a **collection** combined with pagination: Hibernate can't apply `LIMIT` in SQL (the join multiplies rows), so it loads everything and paginates in memory, with warning `HHH90003004` (Hibernate 6). The right way: page the ids first, then fetch by that id list, or use batch fetching.
- Fetching two `List` collections (bags) at once throws `MultipleBagFetchException`. Even if you dodge it with `Set`, you still get a Cartesian product. Split it into several queries.
- Setting `FetchType.EAGER` to "fix" N+1 is the wrong direction: N+1 still happens with JPQL queries, it just happens every time. Default every association to `LAZY` and fetch deliberately per use case.

## 4. Pagination: OFFSET vs keyset

### 4.1. OFFSET gets slower with every page

```sql
SELECT * FROM orders ORDER BY id LIMIT 20 OFFSET 40000;
```

```text
-> Limit/Offset: 20/40000 row(s)
    -> Index scan on orders using PRIMARY  (rows=40020)
```

To return 20 rows, the database **reads and throws away 40,000 rows**. The deeper the page, the slower it gets, linearly in the offset. On top of that, if rows are inserted or deleted between two requests, users see **duplicated or skipped** rows as they page.

### 4.2. Keyset (cursor) pagination

Instead of "skip N rows", say "give me the rows **after** the last row of the previous page":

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

With an index on `(created_at, id)`, the database jumps straight to the cursor position and reads exactly 20 rows, so **page 1 and page 10,000 are equally fast**.

:::til[MySQL doesn't use a range scan for the row value comparison `(a, b) < (?, ?)`]{level=senior}
One detail I verified while doing keyset pagination on `(created_at, id)`: PostgreSQL lets you write this compactly with a **row value comparison**, `WHERE (created_at, id) < (:c, :i)`, and uses the index well. On MySQL 8.4, the same syntax gives `type: index` with `possible_keys: NULL` in `EXPLAIN`: MySQL doesn't turn it into a range scan; it walks the index and filters row by row. The first page is still fast thanks to `LIMIT`, but the deeper the cursor, the more rows it filters. The expanded `OR` form, `created_at < :c OR (created_at = :c AND id < :i)`, gives `type: range`. On MySQL, use the expanded form.
:::

:::tradeoff[OFFSET vs keyset pagination]{level=senior}
OFFSET skips N rows (reading and discarding them); keyset fetches the rows **after** the last row of the previous page using an indexed sort key.

| | OFFSET | Keyset |
| --- | --- | --- |
| Deep-page performance | Degrades, O(offset) | Constant |
| Jump to an arbitrary page | Yes | No (next/previous only) |
| Stable while data changes | Can duplicate/skip | Stable |
| Requirements | A deterministic `ORDER BY` | A **unique** sort key (add `id` as tie-breaker) and a matching index |
| Best for | Small admin tables that need page numbers | Feeds, infinite scroll, public APIs, large exports |
:::

The cursor is usually encoded (base64 of `created_at|id`) into an opaque `next_cursor` string for the client, so clients don't depend on internal details.

If you're stuck with OFFSET, the **deferred join** trick reduces the cost: paginate over a covering index to get just the ids, then join back for the full columns of those 20 rows.

```sql
SELECT o.*
FROM orders o
JOIN (SELECT id FROM orders ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 40000) page
  ON page.id = o.id
ORDER BY o.created_at DESC, o.id DESC;
```

A deferred join still skips 40,000 entries; it just skips them in a compact index instead of full rows. [Advanced REST API design](/en/posts/thiet-ke-rest-api-nang-cao) measures the trick on PostgreSQL and finds a condition: it relies on an index-only scan, so it is only fast once the visibility map has been VACUUMed (right after a bulk load, the deferred join was slower than a plain OFFSET). That post also covers cursor pagination at the API level: cursors clients can't tamper with, and a whitelist of sort fields.

And `SELECT COUNT(*)` for "total pages" also has to scan all matching data, because InnoDB doesn't keep an exact row count (thanks to MVCC). On big tables, consider dropping the total page count or showing an estimate.

## 5. Soft delete

Instead of `DELETE`, set `deleted_at = NOW()` and filter `WHERE deleted_at IS NULL` everywhere.

**Benefits:** you can recover from accidental deletes; you keep history and an audit trail; FKs from historical data don't break (old orders can still point at a discontinued product).

**Costs, which are often underestimated:**

1. **Every query has to remember the filter.** Miss one and "deleted" data comes back. Hibernate has `@SQLRestriction("deleted_at is null")` (Hibernate 6.3+, replacing the deprecated `@Where`) and `@SQLDelete` to turn a delete into an update. Hibernate 6.4 added a `@SoftDelete` annotation. But native queries, reports and BI tools still have to filter by hand.

:::pitfall[Soft delete breaks unique constraints when a user signs up again with the same email]{level=mid}
With soft delete (`deleted_at`), a user deletes the account `a@x.com`, signs up again, and hits a duplicate email. In MySQL, fix it with a generated column (tested):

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

3. **Tables and indexes bloat** with dead data. Indexes should account for `deleted_at` or be partial; otherwise queries still wade through deleted rows.
4. **Legal:** GDPR and similar laws (in Vietnam, the 2025 Personal Data Protection Law, and Decree 13/2023 before it) can require **actually deleting** personal data. Soft delete doesn't satisfy that.
5. **Cascades:** when you soft delete a customer, what happens to their orders and addresses? `ON DELETE` no longer helps, so you have to write that logic yourself.

:::tradeoff[Soft delete vs archive table, audit log or business states]{level=senior}
Soft delete (`deleted_at`) lets you restore data and keep history, but every query must remember the filter, unique constraints break, tables bloat, and it doesn't satisfy a legal requirement to really delete personal data.

**Alternatives:** move deleted rows into an **archive table** (the main table stays lean and uniqueness stays correct); record an **audit log/event** for every change and then hard delete; or use meaningful **business states** (`status = 'CANCELLED'`, `'DEACTIVATED'`) instead of a generic "deleted" flag. My rule: soft delete data users may want to restore in the short term, and always have a job that hard deletes or archives after N days.
:::

## Exercises

The course has no exercises for this part. These are my own, to practise the ideas above.

### Exercise 1: Index for a "my orders" screen

**Task:** an API returns a customer's 10 most recent orders for a given status: `WHERE customer_id = ? AND status = ? ORDER BY created_at DESC LIMIT 10`. Design an index that avoids sorting, and avoids going back to the table if only `id, status, created_at` are needed.

**Solution:** `(customer_id, status, created_at)`. The two equality columns first, the sort column last. `EXPLAIN` gives `type: ref`, `Extra: Backward index scan; Using index`: no `Using filesort` (the index is already sorted, it just reads backwards) and `Using index` (covering, because `id` is the PK and is already in the secondary index). If you also need `total`, either accept 10 lookups (cheap) or append `total` to the index (trading index size for coverage).

### Exercise 2: Fix a non-sargable query

**Task:** a report runs `WHERE YEAR(created_at) = 2026 AND MONTH(created_at) = 3` and always does a full scan. Rewrite it.

**Solution:**

```sql
WHERE created_at >= '2026-03-01' AND created_at < '2026-04-01'
```

The half-open range `[start of month, start of next month)` is correct at any timestamp precision (including fractional seconds), unlike `BETWEEN '2026-03-01' AND '2026-03-31 23:59:59'`, which can miss rows in the last second.

### Exercise 3: Move a paginated API to keyset

**Task:** `GET /orders?page=2000&size=20` is slow. Switch to cursors.

**Solution:** the new API is `GET /orders?size=20&cursor=<opaque>`. The server decodes the cursor into `(created_at, id)`, runs the keyset query from section 4.2, and returns `items` plus a `next_cursor` (encoded from the last row), or `null` at the end. It needs an index on `(created_at, id)`. Keep the old API around for a while for existing clients (deprecate it gradually), since keyset can't "jump to page 2000".

### Exercise 4: Unique email with soft delete

**Task:** the user table uses soft delete, and someone who deletes their account and signs up again with the same email gets a duplicate error. Fix it while still guaranteeing no two *active* accounts share an email.

**Solution:** the `active_email` generated column plus a unique key (section 5). I ran it: soft-deleting `a@x.com` and inserting `a@x.com` again succeeds, leaving two rows with only one active. On Postgres, use a partial unique index.

### Exercise 5: Read an EXPLAIN with `Using filesort`

**Task:** an admin screen runs `SELECT id, total, created_at FROM orders WHERE status = 'PAID' ORDER BY created_at DESC LIMIT 50`, and `EXPLAIN` shows `type: ALL`, `Extra: Using where; Using filesort`. Explain each part and propose a fix.

**Solution:** `type: ALL` means a full table scan, because no index starts with `status`. `Using filesort` means that after filtering, the database has to sort every `PAID` row by `created_at` itself before taking the first 50, so the `LIMIT` does nothing to reduce the scan. Fix it with an index on `(status, created_at)`: the equality column first, the sort column last. The database then jumps straight to the `status = 'PAID'` slice of the index, reads it backwards by `created_at`, and stops after 50 rows (`Backward index scan`, no more filesort). Each row still needs a lookup back to the table for `total`; to drop that step too, use `(status, created_at, total)`. Note the selectivity angle: `status` has few distinct values, but the index still pays off here because it serves the **sort + LIMIT**, not the filter. Finally, measure again with `EXPLAIN ANALYZE` on production-sized data.

## Interview questions

### Junior

:::interview[What is an index and why does it make queries faster?]{level=junior}
An auxiliary data structure (usually a B+tree) kept sorted by some columns, so lookups take O(log n) instead of a full O(n) scan. The trade-off is slower writes and extra storage.
:::

:::interview[What's the N+1 problem?]{level=junior}
One query loads N parent records, then each record triggers another query for related data (usually via ORM lazy loading): 1 + N queries in total. Fix it with JOIN FETCH, an entity graph, batch fetching or a DTO projection.
:::

:::interview[When should you **not** add an index?]{level=junior}
When the table is tiny (a full scan is cheap anyway), when the column has low selectivity and doesn't serve a sort, when the table is write-heavy and queries on that column are rare, or when the new index is a prefix of an existing one (`(a)` is redundant next to `(a, b)`). Every index slows down `INSERT`/`UPDATE` and takes space in the buffer pool.
:::

### Mid

:::interview[Which queries can a composite index (a, b, c) serve?]{level=mid}
Those using a leftmost prefix: `a`, `a,b`, `a,b,c`, plus ordering by the next column when the previous ones are equality matches. It doesn't help `b` or `c` on their own. After a range condition on `b`, `c` can no longer be used for seeking.
:::

:::interview[What's a covering index, and how do you spot one in EXPLAIN?]{level=mid}
An index that contains every column the query needs, so the database never visits the table. MySQL shows `Using index` in Extra; Postgres shows `Index Only Scan`. In InnoDB the PK is always in secondary indexes, so it counts as covered.
:::

:::interview[Why is a large OFFSET slow, and what do you use instead?]{level=mid}
The database reads and discards `offset` rows before returning anything, so the cost grows linearly with page depth. Use keyset pagination: `WHERE (sort_key, id) < (last_sort_key, last_id) ORDER BY sort_key DESC, id DESC LIMIT n` with a matching index. On MySQL, expand it into the OR form to get a range scan.
:::

:::interview[An API suddenly got slow. How do you investigate the SQL?]{level=mid}
Get the real query and parameters from the slow query log or APM. Run `EXPLAIN ANALYZE` to find the most expensive step and compare estimated `rows` with actual rows; if they're far apart, refresh statistics first. Then check `type` (any `ALL`?), `key`/`key_len` (how many index columns are used), `Extra` (`Using filesort`, `Using temporary`), sargability, and the column order of the composite index. After the fix, measure again on production-sized data.
:::

### Senior

:::interview[Why is a UUID v4 primary key bad for InnoDB, and what would you use instead?]{level=senior}
InnoDB stores rows physically ordered by the PK. A random UUID v4 makes every insert land somewhere random in the tree, causing page splits, half-empty pages and a much larger set of "hot" pages the buffer pool must hold. The 16-byte key (36 bytes if stored as text) is also copied into every secondary index. Options: a `BIGINT AUTO_INCREMENT` internal PK plus a unique UUID column for external use, or a time-ordered id such as UUIDv7/ULID stored as `BINARY(16)`. MySQL's `UUID_TO_BIN(uuid, 1)` swaps the time parts of a UUID v1 so it becomes increasing.
:::

:::interview[Are you in favour of soft delete?]{level=senior}
It depends on the data. Yes for data that may need restoring or must keep historical references, but you have to handle: automatic filtering (`@SQLRestriction`/`@SoftDelete`), uniqueness among active rows (partial index or generated column), indexes that account for `deleted_at`, an archive/hard-delete job after N days, and legal requirements to erase personal data. Often a meaningful business state (`CANCELLED`) or an archive table plus an audit log beats a generic `deleted` flag.
:::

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

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
