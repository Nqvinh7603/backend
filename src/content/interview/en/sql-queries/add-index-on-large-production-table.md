---
title: "How do you decide on and add an index (even unique) to a 200-million-row production table?"
level: senior
access: pro
order: 480
subtopic: indexes
tags: [index, production, migration]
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
---

## Short answer

Decide with **evidence** (the queries with the highest total time, plans before/after on real-sized data), then build the index **without blocking writes**: `CREATE INDEX CONCURRENTLY` in PostgreSQL, online DDL or gh-ost in MySQL.

```mermaid
flowchart TD
  A["Queries with highest<br/>total time"] --> B["EXPLAIN ANALYZE<br/>on real data"]
  B --> C["CREATE INDEX<br/>CONCURRENTLY"]
  C -->|"success"| D["Watch lag,<br/>write latency"]
  C -->|"failed, INVALID"| E["DROP INDEX<br/>CONCURRENTLY"]
```

**3 points to say:**

1. Pick indexes by **total query time**, verify with `EXPLAIN ANALYZE` on real data, and count the **write cost**.
2. PostgreSQL: **`CONCURRENTLY` + `lock_timeout`**; if it fails, `DROP INDEX CONCURRENTLY`; for a unique index, **clean duplicates first**.
3. MySQL: **online DDL still needs an MDL**, gh-ost avoids replica lag; run off-peak with a **rollback plan** ready.

## 1. What evidence decides whether to add an index?

1. Pull queries from `pg_stat_statements` or the slow query log and rank by **total time** (calls × mean), not just the slowest query.
2. Try the index on staging with production-sized data, or with `hypopg` (hypothetical indexes), and compare `EXPLAIN ANALYZE`.
3. Check whether it duplicates or can merge with an existing index, and how write-heavy the table is.

## 2. How do you build it in PostgreSQL?

```sql
SET lock_timeout = '5s';
CREATE UNIQUE INDEX CONCURRENTLY uq_payment_ref ON payment (provider_ref);
-- Fails halfway: the index is left INVALID and must be cleaned up
-- DROP INDEX CONCURRENTLY uq_payment_ref;
```

- **Scans the table twice** and waits for every older transaction to finish: one transaction stuck all day blocks it.
- **Can't run inside a transaction block**: keep it out of ordinary Flyway migrations or mark it non-transactional.
- **Unique**: clean up duplicates first; a new duplicate during the build leaves the index INVALID.

## 3. And MySQL?

| Method | Concurrent writes | Note |
|---|---|---|
| `ALGORITHM=INPLACE, LOCK=NONE` | Yes | Still needs a short metadata lock (MDL) at start and end |
| gh-ost / pt-osc | Yes | Copies the table alongside, renames at the end; avoids replica lag |

A long query holding the MDL makes every later query **queue up** behind the DDL.

## 4. What do you watch while it runs?

- I/O, CPU, **replication lag**, progress in `pg_stat_progress_create_index`.
- Afterwards: does the plan use the index, did write latency go up.
- Someone on call and a rollback plan.

## Follow-up questions

- **How do you drop an unused index safely?** `DROP INDEX CONCURRENTLY`; MySQL 8 has invisible indexes to try hiding it first.
- **Why mention `lock_timeout`?** DDL waiting for a lock blocks every query queued behind it; a short timeout gives up early so you can retry.
- **Trap:** "`CONCURRENTLY` is risk-free." It's slower, costs I/O, can leave an INVALID index and is still blocked by long transactions.

::::deep[MDL, replicas and migration tools]
On a MySQL replica, DDL is applied serially, so a long index build causes matching lag; gh-ost reads the binlog to copy changes into a shadow table, so the replica only sees small DML statements. With Flyway, a migration containing `CREATE INDEX CONCURRENTLY` has to run outside a transaction (configure that file as non-transactional). In PostgreSQL, the progress of each phase (table scan, sort, waiting for old transactions) is visible in `pg_stat_progress_create_index`.
::::
