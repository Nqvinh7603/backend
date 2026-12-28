---
status: hidden
title: "PostgreSQL backups: how does pg_dump differ from pg_basebackup, and how do you restore to exactly 10:41, just before an accidental delete (PITR)?"
level: senior
access: max
order: 1740
subtopic: db-ops
tags: [postgresql, backup, pitr, wal, disaster-recovery]
posts: [backup-restore-postgresql-khoi-phuc-duoc]
related: [backup-3-2-1-restore-drill, mysql-vs-postgresql-ops-view, aws-rds-multi-az-vs-read-replica]
quiz:
  question: "At 10:42 someone runs a `DELETE` with no `WHERE`. You only have a `pg_dump` from 02:00. What do you lose, and what avoids it?"
  options:
    - "Nothing: `pg_dump` records changes made after the dump"
    - "Everything since 02:00; you need a base backup + WAL archive to reach 10:41"
    - "Everything since 02:00; hourly `pg_dump` alone solves it"
    - "Only the deleted table; other tables are rebuilt from WAL"
  answer: 1
  why: "`pg_dump` is a snapshot of one moment. Reaching 10:41 needs a base backup plus a continuous WAL chain, replayed up to `recovery_target_time`. Hourly dumps still lose up to an hour."
  wrong:
    - "`pg_dump` is a snapshot of the moment it runs. Changes after 02:00 are not in the dump file."
    - "Hourly dumps still lose up to an hour of data, and cannot land exactly on 10:41."
    - "Without archived WAL there is nothing to replay. The deleted table only comes back as its 02:00 copy from the dump."
---

## Short answer

`pg_dump` makes a logical export of one database at one moment. `pg_basebackup` copies the whole cluster physically; keep a WAL archive (the change log) as well and you can restore to exactly 10:41, which is called PITR.

| | `pg_dump` | `pg_basebackup` + WAL |
| --- | --- | --- |
| Scope | one DB, pick tables | whole cluster |
| Exact time | no | yes (PITR) |
| Across major versions | yes | no |
| DB of a few hundred GB | slow restore | much faster |

**3 points to say:**

1. A dump is a snapshot; PITR needs continuous WAL.
2. Dumps are for version moves and single tables.
3. Large production uses pgBackRest or WAL-G.

## 1. A `DELETE` with no `WHERE` at 10:42

The `orders` table is empty and the latest dump was taken at 02:00. Restoring it brings the table back, but every order between 02:00 and 10:42 is gone. Hourly dumps would still lose up to an hour.

A dump is the right tool for pulling out one table or moving to another major version:

```bash
pg_dump -Fc -d shop -f shop.dump        # custom format, compressed
pg_restore -d shop_new -j 4 shop.dump   # 4 parallel jobs
pg_dumpall --globals-only > roles.sql   # roles and tablespaces, not in a dump
```

## 2. Replaying WAL up to 10:41

This has to be set up in advance: `archive_mode = on`, an `archive_command` that pushes each WAL file to S3, and `pg_basebackup -D /backup -Ft -z -X stream` on a schedule. When you need it, build a separate instance:

1. Unpack a base backup taken before 10:41.
2. Set `restore_command` and `recovery_target_time = '... 10:41:00'`.
3. Create `recovery.signal` and start the server.

At the target Postgres pauses by default so you can check the data. To open it for writes straight away, set `recovery_target_action = 'promote'`.

## 3. What RDS already does

RDS automated backups include snapshots and logs, with PITR up to 35 days. Every restore creates a new instance, so the app has to switch endpoints. Still run `pg_dump` to another AWS account.

## Follow-up questions

- **How do you measure RPO?** By the gap between archived WAL files; set `archive_timeout` (for example 60 seconds).
- **What if one WAL file is missing?** Replay can't get past it. Alert when `failed_count` in `pg_stat_archiver` rises.
- **Can you run PITR over production itself?** Don't, every valid write after 10:41 would be lost. Copy the deleted rows back from the separate instance.
- **Trap:** Copying the data directory with `cp` while Postgres runs gives you a broken copy, usually noticed during the restore.
