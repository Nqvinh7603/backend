---
title: "How do COUNT(*), COUNT(col) and COUNT(DISTINCT col) differ, especially after a LEFT JOIN?"
level: junior
access: pro
order: 220
subtopic: joins-subqueries
tags: [aggregation, null, join]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by, database-bai-tap-thu-vien]
related: [left-join-filter-on-vs-where, sql-null-pitfalls-not-in-avg, join-fan-out-aggregation-wrong-sum]
quiz:
  question: "Column `x` has three rows: `1`, `NULL`, `1`. What do `COUNT(*)`, `COUNT(x)`, `COUNT(DISTINCT x)` return?"
  options:
    - "3, 3, 2"
    - "3, 2, 2"
    - "3, 2, 1"
    - "2, 2, 1"
  answer: 2
  why: "`COUNT(*)` counts every row (3), `COUNT(x)` skips NULL (2), `COUNT(DISTINCT x)` counts distinct values and also skips NULL (1). A common mistake is to count NULL as one distinct value."
  wrong:
    - "`COUNT(x)` skips the NULL row, giving 2, and `COUNT(DISTINCT x)` has only the value `1` left."
    - "`COUNT(DISTINCT x)` does not count NULL as a value, so it only counts `1`."
    - "`COUNT(*)` counts rows, not values, so the NULL row is included: 3."
---

## Short answer

`COUNT(*)` counts every row, `COUNT(col)` counts only rows where `col` is not NULL, and `COUNT(DISTINCT col)` counts distinct values. Column `x` holds `1`, `NULL`, `1`:

| Expression | Result | Why |
|---|---|---|
| `COUNT(*)` | 3 | Counts every row |
| `COUNT(x)` | 2 | Skips the NULL row |
| `COUNT(DISTINCT x)` | 1 | Only one distinct value |

**3 points to say:**

1. `COUNT(1)` is not faster than `COUNT(*)`.
2. After `LEFT JOIN`, count the right table's PK.
3. `DISTINCT` fixes counts, not `SUM`.

## 1. `COUNT(*)` after `LEFT JOIN` gives 1 to members with no loans

A library wants the number of loans per member, including members who have never borrowed anything:

```sql
SELECT m.id, COUNT(*) AS wrong, COUNT(l.id) AS right_count
FROM member m LEFT JOIN loan l ON l.member_id = m.id
GROUP BY m.id;   -- member with no loans: wrong = 1, right_count = 0
```

`LEFT JOIN` still keeps one row for a member with no loans, with every `loan` column set to NULL. `COUNT(*)` counts that row. `COUNT(l.id)` skips it, because a primary key is NULL only when nothing matched.

## 2. `COUNT(DISTINCT)` counts values, `SUM(DISTINCT)` loses money

If a member borrowed 3 times but only 2 different books, `COUNT(l.id)` gives 3 and `COUNT(DISTINCT l.book_id)` gives 2. Both skip NULL.

Don't carry the trick over to `SUM`. With two orders of 100,000 each, `SUM(DISTINCT amount)` returns 100,000 and one order is gone. When a join multiplies rows, compute the total in a subquery first, then join.

## 3. `COUNT(*)` on a big table has to scan because of MVCC

Two transactions running at the same time can see different numbers of rows, so PostgreSQL and InnoDB don't store one shared count. They scan the table or an index and check which rows are visible. If an estimate is enough in PostgreSQL, read `pg_class.reltuples`, which is refreshed when `VACUUM` or `ANALYZE` runs.

## Follow-up questions

- **What does `SUM(col)` return for an all-NULL group?** NULL. Write `COALESCE(SUM(col), 0)` if you want 0.
- **What about `COUNT(x)` when `x` is `NOT NULL`?** Same result as `COUNT(*)`, since no row is skipped.
- **Trap:** Changing `COUNT(*)` to `COUNT(1)` for speed is wasted effort. The constant 1 is never NULL, so the database still counts every row as before.
