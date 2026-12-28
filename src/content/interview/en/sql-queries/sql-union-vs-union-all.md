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

Both stack the results of several `SELECT`s vertically. `UNION` removes duplicate rows, so it has to sort or hash the whole result. `UNION ALL` keeps every row and only appends, so it is faster.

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

## 1. `UNION` and `UNION ALL` match columns by position

This query runs without complaint, yet for the 2024 customers the `email` column holds their full names:

```sql
SELECT id, email, full_name FROM customers_2023
UNION ALL
SELECT id, full_name, email FROM customers_2024;   -- runs, but email and name are swapped
```

The database only checks that both branches have the same number of columns with compatible types. It pairs the second column with the second column, ignores names, and takes the result's column names from the first `SELECT`. So list the columns explicitly.

## 2. `UNION` also removes legitimate identical rows

Suppose you add up revenue from `online_orders` and `store_orders`, and each branch selects only the date and the amount. Two 200,000 VND orders on the same day become two identical rows. `UNION` compares whole rows and keeps one, so the total is 200,000 VND short. This happens even when both rows come from the same table.

For orders, logs or transactions each row is its own event, so use `UNION ALL`. `UNION` fits when you want a set of unique values, such as every `user_id` that ever bought or reviewed something, once each. If you already know there are no duplicates, `UNION` still pays for the sort or hash and the result is the same.

## Follow-up questions

- **What do `ORDER BY` and `LIMIT` apply to?** The whole result; to apply them to one branch, wrap that branch in parentheses.
- **Other set operations?** `INTERSECT` returns rows found on both sides, `EXCEPT` returns rows on one side but not the other.
- **Trap:** Picking `UNION` to be safe can leave a report short of money with no error anywhere. Write `UNION ALL` by default.
