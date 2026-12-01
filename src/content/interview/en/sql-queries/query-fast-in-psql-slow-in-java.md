---
title: "A query is fast in psql but slow from the Java application. What could cause it?"
level: senior
access: pro
order: 570
subtopic: query-tuning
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
---

## Short answer

The two queries are usually **not really the same**. The top three suspects: the prepared statement's **generic plan**, a **wrong parameter type** that loses the index, and a **different environment**; plus time spent **outside the DB** (pool wait, fetching, mapping rows).

```mermaid
flowchart TD
  J["Slow in Java,<br/>fast in psql"] --> G["Generic plan<br/>around call ~10"]
  J --> T["Wrong parameter type<br/>loses index"]
  J --> E["Different environment<br/>transaction, settings, cache"]
  J --> O["Outside DB: pool wait,<br/>fetch, mapping"]
```

**3 points to say:**

1. pgjdbc prepares server-side from the 5th run, PostgreSQL adds 5 custom plans: a **generic plan** can take over around **call ~10**.
2. A **wrong parameter type** casts the column and **loses the index**; also check the environment: transaction, settings, cache.
3. **Measure with a trace** to be sure the time is in the DB, not pool waits or row mapping.

## 1. What's a generic plan?

pgjdbc switches to a **named server-side prepared statement** at the 5th execution (`prepareThreshold = 5`). PostgreSQL then uses custom plans for the first 5 executions of that statement; from the 6th, if the generic plan isn't much costlier than the average custom plan, it uses the **generic plan**: one that doesn't know the parameter values. So from Java, a plan flip usually shows up around **the ~10th call**.

With a skewed column (`status = 'PENDING'` is 0.1%, `'DONE'` is 99%), the generic plan may pick a **Seq Scan for every value**.

```sql
PREPARE q(text) AS SELECT * FROM orders WHERE status = $1;
EXECUTE q('PENDING');   -- run 6 times to see the plan change
SET plan_cache_mode = force_custom_plan;   -- try forcing custom plans
```

## 2. How do parameter types defeat the index?

- Hibernate binds a `String` for a `uuid` or `bigint` column; MySQL compares a `varchar` column with a numeric parameter. The database **casts the column**, and the index is skipped.
- MySQL also has the **charset/collation** trap when the connection and column differ.
- Check the parameter log, then run the plan with `$1::type` exactly as the driver sends it.

## 3. How does the environment differ?

| psql | Application |
|---|---|
| A single statement | Inside a long transaction, maybe waiting on locks |
| Your own settings | Per-role/database `SET` (`work_mem`, `statement_timeout`) |
| Warm cache | Cold cache on first run |

## 4. Where is the time outside the DB?

- Waiting for `getConnection()` from the pool.
- Hibernate hydrating entities, **N+1** lazy loading.
- pgjdbc's default `fetchSize` **loads the whole result** into memory.

## Follow-up questions

- **How do you get the real plan of the app's query?** Enable `auto_explain` (with `log_analyze`) and cross-check `pg_stat_statements`.
- **How do you fix it?** `plan_cache_mode` per role/query, split queries by skewed values, partial indexes, bind the right types.
- **Trap:** "Same SQL, same plan." Parameters, data types and prepare mode can make the plan completely different.
