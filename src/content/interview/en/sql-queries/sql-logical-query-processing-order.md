---
title: "What is the logical processing order of a SELECT, and why can't WHERE use a SELECT alias?"
level: junior
access: free
order: 130
subtopic: sql-basics
tags: [sql-basics, query-execution]
posts: [database-erd-join-group-by, sql-chay-the-nao-va-execution-plan]
related: [where-vs-having-group-by, window-function-vs-group-by, explain-vs-explain-analyze]
quiz:
  question: "Why does `SELECT price * qty AS total FROM items WHERE total > 100` fail, while `ORDER BY total` works?"
  options:
    - "Aliases only work for plain columns, not for expressions"
    - "`WHERE` runs after `ORDER BY`, by which time the alias is gone"
    - "Aliases only take effect in `GROUP BY` and `HAVING`"
    - "`WHERE` runs before `SELECT`, so the alias does not exist yet"
  answer: 3
  why: "The logical order is FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY; the alias is created at the SELECT step, so `WHERE` cannot see it while `ORDER BY`, which runs later, can."
  wrong:
    - "An alias on an expression works fine, as `ORDER BY total` in this very query shows."
    - "The reverse: `WHERE` runs near the start, while `ORDER BY` runs last, after `SELECT`."
    - "In the logical order, `GROUP BY` and `HAVING` also run before `SELECT`. The place sure to see the alias is `ORDER BY`."
---

## Short answer

The logical order: `FROM` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `ORDER BY` → `LIMIT`. Aliases are created at the `SELECT` step, so `WHERE` can't see them yet while `ORDER BY` can.

```mermaid
flowchart TD
  F["FROM / JOIN"] --> W["WHERE: filter rows"]
  W --> G["GROUP BY → HAVING"]
  G --> S["SELECT: aliases created"]
  S --> O["DISTINCT → ORDER BY"]
  O --> L["LIMIT / OFFSET"]
```

**3 points to say:**

1. FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY.
2. `WHERE` can't see aliases.
3. The optimizer may run things in another order.

## 1. `SELECT` is written first but processed at step 5

Read this query by the numbers at the end of each line, not from top to bottom:

```sql
SELECT customer_id, SUM(amount) AS total      -- 5
FROM orders                                   -- 1
WHERE status = 'PAID'                         -- 2  filter rows
GROUP BY customer_id                          -- 3
HAVING SUM(amount) > 1000                     -- 4  filter groups
ORDER BY total DESC                           -- 6  alias works
LIMIT 10;                                     -- 7
```

`WHERE` removes unpaid orders while the data is still individual rows. What remains is grouped by customer, and `HAVING` drops customers who spent 1,000 or less. Only step 5 produces a column called `total`, just in time for `ORDER BY`.

## 2. `WHERE` fails on an alias or a window function

`WHERE total > 1000` fails because `total` does not exist at step 2. The fix depends on what the alias stands for. For a per-row expression such as `price * qty`, repeat the expression in `WHERE`. For an aggregate such as `SUM(amount)`, move the condition to `HAVING`.

`ROW_NUMBER()` is also computed at the `SELECT` step, so `WHERE` at the same level can't filter on it. For the top 3 per group, wrap the query in a subquery and filter `rn <= 3` outside.

## 3. The optimizer may reorder steps if the result is the same

The seven steps define what the query means. At run time the database may read `orders` through an index on `status`, or take the order straight from an index and skip the sort. `EXPLAIN` shows what it chose.

## Follow-up questions

- **Should a condition go in `WHERE` or `HAVING`?** Without an aggregate, use `WHERE`, so there are fewer rows to group.
- **What does pagination with `LIMIT` need?** An `ORDER BY` that ends in a unique column such as `id`; otherwise tied rows can jump between pages.
- **Trap:** Seeing `GROUP BY total` work on PostgreSQL or MySQL and assuming `WHERE` takes aliases too. That is an extension for `GROUP BY` only.
