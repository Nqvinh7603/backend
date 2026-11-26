---
title: "How do you decide on and add an index (even unique) to a 200-million-row production table?"
level: senior
access: pro
order: 370
tags: [index, production, migration]
posts: [explain-analyze-postgres-thuc-hanh, index-ben-trong-b-tree-clustered-heap]
related: [how-database-index-works-btree, sql-find-delete-duplicate-rows, slow-query-investigation-sql]
---

## Short answer

Decide on evidence: which query is slow, how often it runs, the plan before and after on a realistic copy of the data, and the extra write cost. Build it without blocking writes: `CREATE INDEX CONCURRENTLY` in PostgreSQL, `ALGORITHM=INPLACE, LOCK=NONE` or gh-ost/pt-osc in MySQL, off-peak, watching replication lag, with a cleanup plan if it fails.

## Deep dive

**Deciding:**

1. Pull queries from `pg_stat_statements` / the slow query log and rank by *total* time (calls × mean), not just the slowest query.
2. Try the index on staging with production-sized data (or `hypopg` for hypothetical indexes) and compare `EXPLAIN ANALYZE`.
3. Check whether it duplicates or can merge with an existing index; weigh the table's write rate.

**Executing on PostgreSQL:**

```sql
SET lock_timeout = '5s';
CREATE UNIQUE INDEX CONCURRENTLY uq_payment_ref ON payment (provider_ref);
-- If it fails midway → the index is INVALID and must be cleaned up:
-- DROP INDEX CONCURRENTLY uq_payment_ref;
```

`CONCURRENTLY` scans the table twice, waits for all older transactions to finish (one transaction idle all day will block it), and can't run inside a transaction block — so keep it out of regular Flyway migrations or mark it non-transactional. For **unique** indexes, clean duplicates first; if new duplicates slip in during the build, the index ends up INVALID.

**MySQL 8:** online DDL allows concurrent writes but still takes a brief metadata lock at start and end — a long query holding the MDL makes every later query queue behind it. On replicas, DDL applies serially and causes lag; gh-ost avoids that by copying the table via the binlog.

**Monitoring:** I/O, CPU, replication lag, `pg_stat_progress_create_index`. Afterwards confirm the plan uses the index and watch write latency.

## Tips & follow-ups

- Mentioning `lock_timeout` and long transactions blocking DDL signals hands-on experience.
- Follow-up: "How do you drop an unneeded index?" → `DROP INDEX CONCURRENTLY`; MySQL 8 has invisible indexes to test before dropping.
- Always have a rollback plan and someone on call during the change.
- **Common misconception:** "`CONCURRENTLY` is risk-free" — it's slower, I/O-heavy, can leave an INVALID index and is still blocked by long transactions.
