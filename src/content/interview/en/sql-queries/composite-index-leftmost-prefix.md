---
title: "Which queries can a composite index (a, b, c) serve, and how should you order its columns?"
level: mid
access: free
order: 430
subtopic: indexes
tags: [index, composite-index]
posts: [explain-analyze-postgres-thuc-hanh, database-phan-3, index-ben-trong-b-tree-clustered-heap]
related: [how-database-index-works-btree, covering-index-and-scan-types, sql-top-n-per-group]
quiz:
  question: "There is an index on `(a, b, c)`. How does `WHERE a = 1 AND b > 10 AND c = 5` use it?"
  options:
    - "It seeks on `a`, `b` and `c`, since all three columns appear in `WHERE`"
    - "It seeks on `a` and the range on `b`; `c` is only a filter on the scanned entries"
    - "It cannot use the index, because there is a range condition on `b`"
    - "Only `a` is usable; `b` and `c` are filtered after reading the table"
  answer: 1
  why: "The index is sorted by `a`, then `b`, then `c`; inside the range `b > 10` entries are no longer ordered by `c`, so `c` is only a filter. A range condition does not make the index useless, it only stops the columns after it."
---

## Short answer

Index `(a, b, c)` is sorted by `a`, then `b`, then `c` (like a **phone book sorted by last name, then first name**), so it serves only the **leftmost prefix**: `a`, `a + b`, `a + b + c`. Column order: **equality `=` first**, range or `ORDER BY` column **last**.

```mermaid
flowchart TD
  Q["Real queries"] --> E["Equality columns<br/>go first"]
  E --> R["Range / ORDER BY column<br/>goes last"]
  R --> X["Columns after a range<br/>only filter"]
```

**3 points to say:**

1. The index works for the **leftmost prefix**; after a range column, the later columns **only filter**.
2. Filtering on `b` alone needs a **skip scan** (MySQL 8.0.13+, PostgreSQL 18+), worth it only when `a` has few values.
3. Design indexes **from real queries**: a column always present as `=` matters more than a highly selective one.

## 1. Which queries can index `(a, b, c)` serve?

| Query | Uses the index? |
|---|---|
| `a = 1` | Yes |
| `a = 1 AND b = 2` | Yes |
| `a = 1 AND c = 3` | Seeks on `a`; `c` is only a filter |
| `b = 2` | No direct seek (see section 3) |
| `a = 1 ORDER BY b` | Yes, and skips the Sort step |
| `a > 1 AND b = 2` | Seeks on `a`; `b` is only a filter |

## 2. Why must the range comparison go last?

After a range column (`>`, `<`, `BETWEEN`), the following columns are **no longer sorted contiguously**, so they can only filter, not seek.

```sql
-- Query
WHERE status = 'PAID' AND created_at > now() - interval '7 days'
ORDER BY created_at;

CREATE INDEX ON orders (status, created_at);   -- right: = first, range last
-- (created_at, status): status can only filter
```

## 3. What if you only filter on `b`?

There is no direct seek. A **skip scan** jumps through each value of `a` and seeks `b` inside it:

- Available in **MySQL 8.0.13+** and **PostgreSQL 18+**.
- Only worth it when `a` has **few distinct values**.
- PostgreSQL 17 and earlier just scan the whole index.

## 4. Should the most selective column always go first?

**Not necessarily.** That is only a secondary rule. What matters more is which column **always appears with `=`** in your queries. For example, `(tenant_id, created_at)` serves most queries of a multi-tenant system, even though `tenant_id` is not very selective.

## Follow-up questions

- **Can index `(a, b)` skip the Sort for `WHERE a BETWEEN x AND y ORDER BY b`?** No. Within each value of `a`, `b` is ordered, but across several `a` values it isn't. Only `a = const` skips the Sort; with a small `LIMIT`, an index on `(b)` that filters `a` can be faster.
- **What index does `ORDER BY a ASC, b DESC` need?** `(a, b DESC)`.
- **Can several single-column indexes replace it?** PostgreSQL can combine them with BitmapAnd, but that is worse than one good composite index.
- **Trap:** "The order of conditions in `WHERE` must match the index column order." The optimizer ignores the written order; it only cares which columns are present.

::::deep[Where to start choosing indexes]
List the queries with the highest **total time** (`pg_stat_statements` in PostgreSQL, Performance Schema in MySQL), then design indexes for them. One right composite index often replaces several single-column indexes, making reads faster and writes lighter.
::::
