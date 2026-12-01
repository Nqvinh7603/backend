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
---

## Short answer

The **logical** order: `FROM`/`JOIN` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `DISTINCT` → `ORDER BY` → `LIMIT`. Aliases are created at the `SELECT` step, so `WHERE` **cannot see them yet**, while `ORDER BY` **can use them**.

```mermaid
flowchart TD
  F["FROM / JOIN"] --> W["WHERE: filter rows"]
  W --> G["GROUP BY → HAVING"]
  G --> S["SELECT: aliases created"]
  S --> O["DISTINCT → ORDER BY"]
  O --> L["LIMIT / OFFSET"]
```

**3 points to say:**

1. **FROM → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT**.
2. **`WHERE` cannot see aliases or window functions**; `ORDER BY` can. Filter rows in `WHERE`, groups in `HAVING`.
3. This is the **logical** order; the optimizer's **physical** plan can differ.

## 1. Numbering a concrete query?

```sql
SELECT customer_id, SUM(amount) AS total      -- 5
FROM orders                                   -- 1
WHERE status = 'PAID'                         -- 2  filter rows
GROUP BY customer_id                          -- 3
HAVING SUM(amount) > 1000                     -- 4  filter groups
ORDER BY total DESC                           -- 6  alias allowed
LIMIT 10;                                     -- 7
```

## 2. Which mistakes does this order explain?

- **`WHERE total > 1000` fails**: repeat the expression, use `HAVING`, or wrap it in a subquery/CTE and filter outside.
- **A window function in `WHERE` fails**: `ROW_NUMBER() OVER ...` is computed at `SELECT`; "top N per group" needs a wrapping subquery.
- **Unstable pagination**: `LIMIT` is applied last, so an `ORDER BY` without a unique tiebreaker repeats or skips rows across pages.

PostgreSQL allows aliases in `GROUP BY` (and `ORDER BY`) but not in `HAVING`; MySQL allows them in `HAVING` too. Aliases in `GROUP BY`/`HAVING` are an **extension**, not the standard.

## 3. Does the database actually run in that order?

**Not necessarily.** This is the **logical** order, which defines meaning. The optimizer is free to execute **physically** differently (push filters down early, use an index to skip a sort, reorder joins) as long as the result is the same. To see what really happens, read `EXPLAIN`.

## Follow-up questions

- **`WHERE` or `HAVING` for a condition?** If it doesn't depend on an aggregate, put it in `WHERE` to filter early.
- **What does pagination need?** An `ORDER BY` with a unique tiebreaker (add `id`).
- **Trap:** "The database runs the clauses in the order they're written." The optimizer often reorders completely.
