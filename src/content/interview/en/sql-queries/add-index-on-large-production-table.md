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

Index the query that costs the most total time, and build it without blocking writes: `CREATE INDEX CONCURRENTLY` in PostgreSQL, online DDL or gh-ost in MySQL.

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

## 1. Picking the query from `pg_stat_statements`

A report that takes 40 seconds and runs three times a day costs 120 seconds. A payment lookup takes only 5 ms but runs 2 million times, which costs 10,000 seconds. The second one deserves attention first, so rank by total time.

Try the index on staging with a similar amount of data and compare `EXPLAIN ANALYZE` before and after. Every extra index makes writes a little slower.

## 2. Building with `CREATE INDEX CONCURRENTLY` in PostgreSQL

```sql
SET lock_timeout = '5s';
CREATE INDEX CONCURRENTLY idx_payment_ref ON payment (provider_ref);
-- fails midway: index INVALID → DROP INDEX CONCURRENTLY and retry
```

It can't run inside a transaction, so give it its own Flyway migration. It also has to wait for older transactions to finish; if a wait passes 5 seconds, the command is cancelled and may leave an INVALID index. Check `pg_stat_activity` before you start.

For a unique index, clean up duplicates first. A single duplicate pair makes the build fail.

## 3. Online DDL and gh-ost in MySQL

`ALGORITHM=INPLACE, LOCK=NONE` allows writes during the build and needs only a brief metadata lock. The downside is that replicas have to replay the whole statement, so they can fall far behind. For 200 million rows with replicas serving reads, use gh-ost: it copies rows gradually into a new table and slows down when replicas lag.

## Follow-up questions

- **Why `lock_timeout`?** When DDL that needs a strong lock, such as `ALTER TABLE`, is waiting, every query after it waits too. A short timeout gives up early so you can retry.
- **How do you drop an unused index safely?** `DROP INDEX CONCURRENTLY`; MySQL 8 has invisible indexes, so you can hide it first.
- **Trap:** Running `CONCURRENTLY` and never checking the result. If it failed, the INVALID index helps no query but can still slow down writes.
