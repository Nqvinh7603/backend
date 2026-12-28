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

A view stores only the query and reruns it on the base tables at every read, so it is always fresh but no faster. A materialized view stores the result: fast to read, but stale until the next `REFRESH`.

```mermaid
flowchart TD
  V["View"] -->|"every read"| Q["Reruns the query<br/>fresh, not faster"]
  M["Materialized view"] -->|"every read"| S["Reads stored result<br/>fast, may be stale"]
  M -->|"REFRESH"| B["Recomputed<br/>from base tables"]
```

**3 points to say:**

1. A plain view doesn't make a query faster.
2. `REFRESH` without `CONCURRENTLY` blocks readers.
3. By default, views check permissions as the view owner.

## 1. A view recomputes revenue every time the dashboard opens

A dashboard reads daily revenue from the `payment` table. Moving that `GROUP BY` into a view tidies the code, but PostgreSQL still adds everything up from the base table each time the page opens.

A materialized view keeps the result on disk like a table, and you can index it. The dashboard reads a few precomputed rows, with numbers as of the last `REFRESH`. Pick it for a heavy report that can be a few minutes late. If the numbers must include the latest transaction, use a view.

## 2. `REFRESH` blocks readers, `CONCURRENTLY` doesn't

```sql
CREATE MATERIALIZED VIEW daily_revenue AS
  SELECT date_trunc('day', paid_at) AS day, sum(amount) AS total FROM payment GROUP BY 1;
CREATE UNIQUE INDEX ON daily_revenue(day);            -- required for CONCURRENTLY
REFRESH MATERIALIZED VIEW CONCURRENTLY daily_revenue;
```

While a plain `REFRESH` runs, every `SELECT` on `daily_revenue` has to wait. With `CONCURRENTLY`, readers keep using the old data; in return it needs a unique index and is usually slower.

Both recompute everything. When `payment` gets too large, build your own summary table and update only the days that changed.

## 3. Views check base table permissions as the view owner

Grant staff access to a view that hides the salary column, and they can read the view without any rights on the base table. PostgreSQL checks the base table against the view owner's account, and row-level security follows that account too. To check the caller instead, set `security_invoker = true`, available since PostgreSQL 15.

## Follow-up questions

- **What else are views good for?** Keeping an old name working for old code while you change the table's structure.
- **Does MySQL have materialized views?** No; build a summary table and update it with a job.
- **Trap:** Wrapping a slow query in a view to make it faster. The view reruns that same query, so the time barely changes.
