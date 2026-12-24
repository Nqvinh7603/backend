---
title: "Which queries can a composite index (a, b, c) serve, and how should you order its columns?"
level: mid
access: pro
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
  wrong:
    - "After the range `b > 10`, entries are no longer ordered by `c`, so the seek cannot continue on `c`."
    - "A range condition still uses the index. It only stops the columns after it from being seek keys."
    - "`b > 10` right after `a =` still narrows the scan range. And `c` is filtered inside the index, before the table is read."
---

## Short answer

An index on `(a, b, c)` is sorted by `a`, then `b`, then `c`, like **a phone book sorted by last name, then first name**. It only serves the **leftmost part**.

```mermaid
flowchart TD
  Q["Real queries"] --> E["Equality columns<br/>go first"]
  E --> R["Range / ORDER BY column<br/>goes last"]
  R --> X["Columns after a range<br/>only filter"]
```



**3 points to say:**

1. Usable for the leftmost prefix.
2. After a range column, later columns only filter.
3. Equality columns first, range or sort columns last.

## 1. Which queries can `(a, b, c)` serve?

A phone book sorted by last name: finding "Smith" is fast, finding first name "John" means reading the whole book.

| Query | Uses the index? |
|---|---|
| `a = 1` | Yes |
| `a = 1 AND b = 2` | Yes |
| `a = 1 AND c = 3` | Seek on `a`, `c` only filters |
| `b = 2` | Can't seek directly |
| `a = 1 ORDER BY b` | Yes, no sort needed |

## 2. Why put the range column last?

After `>`, `<`, `BETWEEN`, the following columns are no longer in one continuous order, so they can only filter.

```sql
WHERE status = 'PAID' AND created_at > now() - interval '7 days'
CREATE INDEX ON orders (status, created_at);  -- right: equality first, range last
```

## 3. What if you only filter on `b`?

No direct seek. **Skip scan** (MySQL 8.0.13+, PostgreSQL 18+) jumps through each `a` value and seeks `b`, worth it only when `a` has few values.

## Follow-up questions

- **Most selective column always first?** Not really; a column always present with `=` matters more, like `(tenant_id, created_at)`.
- **Index for `ORDER BY a ASC, b DESC`?** `(a, b DESC)`.
- **Trap:** "Conditions in `WHERE` must follow the index column order." The optimizer doesn't care about the written order.
