---
title: "A query is fast in psql but slow from the Java application. What could cause it?"
level: senior
access: pro
order: 430
tags: [performance, jdbc, prepared-statement]
posts: [sql-chay-the-nao-va-execution-plan]
related: [slow-query-investigation-sql, planner-row-estimate-statistics, why-index-not-used-sargable-query]
---

## Short answer

The two are usually *not really the same query*. Top suspects: prepared statements with a generic plan (PostgreSQL switches to a generic plan after 5 executions, which isn't tuned for skewed values), parameter type casts that disable an index (JDBC sending `varchar`/`numeric` that differs from the column type), and a different environment (transaction, `search_path`, timezone, `work_mem`, warm vs cold cache). Then there's latency outside the DB: waiting for the pool, fetching and mapping thousands of rows.

## Deep dive

**Generic plans:** the PostgreSQL JDBC driver switches to server-side prepared statements after `prepareThreshold = 5` uses. From the 6th execution, if the generic plan isn't much costlier than the average custom plan, PostgreSQL uses it — a plan that doesn't know the parameter values. With skewed columns (`status = 'PENDING'` is 0.1%, `'DONE'` is 99%), the generic plan may choose a Seq Scan for every value. Reproduce in psql with `PREPARE` + six `EXECUTE`s, or test with `plan_cache_mode = force_custom_plan`.

**Parameter types:** Hibernate binding a `String` for a `uuid`/`bigint` column, or MySQL comparing a `varchar` column with a numeric parameter → a cast on the column and the index is skipped. Check the logged parameters and plan with `$1::type` exactly as the driver sends it. MySQL also has the charset/collation mismatch trap between connection and column.

**Environment:**

- psql runs one standalone statement; the app runs inside a long transaction and may wait on locks.
- Per-role/database `SET`s differ (`work_mem`, `statement_timeout`).
- The app's first run hits a cold cache; your psql test runs warm.

**Outside the DB:** time waiting in `getConnection()`, Hibernate entity hydration, N+1 lazy loading, and the PostgreSQL JDBC default `fetchSize` loading the *entire* result into memory.

The precise way to investigate: enable `auto_explain` (with `log_analyze`) to capture the *real* plan of the application's query and cross-check with `pg_stat_statements`.

## Tips & follow-ups

- Knowing the 5-execution threshold and generic plans is a senior differentiator.
- Follow-up: "How do you fix it?" → `plan_cache_mode` per role/query, split queries for skewed values, partial indexes, correct parameter types.
- Use tracing to make sure the time is really spent in the DB.
- **Common misconception:** "same SQL text, same plan" — parameters, data types and prepare mode can change the plan entirely.
