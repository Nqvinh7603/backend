---
title: "How does a CTE differ from a subquery, and why can a CTE make a query much slower?"
level: mid
access: pro
order: 320
subtopic: window-cte-classics
tags: [cte, subquery, performance]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [recursive-cte-tree-hierarchy, exists-vs-in-vs-join-subquery, planner-row-estimate-statistics]
---

## Short answer

A **CTE** (`WITH ...`) is a **named** subquery: identical logic, easier to read, reusable, and it can be **recursive**. The difference is execution: when a CTE is **materialized**, the planner cannot push filters into it or use the base table's indexes, which can make it hundreds of times slower.

```mermaid
flowchart TD
  C["CTE: WITH t AS ..."] -->|"PG 12+, used once"| I["Inlined like a subquery"]
  C -->|"used 2+ times or MATERIALIZED"| M["Materialized<br/>computed once"]
  I --> F["Filters pushed down,<br/>indexes used"]
  M --> S["Filters on temp result<br/>can be very slow"]
```

**3 points to say:**

1. A CTE is a **named subquery** with the same logic; it wins on readability, reuse and **recursion**.
2. **Materialization blocks filter pushdown** and indexes; PostgreSQL 12+ **inlines a CTE used once**, force it with `[NOT] MATERIALIZED`.
3. A **`CTE Scan` with a heavy filter** in the plan is the tell; for multi-step reports use a **temp table + `ANALYZE`**.

## 1. How does materialization make it slow?

```sql
WITH recent AS (SELECT * FROM orders WHERE created_at >= now() - interval '30 days')
SELECT * FROM recent WHERE customer_id = 42;
-- Materialized: computes all 30 days of orders, then filters customer_id = 42
-- Inlined: uses an index on (customer_id, ...) straight to one customer
```

## 2. How does each database handle CTEs?

| Database | Behaviour |
|---|---|
| PostgreSQL ≤ 11 | A CTE is always an optimization fence, always materialized |
| PostgreSQL 12+ | Inlined if non-recursive, side-effect free and referenced **once**; two or more references materialize it |
| MySQL 8 | The optimizer chooses merge or materialize (it may auto-index the temp table) |

PostgreSQL lets you force it with `AS MATERIALIZED` / `AS NOT MATERIALIZED`.

## 3. Why is it "500× slower after a refactor"?

Usually a CTE **flipped from inlined to materialized** (a second reference was added), or a row estimate went wrong. Open `EXPLAIN ANALYZE` and look for a **`CTE Scan`** node that returns many rows and is then heavily filtered.

## 4. What about multi-step reports?

When a statement has 6–7 CTEs and the planner misestimates a middle step, split it into **temp tables**:

```sql
CREATE TEMP TABLE step1 AS SELECT ...;
CREATE INDEX ON step1 (customer_id);
ANALYZE step1;   -- real statistics for the next step
```

- **Gain**: correct statistics per step, easier to measure and debug.
- **Cost**: more round-trips, must stay in one session (watch out for PgBouncer transaction mode).

## 5. Beyond performance, where does a CTE beat a subquery?

| Criterion | Subquery | CTE |
|---|---|---|
| Readability | Deep nesting must be read inside out | Read top to bottom, one named step at a time |
| Reuse | Copy it again | Reference it several times in one statement |
| Recursion | No | `WITH RECURSIVE` for trees and graphs |
| Scope | Right where it's written | Only within that statement, not a view or temp table |

## Follow-up questions

- **When do you want materialization?** When an expensive expression is used several times and should be computed once.
- **Can a writable CTE be skipped?** No, a CTE with `INSERT/UPDATE/DELETE ... RETURNING` always runs.
- **What are recursive CTEs for?** Walking trees and graphs.
- **Trap:** "CTEs are always cached, so they're faster than subqueries." Materialization may be exactly what makes it slow.
