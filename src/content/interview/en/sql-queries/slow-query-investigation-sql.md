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

Go **from symptom to cause**: **trace** to see whether time goes to the DB, pool waits or code; check for **N+1**; find the costliest queries by **total time**; then read `EXPLAIN (ANALYZE, BUFFERS)`. Always ask **"what changed recently?"**.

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

## 1. Where is the time really going?

Like a slow car: check for traffic, an empty tank or engine trouble before replacing the tires.

A trace (OpenTelemetry, APM) splits time into: **SQL** running long, **waiting for the connection pool** (high HikariCP `pending`), or **code** (mapping data, calling other services).

## 2. Is it N+1?

One request runs **1 list query + N detail queries**, usually from JPA lazy loading. Sign: hundreds of identical queries per request. Fix with `JOIN FETCH`, `@EntityGraph` or a single `IN (...)` query.

## 3. How do you find the costliest query?

```sql
SELECT query, calls, mean_exec_time, total_exec_time
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10;
```

In the plan, look for: full scans of big tables, `rows` estimates far off, huge `loops`, sorts spilling to disk.

## 4. What if the plan looks fine?

Check **locks** (`pg_stat_activity` with `wait_event_type = 'Lock'`), table bloat, DB CPU and I/O. One transaction someone forgot to commit can block a whole table.

## Follow-up questions

- **Capturing real plans in production?** `auto_explain` with a threshold, say 500 ms.
- **After the fix?** Re-measure p95, add an alert to catch it earlier next time.
- **Trap:** "Slow means add an index." The cause may be locks, N+1, an exhausted pool or stale statistics.
