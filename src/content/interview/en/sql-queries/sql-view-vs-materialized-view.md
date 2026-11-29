---
title: "How do views and materialized views differ, and what should you watch when using views for access control?"
level: mid
access: pro
order: 160
subtopic: sql-basics
tags: [view, materialized-view, postgresql, mysql]
posts: [json-ddl-online-kieu-du-lieu-va-view]
related: [atomic-counters-and-aggregated-metrics, online-ddl-schema-migration-production]
---

## Short answer

A plain **view** only **stores the query**: each read reruns it on the base tables, so it's always fresh but **no faster**. A **materialized view** (PostgreSQL has it, MySQL doesn't) **stores the result**: fast reads, but **stale** until the next `REFRESH`. When you use views for access control, remember a view runs with its **owner's privileges** by default.

## 1. How do the two differ?

| Aspect | View | Materialized view |
|---|---|---|
| Stores | The query | The result |
| Freshness | Always fresh | As of the last `REFRESH` |
| Read speed | Same as the underlying query | Fast, can be indexed |
| Available in | PostgreSQL, MySQL | PostgreSQL |

## 2. How does MySQL run a view?

- **MERGE**: folds your query into the view definition and runs it on the base tables, using indexes.
- **TEMPTABLE**: computes the view into a temp table first, then filters. Required when the view has `GROUP BY`, `DISTINCT`, aggregates, `LIMIT`, `UNION`. Outer conditions may not be pushed in, so an aggregate view over a big table can be very slow.

## 3. Does refreshing a materialized view block anyone?

```sql
CREATE MATERIALIZED VIEW daily_revenue AS
  SELECT date_trunc('day', paid_at) AS day, sum(amount) AS total FROM payment GROUP BY 1;
CREATE UNIQUE INDEX ON daily_revenue(day);            -- required for CONCURRENTLY
REFRESH MATERIALIZED VIEW CONCURRENTLY daily_revenue;
```

- Plain `REFRESH` takes an **`ACCESS EXCLUSIVE`** lock, blocking readers.
- `CONCURRENTLY` **doesn't block readers**, but needs a unique index without `WHERE`, and is slower because it diffs row by row.
- **No incremental refresh**: for large data, build your own summary table updated in batches.

## 4. What's the trap with views as an access-control layer?

- By default a view **checks its owner's privileges**: someone with rights only on the view can still read the base table through it.
- PostgreSQL 15+: `security_invoker = true` checks the caller's privileges.
- `security_barrier` stops user-written functions from seeing rows that should be filtered out.
- Row filtering (multi-tenant): consider **Row-Level Security**.

## Summary

- A view stores the query, a materialized view stores the result.
- A view is usually no faster than the query itself.
- `REFRESH` blocks readers; `CONCURRENTLY` needs a unique index.
- Views check the owner's rights; PG 15+ has `security_invoker`.

## Follow-up questions

- **What are views good for?** A compatibility layer during schema changes: keep the old name while migrating.
- **What if refresh keeps getting slower?** Time to move to an incrementally updated summary table (or a TimescaleDB continuous aggregate).
- **Trap:** "Views store data" or "`REFRESH` doesn't affect readers." Both are wrong.

::::deep[Pushing conditions into TEMPTABLE views]
Since MySQL 8.0.22 the optimizer has derived condition pushdown: an outer `WHERE` condition on grouping columns is pushed into a derived table or TEMPTABLE view, but not through joins or into views with `LIMIT`. Check with `EXPLAIN` whether the temp table still holds every group.
::::
