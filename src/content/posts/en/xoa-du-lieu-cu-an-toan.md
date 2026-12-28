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

The `orders` table has 40 million rows. The system uses soft deletes, meaning it sets `status` to `INACTIVE` and never really deletes, so the table keeps growing. One evening the team turns on a cleanup job made of a single statement: delete every `INACTIVE` row older than 6 months.

It runs for 50 minutes. Meanwhile the replica falls 35 minutes behind, and customers opening their order history see old data. At minute 50 the disk that holds the WAL fills up and PostgreSQL stops. After the restart, not one row has been deleted.

## What one DELETE drags along

To the database, that whole statement is one transaction. It keeps a lock on every deleted row until the end, and anyone who wants to change those rows has to wait. Each deletion is also written to the log (WAL in PostgreSQL, the binlog in MySQL) for the replica to follow, and with 50 minutes of log piling up the replica can't keep pace. Fail in the last minute and all the work before it is gone.

PostgreSQL also leaves a dead row behind for each one deleted, waiting for `VACUUM` to clean up. MySQL keeps the old versions in its undo log. Both are easy to live with when there is only a little at a time.

## A thousand rows per trip

```mermaid
flowchart TD
  S["Job starts, takes the lock"] --> Q["Fetch up to N matching ids"]
  Q --> E{"Any rows left?"}
  E -- "no" --> D["Log, metrics, release the lock"]
  E -- "yes" --> T["One transaction: archive + delete"]
  T --> P["Short pause"] --> Q
```

Take a thousand matching ids, copy the rows to an archive table, delete them, commit, rest a moment, and take the next lot. If someone asks tomorrow about an order you just deleted, there is still a place to look. The copy and the delete must share a transaction, otherwise some night the job dies in the middle and you can't tell which rows were copied.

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

## Partitioned by month, removed by month

Logs, events and access history only ever get added to, and they expire by the day they were created. Partition such a table by month and clearing a month means detaching that partition. Measured on PostgreSQL with a month of about 65,000 rows, `DELETE` took 316 ms and left garbage behind, while `DETACH PARTITION` took 2 ms.

This doesn't suit the table from the beginning. An order from three years ago may have become `INACTIVE` only yesterday, so the rows to delete are scattered over every month. Business data like that is still deleted in batches.

The archive table needs an expiry of its own, or you've only moved the pile into the next room. And personal data that a user asked you to erase must not be copied there.

## The night the job doesn't run

A job that fails leaves a log line. A job that doesn't run leaves nothing, and people notice months later when the disk is nearly full. So alert on the last success: when it finishes, the job writes `job_last_success_timestamp`, and if there is no new value after 25 hours you get a message. This kind of alert is called a dead man's switch. Record the number of deleted rows as well, so that a job deleting 0 rows every night tells you the filter is wrong.

Scheduling, and the lock that stops two machines from running the same job, are in [part 1](https://steelreed.com/en/posts/cron-job/).

## Exercises

### Exercise 1: The June 1 job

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

### Exercise 2: Three months of silence

Database size has been growing steadily for three months. The log shows no errors from the cleanup job. It turns out it hasn't run once since someone edited the cron configuration. Why was nobody told, and what do you add?

::::deep[Solution to Exercise 2]
The alert is tied to error lines in the log. A job that doesn't run writes no lines, so the alert stays quiet too.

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
