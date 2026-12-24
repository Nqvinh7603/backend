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

The **logical** order: `FROM` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `ORDER BY` → `LIMIT`. Aliases are created at the `SELECT` step, so `WHERE` **can't see them** while `ORDER BY` **can**.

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

## 1. Number the steps of a real query?

Like cooking: get the ingredients, throw out bad ones, split into portions, drop portions that fail, then plate and name the dish.

```sql
SELECT customer_id, SUM(amount) AS total      -- 5
FROM orders                                   -- 1
WHERE status = 'PAID'                         -- 2  filter rows
GROUP BY customer_id                          -- 3
HAVING SUM(amount) > 1000                     -- 4  filter groups
ORDER BY total DESC                           -- 6  alias works
LIMIT 10;                                     -- 7
```

## 2. What errors does this order cause?

- **`WHERE total > 1000` fails**: repeat the expression, use `HAVING`, or wrap in a subquery and filter outside.
- **Window functions in `WHERE` fail**: `ROW_NUMBER()` is computed at `SELECT`; for "top N per group" wrap it in a subquery.

## 3. Does the database really run in that order?

**Not necessarily.** The logical order defines **meaning**; the optimizer may run differently (filter earlier, use an index to skip a sort) as long as the result is the same. Check `EXPLAIN` for what actually happens.

## Follow-up questions

- **`WHERE` or `HAVING`?** If no aggregate is involved, use `WHERE` to filter early.
- **What does pagination need?** An `ORDER BY` with a unique column (add `id`), because `LIMIT` applies last.
- **Trap:** "The database runs the query in written order." It's written starting with `SELECT`, but `SELECT` runs near the end.
