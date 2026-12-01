---
title: "An API suddenly became slow — how do you investigate the SQL side?"
level: mid
access: pro
order: 550
subtopic: query-tuning
tags: [performance, troubleshooting, explain]
posts: [database-phan-3, sql-chay-the-nao-va-execution-plan]
related: [explain-vs-explain-analyze, planner-row-estimate-statistics, query-fast-in-psql-slow-in-java]
quiz:
  question: "An API suddenly gets slow. What is the most sensible first step for the SQL side?"
  options:
    - "Add an index on every `WHERE` column of the related queries"
    - "Check a trace to confirm the time is in the DB, not the pool or the code"
    - "Increase the connection pool size and keep watching"
    - "Run `VACUUM FULL` on every table the API reads"
  answer: 1
  why: "Trace first to learn whether the time is in the DB, waiting on the pool, or in code; then check for N+1 and read `EXPLAIN (ANALYZE, BUFFERS)`. Adding indexes or growing the pool before knowing the cause is guessing and can make things worse."
---

## Short answer

Go **from symptom to cause**: confirm the slowness is really in the DB (trace), check for **N+1**, find the costliest queries by **total time**, then `EXPLAIN (ANALYZE, BUFFERS)` with real parameters. In parallel ask **"what changed recently?"**.

```mermaid
flowchart TD
  T["Trace: DB,<br/>pool or code?"] --> N["Check N+1"]
  N --> S["Rank queries by<br/>total time"]
  S --> E["EXPLAIN ANALYZE, BUFFERS<br/>real parameters"]
  E -->|"plan is fine"| L["Locks, memory,<br/>bloat, resources"]
  E -->|"plan is bad"| F["Fix one thing,<br/>measure again"]
```

**3 points to say:**

1. **Trace first** to know whether it is the DB, the pool or the code; then check for **N+1**.
2. Rank queries by **total time**, read **`EXPLAIN (ANALYZE, BUFFERS)`**; ask **what changed recently** (deploys, data growth, statistics).
3. If the plan is fine, look at **locks, memory, bloat, resources**; change **one thing at a time** and measure again.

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

## Follow-up questions

- **How do you capture real plans in production?** `auto_explain` with a threshold, e.g. 500 ms.
- **How big should the InnoDB buffer pool be?** Big enough for the working set, typically 50–75% of RAM on a dedicated DB server.
- **Trap:** "Slow means add an index." The cause may be locks, N+1, an exhausted pool or statistics, nothing to do with indexes.
