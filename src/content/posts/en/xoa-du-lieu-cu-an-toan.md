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

The `orders` table has 40 million rows. The system uses soft deletes, meaning it sets `status` to `INACTIVE` and never really deletes, so the table keeps growing. One evening the team turns on a cleanup job made of a single statement: delete every `INACTIVE` row older than 6 months.

It runs for 50 minutes. Meanwhile the replica falls 35 minutes behind, and customers opening their order history see old data. At minute 50 the disk that holds the WAL fills up and PostgreSQL stops. After the restart, not one row has been deleted.

## Why deleting millions of rows makes the replica lag

To the database, that whole statement is one transaction. It keeps a lock on every deleted row until the end, and any other transaction that wants to change those rows has to wait. Each deletion is also written to the log (WAL in PostgreSQL, the binlog in MySQL) for the replica to follow, and with 50 minutes of log piling up the replica can't keep pace. If it fails in the last minute, everything deleted before that is rolled back.

PostgreSQL also leaves a dead row behind for each one deleted, waiting for `VACUUM` to clean up. MySQL keeps the old versions in its undo log. Both keep up easily when only a few rows are deleted at a time.

## Deleting in batches of 1,000 and copying to an archive table

```mermaid
flowchart TD
  S["Job starts, takes the lock"] --> Q["Fetch up to N matching ids"]
  Q --> E{"Any rows left?"}
  E -- "no" --> D["Log, metrics, release the lock"]
  E -- "yes" --> T["One transaction: archive + delete"]
  T --> P["Short pause"] --> Q
```

Take a thousand matching ids, copy the rows to an archive table, delete them, commit, pause briefly, and take the next batch. If someone asks tomorrow about an order you just deleted, there is still a place to look. The copy and the delete must share a transaction, otherwise some night the job dies in the middle and you can't tell which rows were copied.

PostgreSQL can do both in one statement:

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

`SKIP LOCKED` passes over rows that someone else is holding; they can go tomorrow night. `deadline` makes the job stop before the busy hours. It doesn't matter where it stops, because the next run searches by the same condition. Inside the loop, keep an eye on replica lag (`pg_stat_replication.replay_lag`) and rest longer than 100 ms when it climbs.

Check two things before the real run. The filter needs an index, for example a partial index on `updated_at` with `WHERE status = 'INACTIVE'`. Without it every batch scans the whole table again, and splitting the work is worse than not splitting it. The other is foreign keys: delete from child tables first, and look for `ON DELETE CASCADE`, because a thousand parent rows can pull along tens of thousands of children.

For the batch size, start with 1,000, measure how long one batch takes, and keep it under a few seconds.

## Clearing a monthly partitioned table with DETACH PARTITION

Logs, events and access history only ever get added to, and they expire by the day they were created. When such a table is partitioned by month, you clear a month by detaching that partition and then running `DROP TABLE` on it. Measured on PostgreSQL with a month of about 65,000 rows, `DELETE` took 316 ms and left dead rows behind, while `DETACH PARTITION` took 2 ms.

This doesn't suit the table from the beginning. An order from three years ago may have become `INACTIVE` only yesterday, so the rows to delete are scattered over every month. Business data like that is still deleted in batches.

The archive table needs a retention period of its own, or the old data has only moved from one table to another and still fills the disk. And personal data that a user asked you to erase must not be copied there.

## Alerting when a cron job stops running (dead man's switch)

A job that fails leaves a log line. A job that doesn't run leaves nothing, and people notice months later when the disk is nearly full. So alert on the last success: when it finishes, the job writes `job_last_success_timestamp`, and if there is no new value after 25 hours you get a message. This kind of alert is called a dead man's switch. Record the number of deleted rows as well, so that a job deleting 0 rows every night tells you the filter is wrong.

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
