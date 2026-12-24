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

**`pg_dump`** makes a **logical** export of one database at one moment. **`pg_basebackup`** copies the whole cluster **physically**; add a **WAL archive** (the change log) and you can restore to **any second** (PITR).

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

## 1. How do you use pg_dump properly?

Like a photo of a room: it shows the moment you took it, nothing after.

```bash
pg_dump -Fc -d shop -f shop.dump        # custom format, compressed
pg_restore -d shop_new -j 4 shop.dump   # 4 parallel jobs
pg_dumpall --globals-only > roles.sql   # roles and grants, which dumps skip
```

## 2. How does PITR work?

- Turn on `archive_mode = on`, with an `archive_command` that pushes each WAL file to S3.
- Run `pg_basebackup -D /backup -Ft -z -X stream` on a schedule.
- To restore: unpack the base backup, set `restore_command` and `recovery_target_time = '... 10:41:00'`, create `recovery.signal`, start. At the target Postgres pauses by default so you can check the data; set `recovery_target_action = 'promote'` to open it for writes.

## 3. What about RDS?

- Automated backups already include snapshots + logs, with PITR up to 35 days.
- A restore always creates a **new instance**; point the app at its endpoint.
- Still `pg_dump` to another account for the 3-2-1 copy.

## Follow-up questions

- **Measure RPO?** By the gap between archived WAL files; set `archive_timeout` (for example 60 seconds).
- **A gap in the WAL chain?** Replay cannot cross it; alert when `archive_command` fails (`pg_stat_archiver`).
- **Run PITR over production itself?** No: restore to a separate instance and copy the deleted rows back. Rolling all of production back to 10:41 throws away every valid write since.
- **Trap:** copying the data directory with `cp` while Postgres runs gives a broken copy.
