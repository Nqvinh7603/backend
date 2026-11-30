---
title: "A query is fast in psql but slow from the Java application. What could cause it?"
level: senior
access: pro
order: 570
subtopic: query-tuning
tags: [performance, jdbc, prepared-statement]
posts: [sql-chay-the-nao-va-execution-plan]
related: [slow-query-investigation-sql, planner-row-estimate-statistics, why-index-not-used-sargable-query]
---

## Short answer

The two queries are usually **not really the same**. Top suspects: the prepared statement's **generic plan** (not tuned for skewed values), **wrong parameter types** that defeat the index, and a **different environment** (transaction, settings, cache). Then there's time **outside the DB**: waiting for the pool, fetching and mapping thousands of rows.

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

## Summary

- "The same SQL" often differs in parameters, types and prepare mode.
- pgjdbc prepares server-side at the 5th call, PostgreSQL adds 5 custom-plan runs: the plan may flip around the ~10th call.
- Wrong parameter types cast the column and lose the index.
- Check the environment: transaction, settings, cache.
- Trace to confirm the time is actually in the DB.

## Follow-up questions

- **How do you get the real plan of the app's query?** Enable `auto_explain` (with `log_analyze`) and cross-check `pg_stat_statements`.
- **How do you fix it?** `plan_cache_mode` per role/query, split queries by skewed values, partial indexes, bind the right types.
- **Trap:** "Same SQL, same plan." Parameters, data types and prepare mode can make the plan completely different.
