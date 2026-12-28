---
title: "A query is fast in psql but slow from the Java application. What could cause it?"
level: senior
access: max
order: 570
subtopic: query-tuning
tier: extended
tags: [performance, jdbc, prepared-statement]
posts: [sql-chay-the-nao-va-execution-plan]
related: [slow-query-investigation-sql, planner-row-estimate-statistics, why-index-not-used-sargable-query]
quiz:
  question: "The same query takes 5 ms in psql; from the Java app the first few calls are fast too, then it gets much slower from around the 10th call. Top suspect?"
  options:
    - "The prepared statement switched to a generic plan, no longer tuned to the parameters"
    - "The JVM has not finished JIT, so later calls fall back to the interpreter"
    - "The database cache fills up after 10 calls, so it reads from disk"
    - "HikariCP closes the connection after 10 uses and reopens it"
  answer: 0
  why: "pgjdbc prepares server-side from the 5th call, and PostgreSQL tries 5 custom plans before it may switch to a generic plan around call ~10. A generic plan does not know the parameter values, so it can pick the wrong index or join type; JIT only makes things faster."
  wrong:
    - "JIT only makes code faster the more it runs. It cannot explain a sharp slowdown from the 10th call."
    - "The database cache keeps frequently read pages. Re-running the same query only makes the cache warmer."
    - "HikariCP does not count uses. Connections are retired by time (`maxLifetime`), not after 10 uses."
---

## Short answer

The two runs usually differ somewhere: a prepared statement's generic plan, a wrongly typed parameter that loses the index, a different environment, or time spent outside the database.

```mermaid
flowchart TD
  J["Slow in Java,<br/>fast in psql"] --> G["Generic plan<br/>around call ~10"]
  J --> T["Wrong parameter type<br/>loses index"]
  J --> E["Different environment<br/>transaction, settings, cache"]
  J --> O["Outside DB: pool wait,<br/>fetch, mapping"]
```

**3 points to say:**

1. The plan can change around the 10th call.
2. Wrong parameter types lose the index.
3. Trace before concluding.

## 1. PostgreSQL switches to a generic plan around the 10th call

The first nine calls take 5 ms, then from the 10th it gets much slower. That number comes from two counters, one after the other:

- From the 5th execution, pgjdbc turns the query into a server-side prepared statement.
- PostgreSQL plans the first 5 executions of that statement for their actual parameters. From the 6th it uses a generic plan, if that shared plan isn't much costlier.

A generic plan doesn't know the parameter values. If `status` is 0.1% `'PENDING'` and 99% `'DONE'`, it may scan the whole table even when you ask for `'PENDING'`. Force per-value plans to check:

```sql
SET plan_cache_mode = force_custom_plan;   -- try forcing per-value plans
```

## 2. Sending `BigDecimal` for a `bigint` column loses the index

`BigDecimal` reaches PostgreSQL as `numeric`. To compare, the database casts the `bigint` column to `numeric`, and the index on that column no longer applies. MySQL does the same when a `varchar` column is compared with a number. Look at the parameter log, then run `EXPLAIN` with the exact types the driver sends.

## 3. Waiting for the pool, for locks and for row mapping

Psql times one standalone statement, usually on a warm cache. In the application the same statement may sit in a long transaction and wait for a lock. There is also the wait for a pooled connection and the mapping of rows to objects, sometimes with N+1 on top. A trace shows which part takes the time.

## Follow-up questions

- **How do you get the real plan of the app's query?** Enable `auto_explain` and cross-check with `pg_stat_statements`.
- **How do you fix it?** Send correctly typed parameters, set `plan_cache_mode` for that query, or add a partial index.
- **Trap:** Pasting the SQL into psql, seeing it run fast and clearing the database of blame. Parameters, data types and prepare mode can each change the plan completely.
