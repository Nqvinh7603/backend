---
status: hidden
title: "PostgreSQL backup and restore: how to know you can actually restore"
description: "A nightly pg_dump cron job doesn't mean you can restore. This post starts with restoring last night's dump, then fixes the backup script and gets a copy off the server, and ends with going back to one minute before an incident using a base backup and WAL."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [postgresql, backup, restore, operations]
---

:::summary
Until you have restored a backup, you don't know whether it works. For a small database that can lose up to a day, a nightly `pg_dump -Fc` is enough, as long as one copy lives off the server. If you can't lose more than a few minutes, you need a base backup plus continuously archived WAL.
:::

At three in the afternoon, a developer runs a `DELETE` on the orders table and forgets the `WHERE`. The latest dump is from 2 a.m., so 13 hours of orders are gone. The person on call opens the file: 0 bytes. The disk filled up three weeks ago, cron kept running, and nobody was told.

## Test a PostgreSQL dump with pg_restore

**You can trust a dump only after restoring it on another machine and checking the data.**

```bash
createdb -h localhost -U postgres shop_restore
pg_restore -h localhost -U postgres -d shop_restore --jobs 4 --no-owner shop_2026-12-11_0200.dump
psql -U postgres -d shop_restore -c "select count(*), max(created_at) from orders;"
# count | max  ->  182340 | 2026-12-11 01:59:47   matches the dump time
```

- No error isn't enough: the row count should be close to production, and the newest record just before the dump time.
- Time it from the start of the download, then compare with your RTO, the longest recovery time the business accepts.
- Repeat every month with the off-server copy. If the server is lost, it is the only one you have.

## Fix the pg_dump cron script and copy the dump to S3

**A backup script must stop on errors, reject empty files and get a copy off the server.**

```bash
TS=$(date +%F_%H%M)
pg_dump -h localhost -U backup -Fc -f "/backup/shop_$TS.dump" shop  # -Fc: compressed, selective restore
test -s "/backup/shop_$TS.dump" || { echo "empty dump"; exit 1; }  # stop 0-byte files
aws s3 cp "/backup/shop_$TS.dump" "s3://acme-db-backup/shop/"       # off-site copy
```

- `set -euo pipefail` at the top: the script stops at the first command that fails.
- `-Fc`: restores with several jobs at once and lets you pull out a single table.
- The file has no roles or user passwords. To keep them, also run `pg_dumpall --globals-only`.

The 3-2-1 rule: three copies counting the live one, on two kinds of storage, one of them in another AWS account or region. The backup user may write there but not delete.

Alert when the newest copy on S3 is more than a day old. If cron stops running, the script has no failure to report.

## Point-in-time recovery (PITR) with a base backup and WAL

**With a base backup and continuously archived WAL, you can restore to exactly one minute before the `DELETE`.**

Postgres writes every change to the WAL before the tables. Replaying the WAL on a base backup, a full copy of the cluster, is called point-in-time recovery (PITR).

```bash
pg_basebackup -h localhost -U replicator -D /backup/base -Ft -z -X stream -P   # base backup for PITR
```

```mermaid
flowchart TD
  DB["PostgreSQL production"] -->|"pg_dump -Fc, nightly"| L["Dump file on server"]
  DB -->|"WAL, continuously"| W["WAL archive"]
  L --> S["Off-site copy: S3"]
  S --> R["Monthly restore drill"]
  W --> R
```

1. Take the base backup with the command above.
2. Turn on `archive_mode` and write an `archive_command` that ships WAL to outside storage. Set `archive_timeout`, because at quiet hours a WAL file fills slowly.
3. After an incident, unpack the base backup on another machine, set `restore_command` and `recovery_target_time`, create `recovery.signal` and start Postgres.
4. Copy the deleted rows back. Don't replay over production, or every order after 14:59 goes too.

The business side decides the RPO, the most data you can accept losing, measured in time. Choose from there:

| Situation | Use |
| --- | --- |
| Under a few tens of GB, losing a day is survivable | `pg_dump`, which is simple |
| Dumps take hours, or losing an hour of data is serious | PITR with pgBackRest or WAL-G, because hand-written scripts miss things |
| RDS | Automated backups, back to about 5 minutes ago, into a new instance |

Keep a weekly dump even with PITR. It is handier for a new Postgres version or getting one table back.

## Exercises

### Exercise 1: Review a backup cron job written by AI

The AI says: "nightly backup, keeps 7 days, safe". How many problems can you find?

```bash
0 2 * * * pg_dump shop | gzip > /var/backups/shop.sql.gz && find /var/backups -mtime +7 -delete
```

::::deep[Solution to Exercise 1]
- When `pg_dump` fails, `gzip` still exits normally, because there is no `pipefail`. You get a 20-byte gzip file and cron considers the job done.
- Every night writes to the same file name, so the new copy overwrites the old one. You have one copy, not seven.
- `find` deletes anything older than 7 days in `/var/backups`, including files other programs keep there.
- The backup sits on the same server as the database. One dead disk takes both.
- The file is plain SQL rather than `-Fc`, so there is no parallel restore and pulling out one table is hard.
- There is no alert, and nobody has ever tried a restore.
::::

If the server runs on Docker Compose, continue with [Docker Compose in production on a single VPS](https://steelreed.com/en/posts/docker-compose-production-mot-vps/); the backup steps above fit into that setup.

## Useful phrases for interviews

- "We run a restore drill every month and record the time."
- "With WAL archiving we can do point-in-time recovery."
- "Our RPO is five minutes."
- "Our RTO is one hour, and the last drill took forty minutes."
- "One copy always lives off-site in another account."
