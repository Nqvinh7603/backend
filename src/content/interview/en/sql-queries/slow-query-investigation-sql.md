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
  wrong:
    - "This is guessing before knowing whether the time is even in the DB. Extra indexes also slow every write."
    - "If the cause is a slow query or code holding connections, a bigger pool just pushes more load onto the DB."
    - "`VACUUM FULL` locks the table against reads and writes, so the API stalls completely. And nothing yet points to bloat."
---

## Short answer

Use a trace to see whether the time goes to the DB, to waiting for the pool or to code. Check for N+1, find the costliest query by total time, then read `EXPLAIN (ANALYZE, BUFFERS)`. Also ask what changed recently.

```mermaid
flowchart TD
  T["Trace: DB,<br/>pool or code?"] --> N["Check N+1"]
  N --> S["Rank queries by<br/>total time"]
  S --> E["EXPLAIN ANALYZE, BUFFERS<br/>real parameters"]
  E -->|"plan is fine"| L["Locks, memory,<br/>bloat, resources"]
  E -->|"plan is bad"| F["Fix one thing,<br/>measure again"]
```

**3 points to say:**

1. Trace first, then check N+1.
2. Rank queries by total time, read the plan.
3. Change one thing at a time, re-measure.

## 1. Read the trace to separate SQL, pool wait and code

Open the trace of the slow request itself (OpenTelemetry or an APM) and find the longest span. If it is SQL, carry on into the database. If the request waits a long time before its SQL starts and HikariCP shows high `pending`, it is queuing for a connection. When both are short, the time is in code.

## 2. N+1 makes one request send hundreds of identical queries

In the trace you see one list query followed by a long run of queries that differ only in `id`. JPA lazy loading is the usual source. Each query is fast, so the slow query log misses them. Merge them with `JOIN FETCH`, `@EntityGraph` or a single `IN (...)` query.

## 3. Find the costliest query with `pg_stat_statements`

```sql
SELECT query, calls, mean_exec_time, total_exec_time
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10;
```

Sort by total because a 2 ms query run 500,000 times costs 1,000 seconds, while a 3-second query run 10 times costs only 30. Run the top one through `EXPLAIN (ANALYZE, BUFFERS)` with real parameters, then look for full scans of big tables, `rows` estimates far off, very high `loops`, or sorts spilling to disk.

## 4. If the plan is good and it is still slow, check locks

Filter `pg_stat_activity` on `wait_event_type = 'Lock'`. A transaction someone forgot to commit holds a lock, an `ALTER TABLE` waits for it, and later queries queue behind the `ALTER`. Otherwise look at table bloat, DB CPU and I/O.

## Follow-up questions

- **How do you get real plans in production?** Turn on `auto_explain` with a threshold, say 500 ms.
- **What do you do after the fix?** Re-measure p95 and set an alert.
- **Trap:** Adding an index the moment something is slow. If the cause is a lock or an exhausted pool, the API stays slow and writes now cost more.
