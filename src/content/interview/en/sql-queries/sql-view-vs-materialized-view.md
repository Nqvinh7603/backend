---
title: "How do views and materialized views differ, and what should you watch when using views for access control?"
level: mid
access: pro
order: 1100
tags: [view, materialized-view, postgresql, mysql]
posts: [json-ddl-online-kieu-du-lieu-va-view]
related: [atomic-counters-and-aggregated-metrics, online-ddl-schema-migration-production]
---

## Short answer

A regular view stores only the query; every read reruns it against the base tables, so it is always fresh but not faster. A materialized view (PostgreSQL has them, MySQL does not) stores the result, so reads are fast but stale until the next `REFRESH`. When using views for access control, remember a view runs with its owner's privileges by default, so someone granted only the view can still read the base table through it.

## Deep dive

### MySQL: MERGE vs TEMPTABLE

- **MERGE**: merges the user's query into the view definition and runs it on the base tables, so indexes apply.
- **TEMPTABLE**: materializes the view into a temp table first, then filters; required when the view has `GROUP BY`, `DISTINCT`, aggregates, `LIMIT`, `UNION`. Outer `WHERE` conditions may not be pushed in (since 8.0.22 they can be for grouped columns, but not through JOINs), so an aggregate view over a big table can be very slow.

### PostgreSQL materialized views

```sql
CREATE MATERIALIZED VIEW daily_revenue AS
  SELECT date_trunc('day', paid_at) AS day, sum(amount) AS total
  FROM payment GROUP BY 1;
CREATE UNIQUE INDEX ON daily_revenue(day);       -- required for CONCURRENTLY
REFRESH MATERIALIZED VIEW CONCURRENTLY daily_revenue;
```

A plain `REFRESH` takes `ACCESS EXCLUSIVE`, blocking readers. `CONCURRENTLY` does not block readers but needs a unique index without `WHERE`, and is slower because it diffs old and new rows. There is no incremental refresh; for large data build your own batch-updated summary table or use TimescaleDB continuous aggregates.

### Views as an access-control layer

- By default the view checks privileges as its owner — intentional, but a hole if not deliberate.
- PG 15+: `security_invoker = true` checks the caller's privileges.
- `security_barrier` prevents user-written functions (cheap ones that run before the filter) from seeing filtered-out rows.
- For row-level filtering (multi-tenant), consider Row-Level Security.

## Tips & follow-ups

- Follow-up: "Does a view make queries faster?" — no, except a materialized view.
- Senior point: views are useful as a compatibility layer during schema changes (keep the old name while migrating).
- Schedule refreshes and monitor their duration; refreshes growing too long signal it is time for an incrementally updated summary table.
- **Common misconception:** views store data, or `REFRESH` does not affect readers.
