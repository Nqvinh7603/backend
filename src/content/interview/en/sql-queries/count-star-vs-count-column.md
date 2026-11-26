---
title: "How do COUNT(*), COUNT(col) and COUNT(DISTINCT col) differ, especially after a LEFT JOIN?"
level: mid
access: free
order: 130
tags: [aggregation, null, join]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by, database-bai-tap-thu-vien]
related: [left-join-filter-on-vs-where, sql-null-pitfalls-not-in-avg, join-fan-out-aggregation-wrong-sum]
---

## Short answer

`COUNT(*)` counts every row, even all-NULL ones. `COUNT(col)` counts only rows where `col` is not NULL. `COUNT(DISTINCT col)` counts distinct non-NULL values. After a `LEFT JOIN`, an unmatched row still exists with NULL right-side columns, so `COUNT(*)` gives 1 while `COUNT(right.id)` correctly gives 0.

## Deep dive

```sql
SELECT m.id, COUNT(*) AS wrong, COUNT(l.invoice_no) AS loans
FROM member m
LEFT JOIN loan l ON l.member_id = m.id
GROUP BY m.id;
```

A member who never borrowed: `wrong = 1`, `loans = 0`. Rule: after an outer join, count a **NOT NULL column of the right table** (usually its PK).

`COUNT(DISTINCT ...)` rescues counting from fan-out: a course has 3 chapters with 5 lessons each. Joining `course → chapter → lesson` yields 15 rows; `COUNT(ch.id)` gives 15 (wrong), `COUNT(DISTINCT ch.id)` gives 3, `COUNT(l.id)` gives 15 (correct lesson count). But `DISTINCT` cannot rescue `SUM` — two orders with the same amount would collapse.

**Performance:**

- `COUNT(*)` and `COUNT(1)` are identical in PostgreSQL and MySQL; there's no faster "trick".
- A full-table `COUNT(*)` on a big table is slow because of MVCC: PostgreSQL and InnoDB must determine which rows are visible to the transaction, there's no stored counter (MyISAM had one). For an estimate use `pg_class.reltuples` or `information_schema.tables.TABLE_ROWS`.
- `COUNT(DISTINCT)` on large sets costs a sort/hash; at billions of rows consider HyperLogLog.

Likewise, `SUM(col)` over an all-NULL group returns NULL, not 0 — wrap it in `COALESCE(SUM(col), 0)`.

## Tips & follow-ups

- Follow-up: "Why does `SELECT COUNT(*) FROM orders` take 20 seconds?" → MVCC, full scan; use an estimate or a counter table.
- Walking through the chapter/lesson fan-out example scores points.
- `COUNT(col)` is handy for "how many filled in" (e.g. users with a phone number).
- **Common misconception:** `COUNT(1)` is faster than `COUNT(*)` — both are optimized identically.
