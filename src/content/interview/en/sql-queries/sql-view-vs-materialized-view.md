---
title: "How do views and materialized views differ, and what should you watch when using views for access control?"
level: mid
access: pro
order: 160
subtopic: sql-basics
tags: [view, materialized-view, postgresql, mysql]
posts: [json-ddl-online-kieu-du-lieu-va-view]
related: [atomic-counters-and-aggregated-metrics, online-ddl-schema-migration-production]
quiz:
  question: "PostgreSQL: a dashboard reads a heavy report and can accept data a few minutes stale. What should you pick, and what is the trade-off?"
  options:
    - "A plain view: it stores the result, so reads are fast and always fresh"
    - "A plain view: the database caches its result between reads"
    - "A materialized view: fast reads, but only as fresh as the last `REFRESH`"
    - "A materialized view: it updates itself whenever the base tables change"
  answer: 2
  why: "A materialized view stores the result, so reads are fast but stale until the next `REFRESH`. A plain view stores only the query and re-runs it on the base tables every time, so it is not faster."
---

## Short answer

A **view** only **stores the query**: each read reruns it on the base tables, always fresh but **no faster**. A **materialized view** (PostgreSQL has it, MySQL does not) **stores the result**: fast to read but **stale** until the next `REFRESH`.

```mermaid
flowchart TD
  V["View"] -->|"every read"| Q["Reruns the query<br/>fresh, not faster"]
  M["Materialized view"] -->|"every read"| S["Reads stored result<br/>fast, may be stale"]
  M -->|"REFRESH"| B["Recomputed<br/>from base tables"]
```

**3 points to say:**

1. A **view stores the query**, a **materialized view stores the result**; a view is usually **no faster** than the query itself.
2. **`REFRESH` blocks readers**; `REFRESH ... CONCURRENTLY` needs a **unique index**.
3. By default a view checks permissions as **the view owner**; PostgreSQL 15+ has **`security_invoker`**.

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

## Follow-up questions

- **What are views good for?** A compatibility layer during schema changes: keep the old name while migrating.
- **What if refresh keeps getting slower?** Time to move to an incrementally updated summary table (or a TimescaleDB continuous aggregate).
- **Trap:** "Views store data" or "`REFRESH` doesn't affect readers." Both are wrong.

::::deep[Pushing conditions into TEMPTABLE views]
Since MySQL 8.0.22 the optimizer has derived condition pushdown: an outer `WHERE` condition on grouping columns is pushed into a derived table or TEMPTABLE view, but not through joins or into views with `LIMIT`. Check with `EXPLAIN` whether the temp table still holds every group.
::::
