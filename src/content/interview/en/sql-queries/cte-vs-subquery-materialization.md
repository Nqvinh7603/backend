---
title: "How does a CTE differ from a subquery, and why can a CTE make a query much slower?"
level: mid
access: pro
order: 210
tags: [cte, subquery, performance]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [recursive-cte-tree-hierarchy, exists-vs-in-vs-join-subquery, planner-row-estimate-statistics]
---

## Short answer

A CTE (`WITH ...`) is a named subquery written before the main statement; it can be referenced several times and can be recursive, and it is logically equivalent to a subquery. The difference is execution: if the CTE is **materialized** (computed once into a temporary result), the planner can't push filters into it or use the base table's indexes, which can make it hundreds of times slower.

## Deep dive

```sql
WITH recent AS (SELECT * FROM orders WHERE created_at >= now() - interval '30 days')
SELECT * FROM recent WHERE customer_id = 42;
```

- **PostgreSQL ≤ 11:** a CTE is always an "optimization fence" — it computes all 30 days of orders, then filters `customer_id = 42`.
- **PostgreSQL 12+:** a non-recursive, side-effect-free CTE referenced **once** is inlined like a subquery. Referenced twice or more → materialized. Control it with `AS MATERIALIZED` / `AS NOT MATERIALIZED`.
- **MySQL 8:** the optimizer chooses between merging and materializing (possibly with an automatic index on the temp result).

So "500 times slower after a refactor/upgrade" usually means a CTE went from inlined to materialized (a second reference was added), or row estimates went wrong. Check `EXPLAIN ANALYZE` for a `CTE Scan` producing many rows that are then filtered heavily.

**Temp tables for multi-step reports:** when one big statement has 6–7 CTEs and the planner misestimates a middle step, split it into `CREATE TEMP TABLE ... AS`, add an index, run `ANALYZE` on the temp table, then run the next step. The planner gets real statistics per step, and each part is easy to debug and time. Trade-offs: more round trips, and everything must run on the same session/connection (beware PgBouncer transaction mode).

## Tips & follow-ups

- CTEs improve readability; use `MATERIALIZED` deliberately when you want an expensive expression computed once.
- CTEs containing `INSERT/UPDATE/DELETE ... RETURNING` (writable CTEs) are always executed.
- Follow-up: "What are recursive CTEs for?" → walking trees and graphs.
- **Common misconception:** "CTEs are always cached, so they're faster than subqueries" — materialization is often the cause of slowness, not a benefit.
