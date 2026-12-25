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

A **CTE** (`WITH ...`) is a **named** subquery: readable, reusable, can be **recursive**. The trap: a **materialized** CTE (computed first into a temp result) loses the base table's indexes and can be very slow.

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

## 1. How does materialization slow things down?

Like printing the whole phone book before looking up one person, instead of using the index directly.

```sql
WITH recent AS (SELECT * FROM orders WHERE created_at >= now() - interval '30 days')
SELECT * FROM recent WHERE customer_id = 42;
-- materialized: compute all 30 days, then filter customer 42
-- inlined: use the customer_id index straight to customer 42
```

## 2. How does each database treat CTEs?

| Database | Behavior |
|---|---|
| PostgreSQL ≤ 11 | always materializes |
| PostgreSQL 12+ | inlines if not recursive and used **once**; used twice → materialized |
| MySQL 8 | the optimizer decides |

PostgreSQL lets you force it with `AS MATERIALIZED` / `AS NOT MATERIALIZED`.

## 3. Slower after a refactor: what do you look for?

Usually a CTE switched from inlined to materialized (because a second reference was added). Open `EXPLAIN ANALYZE` and find a `CTE Scan` node returning many rows that then get filtered hard.

## Follow-up questions

- **When do you want materialization?** When an expensive expression is used several times and should run once.
- **Multi-step reports?** Temp tables, with an index and `ANALYZE` per step.
- **Trap:** "CTEs are always cached, so faster than subqueries." Materialization may be exactly why it's slow.
