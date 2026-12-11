---
status: hidden
title: "PostgreSQL backup and restore: how to know you can actually restore"
description: "Back up PostgreSQL with pg_dump, or pg_basebackup plus WAL to restore to a point in time; the 3-2-1 rule; RPO and RTO in plain words; and a regular restore drill so you know the backup really works."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [postgresql, backup, restore, operations]
---

:::summary
```mermaid
flowchart TD
  DB["PostgreSQL production"] -->|"pg_dump -Fc, nightly"| L["Dump file on server"]
  DB -->|"WAL, continuously"| W["WAL archive"]
  L --> S["Off-site copy: S3"]
  S --> R["Monthly restore drill"]
  W --> R
```

- **A backup you never restored is not a backup**: it is a file you hope works.
- **`pg_dump -Fc`** copies one database's data into one file; restore with `pg_restore`, losing everything since the dump.
- **`pg_basebackup` + WAL** (Postgres's write log) gives **PITR**: restore to one minute before the incident.
- **3-2-1**: 3 copies, on 2 kinds of storage, 1 off the server (S3 in another account or region).
- Measure two numbers: **RPO** (how much data you may lose) and **RTO** (how long until you are back).

**Read on if:** your server runs a nightly `pg_dump` cron job but nobody has ever tried a restore.
:::

## 1. The problem

At 3 p.m. a developer runs a `DELETE` without a `WHERE`. The latest dump is from 2 a.m.: 13 hours of orders are gone. Worse, the test restore finds the dump has been 0 bytes for 3 weeks because the disk was full.

## 2. Key idea

A backup is like a spare tyre: having it in the boot is not enough, it must hold air and you must know how to fit it. Choose the method with two questions: **how much data can we lose** (RPO) and **how fast must we be back** (RTO).

| Method | What it copies | RPO | Fits when |
| --- | --- | --- | --- |
| `pg_dump -Fc` | one DB's data, logical | up to the last dump (e.g. 24 h) | DB under a few tens of GB, version upgrades, restoring one table |
| `pg_basebackup` + WAL archive | the whole cluster, physical files | minutes | large DB, PITR needed |
| RDS automated backups | snapshots + logs, AWS runs it | about 5 minutes | you already use RDS |

There are also **pgBackRest** and **WAL-G**: they handle base backups, compression, shipping WAL to S3 and pruning old copies; use them instead of hand-written PITR scripts.

### 2.1 What is in a restore drill?

- Every month take a backup **from the off-site store** and restore it onto an empty machine or container.
- Check with numbers: count rows in key tables, check that the newest record has the expected time.
- Record how long the restore took: that is your **real RTO**, not the one on paper.

### 2.2 When do you use pg_dump?

| Use when | Don't use when |
| --- | --- |
| the DB is small and losing up to a day is acceptable | you may lose at most a few minutes of data |
| you are moving to another Postgres version | the DB is hundreds of GB and a dump takes hours |
| you need back one table deleted by mistake | you need to go back to exactly 14:59 |

## 3. Back up and test a restore with pg_dump

```bash
TS=$(date +%F_%H%M)
pg_dump -h localhost -U backup -Fc -f "/backup/shop_$TS.dump" shop  # -Fc: compressed, selective restore
test -s "/backup/shop_$TS.dump" || { echo "empty dump"; exit 1; }  # stop 0-byte files
aws s3 cp "/backup/shop_$TS.dump" "s3://acme-db-backup/shop/"       # off-site copy
# --- restore drill, on another machine ---
createdb -h localhost -U postgres shop_restore
pg_restore -h localhost -U postgres -d shop_restore --jobs 4 --no-owner shop_2026-12-11_0200.dump
psql -U postgres -d shop_restore -c "select count(*), max(created_at) from orders;"
# count | max  ->  182340 | 2026-12-11 01:59:47   matches the dump time
pg_basebackup -h localhost -U replicator -D /backup/base -Ft -z -X stream -P   # base backup for PITR
```

Other platforms: MySQL uses `mysqldump --single-transaction` plus the binlog for PITR; on RDS pick "Restore to point in time", which creates a new instance.

## 4. Working with AI

**Delegate to AI:** a backup script with error checks, an S3 policy that prunes old copies, the queries that verify data after a restore.

**Check yourself:**

- [ ] The script has `set -euo pipefail` and checks that the dump is not empty.
- [ ] One copy lives **off the server**, and the backup user cannot delete it.
- [ ] An alert fires when the backup fails or does not run, not only on success.
- [ ] You have restored at least once and recorded the time.

## 5. Exercises

### Exercise 1: Review a backup cron job written by AI

The AI says: "nightly backup, keeps 7 days, safe".

```bash
0 2 * * * pg_dump shop | gzip > /var/backups/shop.sql.gz && find /var/backups -mtime +7 -delete
```

::::deep[Solution to Exercise 1]
- No `pipefail`: `pg_dump` fails but `gzip` succeeds, leaving a nearly empty gzip file that nobody notices.
- The same file name every night: each new copy **overwrites** the old one, so there is really 1 copy, not 7.
- It lives only on the server: a disk failure takes both the DB and the backup; push it to S3.
- Plain SQL, not `-Fc`: no parallel restore, hard to pull out one table.
- No alert on failure, and nobody has tried a restore.
::::

## Summary

- No tested restore, no backup.
- `pg_dump -Fc` for small DBs; `pg_basebackup` + WAL for PITR.
- 3-2-1: three copies, two kinds of storage, one off the server.
- RPO is data lost, RTO is time down; measure RTO with a restore drill.

Further reading: [Docker Compose in production on a single VPS](/en/posts/docker-compose-production-mot-vps).

## Useful phrases for interviews

- "We run a restore drill every month and record the time."
- "With WAL archiving we can do point-in-time recovery."
- "Our RPO is five minutes."
- "The drill showed our real RTO is forty minutes."
- "One copy always lives off-site in another account."

---

Self-compiled notes from official documentation and hands-on practice.
