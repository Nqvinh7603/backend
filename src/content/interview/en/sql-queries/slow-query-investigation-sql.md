---
title: "An API suddenly became slow — how do you investigate the SQL side?"
level: mid
access: pro
order: 550
subtopic: query-tuning
tags: [performance, troubleshooting, explain]
posts: [database-phan-3, sql-chay-the-nao-va-execution-plan]
related: [explain-vs-explain-analyze, planner-row-estimate-statistics, query-fast-in-psql-slow-in-java]
---

## Short answer

Go **from symptom to cause**: confirm the slowness really is in the DB (traces), find the costliest queries by **total time**, check for **N+1**, then `EXPLAIN (ANALYZE, BUFFERS)` with real parameters. In parallel ask **"what changed recently?"**: a deploy, data growth, locks, statistics, resources.

## 1. Where is the time really spent?

Traces (OpenTelemetry, APM) split the time into:

- **DB**: the SQL takes long.
- **Waiting for the connection pool**: high HikariCP `pending`, a completely different problem.
- **Code**: mapping data, calling other services.

## 2. Is it N+1?

One request issues **1 list query + N detail queries**, usually from JPA lazy loading. Sign: hundreds of identical queries per request. Fix with `JOIN FETCH`, `@EntityGraph`, batch fetching, or one `IN (...)` query.

## 3. How do you find the costliest queries?

```sql
SELECT query, calls, mean_exec_time, total_exec_time
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10;
```

In the plan, look for: a **Seq Scan** on a big table, misestimated `rows`, a nested loop with huge `loops`, a `Sort` spilling to disk (`external merge`), high `Heap Fetches`.

## 4. What if the plan looks fine?

| Cause | How you see it |
|---|---|
| Locks | `pg_stat_activity` with `wait_event_type = 'Lock'`, `pg_blocking_pids()`; MySQL `performance_schema.data_lock_waits` |
| Not enough memory | Cache hit ratio < 99%, `Innodb_buffer_pool_reads` rising relative to `read_requests` |
| Bloat, autovacuum falling behind | `pg_stat_user_tables`, table size growing oddly |
| Saturated resources | DB server CPU, I/O |

One transaction that never commits can block a whole table.

## 5. What after the fix?

**Change one thing at a time**, measure p95 again, and add a performance test or alert so you catch it earlier next time.

## Summary

- Trace first: DB, pool or code?
- Check for N+1.
- Rank queries by total time, read `EXPLAIN (ANALYZE, BUFFERS)`.
- Not the plan: locks, memory, bloat, resources.
- Change one thing, measure again.

## Follow-up questions

- **How do you capture real plans in production?** `auto_explain` with a threshold, e.g. 500 ms.
- **How big should the InnoDB buffer pool be?** Big enough for the working set, typically 50–75% of RAM on a dedicated DB server.
- **Trap:** "Slow means add an index." The cause may be locks, N+1, an exhausted pool or statistics, nothing to do with indexes.
