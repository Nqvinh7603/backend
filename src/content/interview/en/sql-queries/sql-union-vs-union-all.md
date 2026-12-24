---
title: "How do UNION and UNION ALL differ? When do you use which?"
level: junior
access: pro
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
  wrong:
    - "The reverse: `UNION ALL` keeps every row, while `UNION` is the one that removes duplicates."
    - "`UNION` still sorts or hashes everything to check for duplicates, even when none exist."
    - "`JOIN` puts columns of two tables side by side on a match. Here rows of one table must be appended after the other."
---

## Short answer

Both **stack the results of several `SELECT`s vertically** (adding rows). **`UNION`** removes duplicates, so it must sort or hash the whole result; **`UNION ALL`** just appends, so it's **faster**.

```mermaid
flowchart TD
  A["First SELECT"] --> U["Append rows<br/>by column position"]
  B["Second SELECT"] --> U
  U -->|"UNION ALL"| K["Keep every row<br/>fast"]
  U -->|"UNION"| D["Sort/hash to dedupe<br/>slower"]
```


**3 points to say:**

1. UNION stacks rows, JOIN adds columns.
2. Same column count, matched by position.
3. Default to `UNION ALL`.

## 1. What's needed to combine them?

Like stacking two piles of forms: the columns must be in the same order, or names end up in the email box.

- **Same number of columns** in every branch, matched **by position**, not by name.
- Result column names come from the first `SELECT`.

```sql
SELECT id, email, full_name FROM customers_2023
UNION ALL
SELECT id, full_name, email FROM customers_2024;   -- runs, but email and name are swapped
```

## 2. Which one to choose?

| Task | Use | Why |
|---|---|---|
| Revenue from `online_orders` and `store_orders` | `UNION ALL` | `UNION` may delete two orders identical in every column |
| Users who ever bought or reviewed | `UNION` | each `user_id` once |
| Combining logs from many tables | `UNION ALL` | each row is an event |

`UNION` compares **whole rows**, and removes duplicates even within one table.

## Follow-up questions

- **What do `ORDER BY` and `LIMIT` apply to?** The whole result; to apply them to one branch, wrap that branch in parentheses.
- **Other set operations?** `INTERSECT` (in both) and `EXCEPT` (in one, not the other).
- **Trap:** "`UNION` is safer because it avoids duplicates." It can silently drop valid rows, and it's slower.
