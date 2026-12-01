---
title: "How do UNION and UNION ALL differ? When do you use which?"
level: junior
access: free
order: 150
subtopic: sql-basics
tags: [union, set-operations, sql]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by]
related: [sql-join-types-inner-left-self, sql-find-delete-duplicate-rows, sql-logical-query-processing-order]
quiz:
  question: "You combine logs from two monthly tables and know for sure no rows are duplicated. What should you use?"
  options:
    - "`UNION ALL`, since it only appends rows with no sort/hash to remove duplicates"
    - "`UNION`, since `UNION ALL` does not guarantee keeping every row"
    - "`UNION`, since it is faster when there are no duplicates"
    - "`JOIN` the two tables on the time column"
  answer: 0
  why: "`UNION` always sorts or hashes the whole result to remove duplicates, even when there are none. `UNION ALL` keeps every row and just appends; `JOIN` combines columns, not rows."
---

## Short answer

Both **stack the results of several `SELECT`s vertically** (adding rows). **`UNION`** removes duplicates, so it must sort or hash the whole result; **`UNION ALL`** keeps every row and just appends, so it is **faster**.

```mermaid
flowchart TD
  A["First SELECT"] --> U["Append rows<br/>by column position"]
  B["Second SELECT"] --> U
  U -->|"UNION ALL"| K["Keep every row<br/>fast"]
  U -->|"UNION"| D["Sort/hash to dedupe<br/>slower"]
```

**3 points to say:**

1. `UNION`/`UNION ALL` **add rows**; `JOIN` adds **columns**.
2. They need the **same number of columns**, matched **by position**, with names taken from the first query.
3. **`UNION`** dedupes on the whole row with a sort/hash; default to **`UNION ALL`**, use `UNION` only when you need a distinct list.

## 1. What are the conditions for combining?

- **The same number of columns** in every branch.
- **Compatible types by position**: column 1 pairs with column 1, not by name.
- **Column names** of the result come from the first `SELECT`.

```sql
SELECT id, email, full_name FROM customers_2023
UNION ALL
SELECT id, full_name, email FROM customers_2024;   -- still runs, but email and name are swapped
```

## 2. How do the results differ?

`binh@x.com` is in both tables:

| Query | Rows with `binh@x.com` |
|---|---|
| `SELECT email FROM a UNION SELECT email FROM b` | 1 |
| `SELECT email FROM a UNION ALL SELECT email FROM b` | 2 |

`UNION` compares **whole rows**, not one column; and it removes duplicates **within the same table too**, not only across the two.

## 3. Which do real examples need?

| Task | Use | Why |
|---|---|---|
| Revenue report from `online_orders` and `store_orders` | `UNION ALL` | Two different sources; `UNION` could **drop** two orders identical in every column |
| Users who ever bought, reviewed or wishlisted | `UNION` | Each `user_id` once |
| Merging logs from several tables | `UNION ALL` | Every log row is an event |

```sql
SELECT id, total, created_at, 'ONLINE' AS source FROM online_orders
UNION ALL
SELECT id, total, created_at, 'STORE'  AS source FROM store_orders;
```

The constant `source` column both tells you the origin and keeps two orders with the same `id` in different tables from counting as duplicates.

## Follow-up questions

- **What do `ORDER BY` and `LIMIT` apply to?** The **whole** result; to apply them to one branch, wrap that branch in parentheses.
- **Dedupe on one column only?** `UNION` can't; use `GROUP BY`, `DISTINCT ON` (PostgreSQL) or `ROW_NUMBER()`.
- **Any other set operations?** `INTERSECT` (in both) and `EXCEPT` (in one but not the other); MySQL supports them since 8.0.31.
- **Trap:** "`UNION` is safer because it doesn't repeat data." It can silently remove legitimate identical rows, and it's slower.
