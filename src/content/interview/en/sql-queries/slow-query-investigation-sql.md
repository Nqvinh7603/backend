---
title: "An API suddenly became slow — how do you investigate the SQL side?"
level: mid
access: pro
order: 420
tags: [performance, troubleshooting, explain]
posts: [database-phan-3, sql-chay-the-nao-va-execution-plan]
related: [explain-vs-explain-analyze, planner-row-estimate-statistics, query-fast-in-psql-slow-in-java]
---

## Short answer

Go from symptom to cause: confirm the time is in the database (APM, tracing), find the most expensive SQL by total time (`pg_stat_statements`, slow query log), check the number of queries per request (N+1), then `EXPLAIN (ANALYZE, BUFFERS)` that statement with real parameters. In parallel, look for what *changed*: a new deploy, data growth, locks, statistics, server resources.

## Deep dive

**1. Narrow it down:** tracing (OpenTelemetry, APM) shows whether time is spent in the DB, waiting for a pool connection, or in code. Waiting for the pool (high HikariCP `pending`) is a different problem from a slow query.

**2. N+1:** one request issues 1 query for a list plus N queries for details — typically JPA lazy loading. Symptom: hundreds of identical queries per request. Fix: `JOIN FETCH`, `@EntityGraph`, batch fetching, or one `IN (...)` query.

**3. Find the query:**

```sql
SELECT query, calls, mean_exec_time, total_exec_time
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10;
```

**4. Analyse the plan:** Seq Scan on a big table, misestimated rows, a nested loop with huge `loops`, a `Sort` spilling to disk (`external merge`), high `Heap Fetches`.

**5. Not a plan problem:**

- **Locks:** `pg_stat_activity` with `wait_event_type = 'Lock'`, `pg_blocking_pids()`; MySQL `performance_schema.data_lock_waits`. One transaction left uncommitted can block a whole table.
- **Memory:** a falling cache hit ratio. For InnoDB the buffer pool should hold the working set (typically 50–75% of RAM on a dedicated DB server); signs it's too small: `Innodb_buffer_pool_reads` growing relative to `read_requests`, hit ratio below 99%, high read I/O.
- **Bloat**, autovacuum falling behind, saturated I/O or CPU.

**6. Fix and verify:** change one thing at a time, re-measure p95, add a performance test or an alert.

## Tips & follow-ups

- The first question is always "what changed recently?".
- Enable `auto_explain` with a threshold (e.g. 500 ms) to capture real plans in production.
- Ranking by total time instead of the slowest query is a senior point.
- **Common misconception:** "slow means add an index" — the cause may be locks, N+1, an exhausted pool or statistics, unrelated to indexes.
