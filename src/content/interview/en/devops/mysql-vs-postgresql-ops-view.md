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

Both run well; they differ in **how you operate them**. PostgreSQL uses **one process** per connection and needs **vacuum** to clean old rows; MySQL uses **one thread** per connection and cleans with undo-log **purge**. Backup, replication and upgrade tools differ too.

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

## 1. How do connections differ?

Like a restaurant: PostgreSQL gives each guest a dedicated waiter (a process); MySQL has waiters sharing several guests (threads).

- Processes use more RAM, so PostgreSQL usually sits behind **PgBouncer** or an app-side pool.
- Both: a too-high `max_connections` runs out of RAM before CPU.

## 2. What is the daily housekeeping?

- **PostgreSQL**: watch `pg_stat_user_tables` (`n_dead_tup`, `last_autovacuum`); long open transactions block vacuum.
- **MySQL**: watch `History list length` in `SHOW ENGINE INNODB STATUS`; also driven by long transactions.
- Both: alert on transactions running longer than a few minutes.

## 3. Backups and replication?

| | PostgreSQL | MySQL |
| --- | --- | --- |
| Logical | `pg_dump` | `mysqldump --single-transaction` |
| Replication | WAL streaming (physical) | binlog (row-based), GTID |

## Follow-up questions

- **Default isolation?** PostgreSQL Read Committed, MySQL Repeatable Read.
- **Which for a new project?** Whatever the team knows; needing JSON or extensions (PostGIS, pgvector) leans PostgreSQL.
- **Worst case when vacuum is blocked for long?** Transaction ID wraparound: near the ~2 billion limit PostgreSQL stops accepting writes until vacuum finishes. Monitor `age(datfrozenxid)`.
- **Trap:** raising `max_connections` to 2000 to stop "too many connections"; RAM runs out, use a pool instead.
