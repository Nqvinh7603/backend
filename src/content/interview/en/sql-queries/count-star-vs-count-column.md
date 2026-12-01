---
title: "How do COUNT(*), COUNT(col) and COUNT(DISTINCT col) differ, especially after a LEFT JOIN?"
level: junior
access: free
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
---

## Short answer

`COUNT(*)` counts **every row**, `COUNT(col)` counts only rows where `col` is **not NULL**, `COUNT(DISTINCT col)` counts **distinct values** (ignoring NULL). Example: column `x` with three rows `1`, `NULL`, `1`:

| Expression | Result | Why |
|---|---|---|
| `COUNT(*)` | 3 | Counts every row |
| `COUNT(x)` | 2 | Skips the NULL row |
| `COUNT(DISTINCT x)` | 1 | Only one distinct value |

**3 points to say:**

1. **`COUNT(*)`** counts rows, **`COUNT(col)`** skips NULL, **`COUNT(DISTINCT col)`** counts distinct values; `COUNT(1)` is not faster than `COUNT(*)`.
2. After a **`LEFT JOIN`**, count the **right table's PK** so unmatched groups correctly show 0.
3. **`DISTINCT`** fixes a fanned-out count, **not a `SUM`**.

## 1. How do the three counts differ?

| Expression | Counts | NULL |
|---|---|---|
| `COUNT(*)` | Every row | Includes all-NULL rows |
| `COUNT(col)` | Rows with a value | Skipped |
| `COUNT(DISTINCT col)` | Distinct values | Skipped |

`COUNT(col)` is handy for counting "filled in", e.g. users with a phone number.

## 2. What's the trap after a `LEFT JOIN`?

Unmatched rows remain, with the right-table columns NULL.

```sql
SELECT m.id, COUNT(*) AS wrong, COUNT(l.invoice_no) AS loans
FROM member m LEFT JOIN loan l ON l.member_id = m.id
GROUP BY m.id;
-- Member with no loans: wrong = 1, loans = 0
```

Rule: after an outer join, count a **NOT NULL column of the right table** (usually its PK).

## 3. Does `COUNT(DISTINCT)` fix fan-out?

Yes, **for counts**. A course has 3 chapters with 5 lessons each; joining `course → chapter → lesson` gives 15 rows:

- `COUNT(ch.id)` = 15 (wrong), `COUNT(DISTINCT ch.id)` = 3 (right).
- `COUNT(l.id)` = 15 (the right number of lessons).

But `DISTINCT` **doesn't fix `SUM`**: two orders with the same amount collapse into one.

## 4. Can counting be made faster?

- `COUNT(*)` and `COUNT(1)` are **identical** in PostgreSQL and MySQL.
- `COUNT(*)` on a big table is slow because of **MVCC**: each row's visibility must be checked; there's no stored counter (MyISAM has one).
- For an estimate: `pg_class.reltuples` or `information_schema.tables.TABLE_ROWS`.

## Follow-up questions

- **Why does `SELECT COUNT(*) FROM orders` take 20 seconds?** MVCC forces a full scan; use an estimate or a separate counter table.
- **What does `SUM(col)` return for an all-NULL group?** NULL, not 0; wrap it in `COALESCE(SUM(col), 0)`.
- **Trap:** "`COUNT(1)` is faster than `COUNT(*)`." Both are optimized the same way.

::::deep[Distinct counts on very large data]
`COUNT(DISTINCT)` on a large set has to sort or hash every value. At billions of rows, consider HyperLogLog (e.g. PostgreSQL's `hll` extension or Redis `PFCOUNT`): about 1% error using a few KB of memory.
::::
