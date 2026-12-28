---
title: "How does a CTE differ from a subquery, and why can a CTE make a query much slower?"
level: mid
access: pro
order: 320
subtopic: window-cte-classics
tier: extended
tags: [cte, subquery, performance]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [recursive-cte-tree-hierarchy, exists-vs-in-vs-join-subquery, planner-row-estimate-statistics]
quiz:
  question: "PostgreSQL 12+: `WITH t AS MATERIALIZED (SELECT * FROM orders) SELECT * FROM t WHERE id = 5`. Why can this be very slow?"
  options:
    - "A CTE always re-runs once for every row of the outer query"
    - "The CTE is computed in full first; `id = 5` cannot be pushed in, so no index is used"
    - "`MATERIALIZED` creates a real table on disk that must be `ANALYZE`d again"
    - "PostgreSQL never allows an index on a table read inside any CTE"
  answer: 1
  why: "Materializing computes the CTE once and filters the temporary result, so the condition never reaches the index on `orders`. Without `MATERIALIZED` and used once, PostgreSQL 12+ inlines the CTE like a subquery and can use the index."
  wrong:
    - "A `MATERIALIZED` CTE is computed exactly once, then the outer query reads that result."
    - "The result is temporary storage for the duration of the statement, not a real table, and nothing needs `ANALYZE`."
    - "Queries inside a CTE use indexes as usual. The problem is that the outer condition is not pushed inside."
---

## Short answer

A CTE (`WITH ...`) is a named subquery: readable, reusable, and able to recurse. When it is materialized, it is computed in full first, so filters from the outer query never reach the index.

```mermaid
flowchart TD
  C["CTE: WITH t AS ..."] -->|"PG 12+, used once"| I["Inlined like a subquery"]
  C -->|"used 2+ times or MATERIALIZED"| M["Materialized<br/>computed once"]
  I --> F["Filters pushed down,<br/>indexes used"]
  M --> S["Filters on temp result<br/>can be very slow"]
```

**3 points to say:**

1. A CTE is a named subquery, same logic.
2. Materialization blocks filters and indexes.
3. PostgreSQL 12+ inlines a CTE used once.

## 1. Filtering customer 42 before or after computing the CTE

```sql
WITH recent AS (SELECT * FROM orders WHERE created_at >= now() - interval '30 days')
SELECT * FROM recent WHERE customer_id = 42;
-- materialized: compute all 30 days, then filter customer 42
-- inlined: use the customer_id index straight to customer 42
```

This query only needs one customer's orders. If the database materializes `recent`, it collects 30 days of orders from every customer into temporary storage, then checks row by row for customer 42. That storage has no index.

If it inlines the CTE into the outer query, both conditions sit together and the `customer_id` index works right away. The results are identical, but the running times can be very far apart.

## 2. When PostgreSQL and MySQL materialize a CTE

| Database | Behavior |
|---|---|
| PostgreSQL ≤ 11 | always materializes |
| PostgreSQL 12+ | inlines if not recursive and used once; used twice, it materializes |
| MySQL 8 | the optimizer decides |

In PostgreSQL 12+ you can force either one with `AS MATERIALIZED` or `AS NOT MATERIALIZED`.

## 3. Finding the `CTE Scan` in `EXPLAIN ANALYZE`

When a query gets much slower after a refactor, a common reason is that someone referenced the CTE a second time, so PostgreSQL went from inlining to materializing. Open `EXPLAIN ANALYZE` and look for a `CTE Scan` node with a very large `Rows Removed by Filter`. If you find one, try `AS NOT MATERIALIZED` or move the condition inside the CTE.

## Follow-up questions

- **When do you want materialization?** When an expensive computation is used several times and should run once.
- **What about multi-step reports?** Temp tables, because you can add an index and run `ANALYZE` at each step.
- **Trap:** Turning a subquery into a CTE in the hope that caching makes it faster. Computing it up front may be the very thing that slows the query down.
