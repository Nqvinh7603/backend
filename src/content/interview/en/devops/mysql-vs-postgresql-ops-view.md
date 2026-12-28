---
status: hidden
title: "From an operator's view, how do MySQL and PostgreSQL differ: connections, cleanup, backups and upgrades?"
level: mid
access: pro
order: 1720
subtopic: db-ops
tags: [postgresql, mysql, operations, database]
posts: [backup-restore-postgresql-khoi-phuc-duoc]
related: [database-users-least-privilege, hikaricp-pool-sizing, aws-rds-multi-az-vs-read-replica]
quiz:
  question: "A PostgreSQL table gets constant UPDATEs; the row count is flat but disk use keeps growing. First suspect?"
  options:
    - "PostgreSQL's binlog has not been purged"
    - "The index is corrupt and needs a daily `REINDEX`"
    - "The disk is fragmented and needs OS defragmentation"
    - "Autovacuum is falling behind, so old rows (dead tuples) are not cleaned"
  answer: 3
  why: "A PostgreSQL UPDATE writes a new row version; the old one becomes a dead tuple waiting for vacuum. If autovacuum is slow or blocked by a long transaction, the table bloats. Binlog is a MySQL concept."
  wrong:
    - "PostgreSQL has no binlog; it has WAL, which is recycled after checkpoints rather than growing with one table."
    - "A corrupt index gives wrong results or errors, not steady disk growth; index bloat itself comes from dead tuples."
    - "Filesystem fragmentation uses no extra space; the space goes to old row versions kept inside the table's own files."
---

## Short answer

PostgreSQL spends a process on every connection and needs vacuum to clean up old rows. MySQL uses threads and cleans up with purge.

| Task | PostgreSQL | MySQL (InnoDB) |
| --- | --- | --- |
| Connections | process, default 100 | thread, default 151 |
| Old-row cleanup | autovacuum | undo-log purge |
| Physical backup | `pg_basebackup` + WAL | XtraBackup + binlog |
| Major upgrade | `pg_upgrade` or dump/restore | usually in place |

**3 points to say:**

1. PostgreSQL needs a pool because connections are expensive.
2. Watch autovacuum and bloat.
3. A PostgreSQL major upgrade needs a plan.

## 1. Connections: PostgreSQL uses processes, MySQL uses threads

Ten pods, each with a pool of 20, add up to 200 connections, above the default limit of either database. On PostgreSQL they are 200 processes on the DB machine, each with its own memory, so you shrink the app pools or put PgBouncer in between to let many clients share a few connections.

MySQL opens 200 threads inside one process, which is lighter, though each thread still needs its own buffers.

## 2. Cleaning up old rows: autovacuum and purge

Each UPDATE in PostgreSQL writes a new row version, and the old one (a dead tuple) stays in the table until autovacuum gets to it. If cleanup falls behind, the table bloats and takes more disk. Check `n_dead_tup` and `last_autovacuum` in `pg_stat_user_tables`.

MySQL updates in place and keeps the old version in the undo log. There you watch `History list length` in `SHOW ENGINE INNODB STATUS`.

On both, the culprit is usually a transaction left open too long. Alert on any that run past a few minutes.

## 3. Logical backups and replication

For a logical backup use `pg_dump` or `mysqldump --single-transaction`. Without that flag, a MySQL dump can be inconsistent between tables. For replicas, PostgreSQL usually streams WAL, so the replica must run the same major version; MySQL sends the binlog.

## Follow-up questions

- **Default isolation?** Read Committed on PostgreSQL, Repeatable Read on MySQL.
- **What if vacuum is blocked for very long?** Transaction IDs run low. Near the limit of about 2 billion, PostgreSQL stops accepting writes. Monitor `age(datfrozenxid)`.
- **Trap:** Raising `max_connections` to 2000 to silence "too many connections" trades that error for running out of RAM. Use a pool.
