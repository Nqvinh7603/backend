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

An index on `(a, b, c)` is sorted by `a`, then by `b` within the same `a`, then by `c` within the same `b`. So it searches fast when the conditions start from the leftmost column.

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

## 1. Index `(a, b, c)` needs a condition on `a`

Say the index holds four entries in this order: `(1,2,9)`, `(1,5,3)`, `(2,2,1)`, `(3,2,4)`. The entries with `a = 1` sit next to each other, so one short read gets them. The entries with `b = 2` are in positions 1, 3 and 4, with no single stretch to jump to.

| Query | Uses the index? |
|---|---|
| `a = 1` | Yes |
| `a = 1 AND b = 2` | Yes |
| `a = 1 AND c = 3` | Seek on `a`, `c` only filters |
| `b = 2` | Can't seek directly |
| `a = 1 ORDER BY b` | Yes, no sort needed |

## 2. Range columns go after equality columns

A query for orders paid in the last 7 days has one equality column and one range column:

```sql
WHERE status = 'PAID' AND created_at > now() - interval '7 days'
CREATE INDEX ON orders (status, created_at);  -- right: equality first, range last
```

This index jumps to `PAID` at the 7-day mark and reads straight on. Swap the columns and it has to walk through orders of every status from those 7 days.

The same reasoning covers `a = 1 AND b > 10 AND c = 5`. The index narrows the scan by `a` and the range on `b`. Inside that range `c` is no longer in order, so it only filters the entries already scanned.

## 3. Skip scan when the query filters only on `b`

MySQL 8.0.13+ and PostgreSQL 18+ can step through each value of `a` and look up `b` inside it. That pays off only when `a` has few values. For a query that runs often, create a separate index for `b`.

## Follow-up questions

- **Does the most selective column always go first?** Not necessarily. A column that is always present with `=` matters more, as in `(tenant_id, created_at)`.
- **Which index serves `ORDER BY a ASC, b DESC`?** `(a, b DESC)`.
- **Trap:** Reordering the conditions in `WHERE` to match the index changes nothing; the optimizer handles that. The column order in `CREATE INDEX` is what counts.
