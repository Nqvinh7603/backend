---
title: "How do views and materialized views differ, and what should you watch when using views for access control?"
level: mid
access: pro
order: 160
subtopic: sql-basics
tier: extended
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
  wrong:
    - "A plain view stores only the query, not the result. Every read re-runs the whole heavy report."
    - "The database does not cache a view's result. The data is always fresh because it is recomputed from the base tables each time."
    - "In PostgreSQL a materialized view changes only when `REFRESH MATERIALIZED VIEW` runs, by hand or on a schedule."
---

## Short answer

A **view** only **stores the query**: every read reruns it on the base tables, always fresh but **no faster**. A **materialized view** (PostgreSQL has them) **stores the result**: fast to read but **stale** until the next `REFRESH`.

```mermaid
flowchart TD
  V["View"] -->|"every read"| Q["Reruns the query<br/>fresh, not faster"]
  M["Materialized view"] -->|"every read"| S["Reads stored result<br/>fast, may be stale"]
  M -->|"REFRESH"| B["Recomputed<br/>from base tables"]
```




**3 points to say:**

1. A view stores the query; a materialized view stores the result.
2. `REFRESH` usually blocks readers.
3. Views check permissions as the view owner.

## 1. How do the two differ?

Like a recipe versus a pre-cooked lunch box: the recipe must be cooked each time (always hot), the lunch box is ready now but was cooked this morning.

| | View | Materialized view |
|---|---|---|
| Stores | the query | the result |
| Freshness | always fresh | as of the last `REFRESH` |
| Read speed | like running the query | fast, can be indexed |

## 2. Does a refresh block anyone?

```sql
CREATE MATERIALIZED VIEW daily_revenue AS
  SELECT date_trunc('day', paid_at) AS day, sum(amount) AS total FROM payment GROUP BY 1;
CREATE UNIQUE INDEX ON daily_revenue(day);            -- required for CONCURRENTLY
REFRESH MATERIALIZED VIEW CONCURRENTLY daily_revenue;
```

- A plain `REFRESH` **blocks readers too**.
- `CONCURRENTLY` doesn't block readers, but needs a unique index and is slower.
- There's no partial refresh: for large data, build your own summary table updated in batches.

## 3. What's the trap with views as a permission layer?

By default a view **checks permissions as the view owner**: someone with rights only on the view can still read the base table through it. PostgreSQL 15+ has `security_invoker = true` to check the caller's rights.

## Follow-up questions

- **What are views good for?** Keeping an old name working while you change a table's structure.
- **Does MySQL have materialized views?** No; build a summary table and update it with a job.
- **Trap:** "Views store data, so they're faster." A view usually just reruns the original query.
