---
title: "Cleanup cron jobs: batched deletes, archiving and partitions"
description: "Why one DELETE of millions of rows hurts the database, deleting in batches with one transaction each, archiving before deleting, DROP PARTITION, observing the job, and a complete purge job in Spring."
date: 2026-11-17
area: spring
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [batch-delete, soft-delete, data-archiving, partitioning, dead-mans-switch]
---

> **Cron jobs** series: [1. Cron expressions and @Scheduled](/en/posts/cron-job) · **2. Deleting old data safely**

With **soft deletes** (flipping `status` to `INACTIVE` instead of removing the row), the table grows forever, indexes grow, and queries and backups slow down. This post writes a cron job that **backs up and then hard deletes** rows that have been `INACTIVE` for more than X months without hurting the production database. Scheduling (cron expressions, `@Scheduled`, ShedLock, idempotency) is covered in [part 1](/en/posts/cron-job).

:::summary
```mermaid
flowchart TD
  S["Job starts, takes the lock"] --> Q["Fetch up to N matching ids"]
  Q --> E{"Any rows left?"}
  E -- "no" --> D["Log, metrics, release the lock"]
  E -- "yes" --> T["One transaction: archive + delete"]
  T --> P["Short pause"] --> Q
```

- Never delete millions of rows with one `DELETE`: a long transaction, long locks, piled-up WAL/binlog, **lagging replicas**.
- **Delete in batches** of 500–5000 rows, one short transaction per batch, with a short pause between them.
- **Archive and delete in the same transaction**: no row is deleted before it's backed up.
- For tables partitioned by time, `DROP PARTITION` is nearly instant.
- A job that **doesn't run** logs no errors: you need a **dead man's switch** that alerts after 25 hours without success.

**Read on if:** you are about to write a cleanup job.
:::

::::sheet
### Why not delete in one go
One `DELETE` of millions of rows is one **very long transaction**, and the whole database pays for it.

- Rows stay locked, blocking other transactions
- WAL/binlog piles up, **replicas lag**, the disk may fill
- PostgreSQL leaves dead tuples; InnoDB's undo log grows
- A failure midway rolls everything back

### The batch delete loop
Repeat "fetch N ids, archive, delete, commit, pause" until no rows remain. Each **batch** is 500–5000 rows in one short transaction, under a few seconds.

```mermaid
flowchart TD
  Q["Fetch up to N ids"] --> E{"Rows left?"}
  E -->|"no"| D["Log, metric, release lock"]
  E -->|"yes"| A["Copy to archive"]
  A --> X["Delete N rows"]
  X --> C["Commit batch"]
  C --> P["Short pause"]
  P --> Q
```

### Archive and delete in one transaction
A hard delete can't be undone. An archive table in the same DB is the only option **atomic** with the delete: no row disappears before it's backed up.

```sql
WITH batch AS (SELECT id FROM products
  WHERE status = 'INACTIVE' AND updated_at < :cutoff
  ORDER BY id LIMIT :n FOR UPDATE SKIP LOCKED),
archived AS (INSERT INTO products_archive
  SELECT p.*, now() FROM products p
  JOIN batch b ON b.id = p.id RETURNING id)
DELETE FROM products p USING archived a
WHERE p.id = a.id;
```

### Indexes, foreign keys and limits
Batches are fast only with an **index** on the filter; deleting by condition means stopping anywhere and rerunning stays correct.

| Point | What to do |
| --- | --- |
| Index | `(status, updated_at)` or a partial index |
| Foreign keys | Delete child tables first; beware `CASCADE` |
| Time | Off-peak hours, stop after X minutes |

### Partitions or batch deletes
If the table is partitioned by time, cleanup is **`DROP PARTITION`**: one month of 65,000 rows takes 2 ms, versus `DELETE` at 316 ms plus WAL.

| Option | Fits when |
| --- | --- |
| Batch delete | Any table, business data |
| `DROP PARTITION` | Logs, events, history |

### Remember
- Small batches, short transactions, pauses between batches.
- Archive and delete in the same transaction.
- Without an index, every batch is a full scan.
- Alert on the last success, e.g. after 25 hours.
### Interview points
- Delete 50 million production rows how? → Indexed batches, archive in-transaction, time limit.
- What does `SKIP LOCKED` give you? → Skips locked rows, no waiting, no contention.
- Detect a cron silently stopping? → Dead man's switch on `job_last_success_timestamp`.
### Common mistakes
- Logging only errors: a job that never runs logs nothing.
- A "once a year" job: miss one run, wait 12 months.
- Archiving personal data the user asked to erase completely.
::::

## 1. The problem

A nightly job runs `DELETE FROM orders WHERE status = 'INACTIVE' AND updated_at < now() - interval '6 months'` on a 40-million-row table. The statement runs for 50 minutes, **replicas fall 35 minutes behind**, customers see stale orders on the history page, and at minute 50 it fails on a full WAL disk and rolls everything back.

## 2. Key idea

Clear the warehouse with small trucks, logging each trip before the next, instead of blocking the gate all day for one giant load.

| One big `DELETE` | Consequence |
| --- | --- |
| A very long transaction | locks rows, blocking other transactions |
| WAL/binlog piles up | replicas lag; the disk may fill |
| Version garbage | PostgreSQL leaves millions of dead tuples; InnoDB's undo log bloats |

### 2.1 Batches or partitions, archive where?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Batched deletes | any table, business data | huge log tables already partitioned |
| `DETACH`/`DROP PARTITION` | logs, events, history partitioned by time | `INACTIVE` isn't tied to creation time |
| An archive table in the same DB | you need atomicity with the delete, SQL-based restore | the main DB is short on space |

On PostgreSQL, dropping a month of data (~65,000 rows): `DELETE` 316 ms, producing WAL and dead tuples; `DETACH PARTITION` 2 ms.

### 2.2 What you must have

- **An index** on the filter: `(status, updated_at)` or a partial index `WHERE status = 'INACTIVE'`; without it each batch is a full scan.
- **Foreign keys**: delete child tables first; beware `ON DELETE CASCADE` pulling tens of thousands of child rows into one transaction.
- **A time limit**: stop after X minutes and continue next run; condition-based deletes are correct wherever they resume.

## 3. In Java

PostgreSQL archives and deletes in **one statement** with a data-modifying CTE; Java loops until nothing is left.

```java
String sql = """
    WITH batch AS (
        SELECT id FROM products
        WHERE status = 'INACTIVE' AND updated_at < ?
        ORDER BY id LIMIT ? FOR UPDATE SKIP LOCKED),
    moved AS (
        INSERT INTO products_archive SELECT p.* FROM products p JOIN batch b ON b.id = p.id)
    DELETE FROM products p USING batch b WHERE p.id = b.id""";

Instant deadline = clock.instant().plus(props.maxDuration());
int deleted;
do {
    deleted = tx.execute(s -> jdbc.update(sql, cutoff, props.batchSize()));  // one batch, one transaction
    total += deleted;
    Thread.sleep(100);                                                        // let replicas breathe
} while (deleted > 0 && clock.instant().isBefore(deadline));
log.info("purged {} rows from products", total);
```

MySQL: `DELETE ... ORDER BY id LIMIT 1000` works directly.

::::deep[Finding oversized transactions in flight]
- MySQL: `information_schema.innodb_trx` has `trx_rows_modified` and `trx_rows_locked`.
- PostgreSQL: `pg_stat_activity` for transaction age; `pg_stat_user_tables.n_dead_tup` for dead tuples awaiting `VACUUM`.
- Replica lag: `pg_stat_replication.replay_lag` or `SHOW REPLICA STATUS` (`Seconds_Behind_Source`). The job should read it and lengthen its pauses as lag grows.
::::

## 4. Working with AI

**Give the AI:** the batching loop, migrations adding the index and archive table, tests on large data.

**Check in AI-written code:**

- [ ] No single `DELETE` for all old data.
- [ ] Archive and delete share a transaction (or the file and row count are confirmed before deleting).
- [ ] An index matches the filter.
- [ ] There's a total time limit and a last-success metric.

## 5. Exercises

### Exercise 1: A June 1 job

Task: write a job that runs at **00:00:00 on June 1 every year** to delete `INACTIVE` records across the system's tables. Write the cron expression and config, and say what you'd propose to whoever asked for it.

::::deep[Solution to Exercise 1]
Spring cron: `0 0 0 1 6 *` with `zone = "Asia/Ho_Chi_Minh"`; the next runs are 01/06/2026, 01/06/2027...

```yaml
jobs:
  purge-inactive:
    cron: "0 0 0 1 6 *"
    zone: "Asia/Ho_Chi_Minh"
    retention: P6M
    batch-size: 1000
    max-duration: PT2H
```

- `@SchedulerLock(lockAtMostFor = "PT3H")` is longer than `max-duration` so the lock can't expire while the job runs.
- Tables are listed children first; each runs the loop from section 3.
- **Proposal**: `@Scheduled` doesn't catch up, so if the app is mid-deploy on the night of May 31, you wait 12 months. Run **nightly** (`0 0 2 * * *`) with the same "INACTIVE for over 6 months" condition: small deletes, even load, and a missed night is covered the next. If the business truly needs June 1, ask why (which regulation?).
::::

### Exercise 2: A silent job

The DB size dashboard has grown steadily for 3 months; nobody saw cleanup job errors in the logs. It turns out the job hasn't run since a cron config change. Why did nobody notice, and what do you add?

::::deep[Solution to Exercise 2]
Error-based alerts never fire when a job **doesn't run**: no run means no error to log. Add a **dead man's switch**: the job writes `job_last_success_timestamp` on success; alert when `now() - job_last_success_timestamp > 25h`. Add a `rows_deleted_total` metric to spot a job that runs but deletes nothing (wrong condition, wrong index).
::::

## Summary

- Never delete millions of rows with one `DELETE`.
- Delete in batches, one short transaction each, with an index.
- Archive and delete in the same transaction.
- For time-partitioned tables, `DROP PARTITION`.
- Alert on the last success; prefer nightly data-driven jobs.

Read more: [Cron expressions and @Scheduled](/en/posts/cron-job).

## Useful phrases for interviews

- "I'd never delete millions of rows in one statement; I'd archive and delete in small batches, each in its own transaction."
- "We alert when the job hasn't reported success in a while, because a job that never runs doesn't log anything."
- "A soft delete keeps the row for a while; a scheduled purge hard deletes it once the retention period is over."
- "The archive insert and the delete run in one statement, so a row can never disappear without being backed up."
- "Each batch locks its rows with `FOR UPDATE SKIP LOCKED`, so it never waits on rows someone else is working on."
- "I tune the batch size so each batch commits in well under a second and replication lag stays flat."
- "Because the delete is driven by a condition, the job can stop anywhere and pick up where it left off on the next run."
- "For append-only data like logs and events, I'd partition by month and drop old partitions instead of deleting rows."
