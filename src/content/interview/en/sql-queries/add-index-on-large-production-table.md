---
title: "How do you decide on and add an index (even unique) to a 200-million-row production table?"
level: senior
access: max
order: 490
subtopic: indexes
tier: extended
tags: [index, production, migration, flyway]
posts: [explain-analyze-postgres-thuc-hanh, index-ben-trong-b-tree-clustered-heap]
related: [how-database-index-works-btree, sql-find-delete-duplicate-rows, slow-query-investigation-sql, composite-index-leftmost-prefix]
quiz:
  question: "PostgreSQL, a 200-million-row table under constant writes. What is the safest way to add a new index?"
  options:
    - "A plain `CREATE INDEX` off-peak, since it only blocks reads, not writes"
    - "Build the index on a replica and fail over, since the primary cannot index online"
    - "`CREATE INDEX CONCURRENTLY` with `lock_timeout`; if it fails, `DROP INDEX CONCURRENTLY`"
    - "`CREATE INDEX` inside a transaction and `ROLLBACK` if it is slow, so there is no risk"
  answer: 2
  why: "`CONCURRENTLY` does not block writes while building; a failed build leaves an INVALID index to drop and retry. A plain `CREATE INDEX` still allows reads but blocks every INSERT/UPDATE/DELETE for the whole build."
  wrong:
    - "The reverse: a plain `CREATE INDEX` still allows reads but blocks every INSERT/UPDATE/DELETE until the build ends."
    - "A physical replica is read-only and cannot have its own index. The primary can build online with `CONCURRENTLY`."
    - "Writes are still blocked and requests hang during the build. `ROLLBACK` only discards the index, not that downtime."
---

## Short answer

Pick the index with **data** (the queries costing the most total time), then build it **without blocking writes**: `CREATE INDEX CONCURRENTLY` in PostgreSQL, online DDL or gh-ost in MySQL.

```mermaid
flowchart TD
  A["Queries with highest<br/>total time"] --> B["EXPLAIN ANALYZE<br/>on real data"]
  B --> C["CREATE INDEX<br/>CONCURRENTLY"]
  C -->|"success"| D["Watch lag,<br/>write latency"]
  C -->|"failed, INVALID"| E["DROP INDEX<br/>CONCURRENTLY"]
```


**3 points to say:**

1. Choose by total time, verify with `EXPLAIN ANALYZE`.
2. PostgreSQL: `CONCURRENTLY` plus `lock_timeout`.
3. Watch it run, keep a rollback plan.

## 1. What do you base the decision on?

Like fixing roads: fix the stretch with the most traffic jams across the day, not the one with a single long jam.

- Take queries from `pg_stat_statements`, ranked by **calls × time**.
- Try the index on staging with real-sized data and compare `EXPLAIN ANALYZE` before and after.
- Remember: every index makes writes a bit slower.

## 2. How do you build it in PostgreSQL?

```sql
SET lock_timeout = '5s';
CREATE INDEX CONCURRENTLY idx_payment_ref ON payment (provider_ref);
-- fails midway: index INVALID → DROP INDEX CONCURRENTLY and retry
```

- Not inside a transaction (keep it out of a normal Flyway migration).
- One long-running transaction will block it.
- Unique index: clean up duplicates first.

## 3. And MySQL?

| Method | Writes while building | Note |
|---|---|---|
| `ALGORITHM=INPLACE, LOCK=NONE` | Yes | Still needs a brief metadata lock |
| gh-ost / pt-osc | Yes | Copies to a new table, avoids replica lag |

## Follow-up questions

- **Why `lock_timeout`?** DDL waiting for a lock blocks every query queued behind it; a short timeout gives up early so you can retry.
- **Dropping an unused index safely?** `DROP INDEX CONCURRENTLY`; MySQL 8 has invisible indexes to try hiding it first.
- **Trap:** "`CONCURRENTLY` has no risk." It is slower, uses I/O and can leave an INVALID index.
