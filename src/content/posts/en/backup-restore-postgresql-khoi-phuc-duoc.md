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

At three in the afternoon, a developer runs a `DELETE` on the orders table and forgets the `WHERE`. The latest dump is from 2 a.m., so 13 hours of orders are gone. That hurts, but most of the data can still be saved. Then the person on call opens the dump file: 0 bytes. The disk filled up three weeks ago, cron kept running every night, and nobody was told.

If your server has a cron job like that, the first thing to find out is whether last night's dump opens.

## Test a PostgreSQL dump with pg_restore

Copy the dump to another machine, create an empty database and load it:

```bash
createdb -h localhost -U postgres shop_restore
pg_restore -h localhost -U postgres -d shop_restore --jobs 4 --no-owner shop_2026-12-11_0200.dump
psql -U postgres -d shop_restore -c "select count(*), max(created_at) from orders;"
# count | max  ->  182340 | 2026-12-11 01:59:47   matches the dump time
```

Finishing without an error isn't enough, which is why there is a `select` at the end. The row count should be close to production, and the newest record should be just before the dump time.

Time it, starting from the moment you begin downloading the file. When your boss asks how long it takes to get back up, this number is your answer. The longest recovery time the business accepts is called the RTO, and this measurement tells you whether you meet it. Repeat the exercise every month, and practise with the copy that lives off the server, because if the server is lost it is the only one you will have.

## Fix the pg_dump cron script and copy the dump to S3

The backup script needs a few more lines around `pg_dump`:

```bash
TS=$(date +%F_%H%M)
pg_dump -h localhost -U backup -Fc -f "/backup/shop_$TS.dump" shop  # -Fc: compressed, selective restore
test -s "/backup/shop_$TS.dump" || { echo "empty dump"; exit 1; }  # stop 0-byte files
aws s3 cp "/backup/shop_$TS.dump" "s3://acme-db-backup/shop/"       # off-site copy
```

Put `set -euo pipefail` at the top so the script stops at the first command that fails. `-Fc` gives you a compressed file that can be restored with several jobs at once and lets you pull out a single table, such as the `orders` table somebody just emptied. It doesn't contain roles or user passwords; to keep those, also run `pg_dumpall --globals-only`.

The last line gets a copy off the server. The familiar rule is 3-2-1: three copies of the data counting the live one, on two kinds of storage, with one somewhere else. Somewhere else should be a bucket in another AWS account or another region, and the backup user should be able to write there but not delete.

As for alerts, hearing about a failed script isn't enough, because if cron stops running, the script never starts and there is no failure to report. Alert when the newest copy on S3 is more than a day old.

## Point-in-time recovery (PITR) with a base backup and WAL

Even with a perfect script, a nightly `pg_dump` can cost you almost a full day of data, like the 13 hours of orders above. The most data you can accept losing, measured in time, is called the RPO, and the business side decides that number.

Postgres writes every change to the WAL before it writes to the tables. Keep a full copy of the cluster, called a base backup, and archive every WAL file after it, and you can replay up to exactly 14:59, one minute before the `DELETE`. This is point-in-time recovery, or PITR. You take the base backup with:

```bash
pg_basebackup -h localhost -U replicator -D /backup/base -Ft -z -X stream -P   # base backup for PITR
```

For the WAL, turn on `archive_mode`, write an `archive_command` that ships each file to outside storage, and set `archive_timeout`, because at quiet hours a WAL file can take a long time to fill up and be shipped. To recover, unpack the base backup on another machine, set `restore_command` and `recovery_target_time`, create a `recovery.signal` file and start Postgres. Don't replay over production, or every order after 14:59 goes too. Bring up a copy next to it, take the deleted rows and copy them back.

```mermaid
flowchart TD
  DB["PostgreSQL production"] -->|"pg_dump -Fc, nightly"| L["Dump file on server"]
  DB -->|"WAL, continuously"| W["WAL archive"]
  L --> S["Off-site copy: S3"]
  S --> R["Monthly restore drill"]
  W --> R
```

It is easy to miss something when you script all of this by hand, so use pgBackRest or WAL-G, which already handle compressing, shipping WAL to S3 and removing old backups. On RDS, automated backups let you go back to about 5 minutes ago, and "Restore to point in time" gives you a new instance.

If the database is under a few tens of GB and losing a day is survivable, stay with `pg_dump`; it is simple and anyone can fix it. When dumps start taking hours, or losing one hour of data is already serious, move to PITR. Keep a weekly dump even then, because it is much handier for moving to a new Postgres version or getting one table back.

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
