---
title: "Cleanup cron jobs: batched deletes, archiving and partitions"
description: "One DELETE runs for 50 minutes, puts the replica 35 minutes behind, then fails without removing a single row. How to clear millions of old rows in small batches, copy them to an archive in the same statement, and find out quickly when the job silently stops running."
date: 2026-11-17
area: spring
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [batch-delete, soft-delete, data-archiving, partitioning, dead-mans-switch]
---

> **Cron jobs** series: [1. Cron expressions and @Scheduled](/en/posts/cron-job) · **2. Deleting old data safely**

:::summary
Don't delete millions of rows with one `DELETE`. Split the work into batches of about a thousand, each in its own short transaction that copies the rows to an archive table and deletes them together. If the table is partitioned by month, detach the whole partition, which is almost instant. And set up an alert for the job not running at all, because then there is no error line for you to see.
:::

::::sheet
### What one DELETE of millions of rows does
One `DELETE` of millions of rows is one very long transaction that slows the database and its replicas.

- Rows stay locked, so other transactions wait
- WAL or binlog grows, causing **replication lag** or a full disk
- PostgreSQL leaves dead tuples, InnoDB's undo log grows
- A failure midway rolls everything back

### Deleting rows in batches
The job fetches N ids, archives, deletes, commits and pauses, until no rows remain. Each **batch** is 500–5000 rows in one transaction of a few seconds at most.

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
A hard delete can't be undone. With the archive table in the same database, copying and deleting are **atomic**, so no row is deleted before it is saved.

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

### Indexes, foreign keys and run time
A batch is fast only when the filter has an index. The job deletes by condition, so it can safely stop and rerun.

| Check | What to do |
| --- | --- |
| Index | `(status, updated_at)` or a partial index |
| Foreign keys | Delete child tables first; beware `CASCADE` |
| Time | Off-peak hours, stop after X minutes |

### When to detach a partition or delete in batches
If the table has one **partition** per month, run `DETACH PARTITION` on the old month, then `DROP TABLE`. For 65,000 rows, `DETACH` takes 2 ms and `DELETE` 316 ms.

| Option | Fits when |
| --- | --- |
| Batch delete | Any table, business data |
| `DETACH PARTITION` | Logs, events, access history |

### Remember
- Use small batches, short transactions and pauses between batches.
- Archive and delete in the same transaction.
- Without an index, every batch is a full scan.
- Alert when the last success is over 25 hours old.
### Interview points
- How do you delete 50 million production rows? → In indexed batches, archived in the same transaction, with a time limit.
- What does `SKIP LOCKED` do? → The job skips locked rows, so it never waits.
- How do you know a cron job has stopped? → Use a dead man's switch on `job_last_success_timestamp`.
### Common mistakes
- Alerting only on error logs, when a job that never runs logs nothing.
- Running a job once a year, where a missed run costs 12 months.
- Archiving personal data the user asked to erase completely.
::::

The `orders` table has 40 million rows and keeps growing, because the system uses soft deletes: it sets `status` to `INACTIVE` and never really deletes. One evening the team turns on a cleanup job with a single statement that deletes every `INACTIVE` row older than 6 months. The replica falls 35 minutes behind and customers see an old order history. At minute 50 the WAL disk fills up, PostgreSQL stops, and after the restart not one row has been deleted.

## Why deleting millions of rows makes the replica lag

**The whole `DELETE` is one transaction, so locks, log and dead rows all pile up until it finishes.**

| What piles up | Result |
| --- | --- |
| A lock on every deleted row | Other transactions that want to change those rows wait |
| The log: WAL in PostgreSQL, the binlog in MySQL | The replica can't keep pace |
| Dead rows (PostgreSQL), old versions in the undo log (MySQL) | `VACUUM` and MySQL's cleanup face a large amount at once |
| Everything deleted so far | A failure in the last minute rolls it all back |

## Deleting in batches of 1,000 and copying to an archive table

**Delete about a thousand rows at a time, each batch in its own transaction, with a short pause before the next.**

```mermaid
flowchart TD
  S["Job starts, takes the lock"] --> Q["Fetch up to N matching ids"]
  Q --> E{"Any rows left?"}
  E -- "no" --> D["Log, metrics, release the lock"]
  E -- "yes" --> T["One transaction: archive + delete"]
  T --> P["Short pause"] --> Q
```

The copy and the delete must share a transaction, or a job that dies in the middle leaves you unable to tell which rows were copied. PostgreSQL can do both in one statement:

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

- `SKIP LOCKED` passes over rows someone else is holding, and they can go tomorrow night.
- `deadline` stops the job before the busy hours. It can stop anywhere, because the next run searches by the same condition.
- Watch replica lag (`pg_stat_replication.replay_lag`) and rest longer than 100 ms when it climbs.

Before the real run:

1. The filter needs an index, for example a partial index on `updated_at` with `WHERE status = 'INACTIVE'`. Without it every batch scans the whole table, which is worse than not splitting.
2. Delete from child tables first and look for `ON DELETE CASCADE`, because a thousand parent rows can pull along tens of thousands of children.
3. Start with batches of 1,000, measure them, and keep each under a few seconds.

## Clearing a monthly partitioned table with DETACH PARTITION

**When data expires by creation date, partition it by month. To clear a month, detach its partition and run `DROP TABLE` on it.**

Measured on PostgreSQL with a month of about 65,000 rows:

| Way | Time | Dead rows |
| --- | --- | --- |
| `DELETE` | 316 ms | Yes |
| `DETACH PARTITION` | 2 ms | No |

This suits logs, events and access history. The `orders` table still needs batches, because an order from three years ago may have become `INACTIVE` only yesterday, so the rows to delete are scattered over every month.

The archive table needs a retention period too, or the old data still fills the disk. Never copy personal data there that a user asked you to erase.

## Alerting when a cron job stops running (dead man's switch)

**A job that doesn't run leaves no error in the log, so alert when there has been no new success for too long.**

1. When it finishes, the job writes `job_last_success_timestamp`.
2. If there is no new value after 25 hours, you get a message. This kind of alert is called a dead man's switch.
3. Record the number of deleted rows too. 0 rows every night means the filter is wrong.

Scheduling, and the lock that stops two machines from running the same job, are in [part 1](https://steelreed.com/en/posts/cron-job/).

## Exercises

### Exercise 1: A cleanup cron job that runs once a year

The request says: "At 00:00 on June 1 every year, delete the `INACTIVE` records in the system". Write the cron expression and the configuration. Then think about what you'd say to the person who asked.

::::deep[Solution to Exercise 1]
```yaml
jobs:
  purge-inactive:
    cron: "0 0 0 1 6 *"
    zone: "Asia/Ho_Chi_Minh"
    retention: P6M
    batch-size: 1000
    max-duration: PT2H
```

If you use ShedLock, set `lockAtMostFor = "PT3H"`, longer than `max-duration`, so the lock doesn't expire while the job is running. List child tables before their parents.

What to say: `@Scheduled` doesn't catch up on missed runs. If the app is being deployed at that very midnight, you wait another 12 months. Suggest running every night at 2 (`0 0 2 * * *`) with the same condition, "INACTIVE for more than 6 months". Each night removes a little, and a missed night is made up for on the next.

If they still need June 1 exactly, ask why. There may be a retention rule behind it that nobody on the team knows about.
::::

### Exercise 2: A cron job stopped for three months unnoticed

Database size has been growing steadily for three months. The log shows no errors from the cleanup job. It turns out it hasn't run once since someone edited the cron configuration. Why was nobody told, and what do you add?

::::deep[Solution to Exercise 2]
The alert is tied to error lines in the log. A job that doesn't run writes no lines, so the alert is never sent.

Have the job write `job_last_success_timestamp` when it finishes, and alert when `now() - job_last_success_timestamp > 25h`. Add `rows_deleted_total` to catch the case where the job runs but deletes nothing.

Test the alert before you trust it: turn the job off in a test environment, wait past the limit, and see whether the message reaches the right person.
::::

## Useful phrases for interviews

- "I'd never delete millions of rows in one statement; I'd archive and delete in small batches, each in its own transaction."
- "We alert when the job hasn't reported success in a while, because a job that never runs doesn't log anything."
- "A soft delete keeps the row for a while; a scheduled purge hard deletes it once the retention period is over."
- "The archive insert and the delete run in one statement, so a row can never disappear without being backed up."
- "Each batch locks its rows with `FOR UPDATE SKIP LOCKED`, so it never waits on rows someone else is working on."
- "I tune the batch size so each batch commits in well under a second and replication lag stays flat."
- "Because the delete is driven by a condition, the job can stop anywhere and pick up where it left off on the next run."
- "For append-only data like logs and events, I'd partition by month and drop old partitions instead of deleting rows."
