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

The two queries are usually **not really the same**. Top suspects: the prepared statement's **generic plan**, **wrong parameter types** that disable an index, a **different environment**, and time spent **outside the DB**.

```mermaid
flowchart TD
  J["Slow in Java,<br/>fast in psql"] --> G["Generic plan<br/>around call ~10"]
  J --> T["Wrong parameter type<br/>loses index"]
  J --> E["Different environment<br/>transaction, settings, cache"]
  J --> O["Outside DB: pool wait,<br/>fetch, mapping"]
```



**3 points to say:**

1. A generic plan kicks in around call ~10.
2. Wrong parameter types disable indexes.
3. Trace before concluding.

## 1. What is a generic plan?

Like a tailor sewing one size for every customer: convenient, but some customers don't fit.

- pgjdbc switches to a **server-side prepared statement** from the 5th execution.
- PostgreSQL plans the first 5 executions of that statement individually; from the 6th, if a shared plan isn't much costlier, it uses a **generic plan**: one that **doesn't know the parameter values**.
- So from Java the plan often changes around **call ~10**. With skewed columns (`'PENDING'` 0.1%, `'DONE'` 99%), the generic plan may scan the whole table for every value.

```sql
SET plan_cache_mode = force_custom_plan;   -- try forcing per-value plans
```

## 2. How do parameter types disable an index?

The app sends a `BigDecimal` (`numeric`) for a `bigint` column, or MySQL compares a `varchar` column with a number: the database **casts the column**, and the index is skipped. Check the parameter log, then run the plan with the exact types the driver sends.

## 3. What else differs?

| psql | Application |
|---|---|
| A single statement | inside a long transaction, may wait on locks |
| Warm cache | cold cache |
| Only the SQL is timed | plus pool waits, row mapping, N+1 |

## Follow-up questions

- **Getting the real plan of the app's query?** Enable `auto_explain`, cross-check `pg_stat_statements`.
- **How do you fix it?** `plan_cache_mode` for that query, a partial index, or send correctly typed parameters.
- **Trap:** "Same SQL, same plan." Parameters, data types and prepare mode can change the plan completely.
