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

`COUNT(*)` counts **every row**, `COUNT(col)` counts only rows where `col` is **not NULL**, `COUNT(DISTINCT col)` counts **distinct values**. Column `x` holds `1`, `NULL`, `1`:

| Expression | Result | Why |
|---|---|---|
| `COUNT(*)` | 3 | Counts every row |
| `COUNT(x)` | 2 | Skips the NULL row |
| `COUNT(DISTINCT x)` | 1 | Only one distinct value |

**3 points to say:**

1. `COUNT(1)` is not faster than `COUNT(*)`.
2. After `LEFT JOIN`, count the right table's PK.
3. `DISTINCT` fixes counts, not `SUM`.

## 1. How do the three counts differ?

Like a class roll call: count the occupied seats (`COUNT(*)`), count who handed in homework (`COUNT(homework)`), count how many different schools the students came from (`COUNT(DISTINCT school)`).

| Expression | Counts | NULL |
|---|---|---|
| `COUNT(*)` | every row | counted |
| `COUNT(col)` | rows with a value | skipped |
| `COUNT(DISTINCT col)` | distinct values | skipped |

## 2. What is the trap after `LEFT JOIN`?

Unmatched rows stay, with NULLs in the right table's columns.

```sql
SELECT m.id, COUNT(*) AS wrong, COUNT(l.id) AS right_count
FROM member m LEFT JOIN loan l ON l.member_id = m.id
GROUP BY m.id;   -- member with no loans: wrong = 1, right_count = 0
```

## 3. Why is `COUNT(*)` on a big table slow?

PostgreSQL and InnoDB must check each row's visibility (MVCC); there's no stored counter. For an estimate, read `pg_class.reltuples`.

## Follow-up questions

- **`SUM(col)` over an all-NULL group?** NULL, not 0; wrap it in `COALESCE(SUM(col), 0)`.
- **Can `DISTINCT` fix a `SUM` inflated by duplicated rows?** No; two orders with the same amount merge into one.
- **Trap:** "`COUNT(1)` is faster than `COUNT(*)`." Both are optimized identically.
