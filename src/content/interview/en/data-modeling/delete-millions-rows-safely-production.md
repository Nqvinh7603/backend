---
status: hidden
title: "How would you delete 50 million old rows from a live production table?"
level: senior
access: pro
order: 260
subtopic: schema-patterns
tier: extended
tags: [data-cleanup, batch, soft-delete, database]
posts: [xoa-du-lieu-cu-an-toan]
related: [distributed-scheduled-jobs-quartz-shedlock, micrometer-metrics-cardinality-alerting, check-then-act-race-get-or-create]
quiz:
  question: "You need to delete 50 million old rows from a live production table that is not partitioned. What is the safe way?"
  options:
    - "One `DELETE ... WHERE created_at < ...` run at midnight"
    - "Delete in small batches along an index, short transactions, watching replica lag"
    - "One `DELETE` in a big transaction so it can roll back on error"
    - "Turn off binlog/WAL temporarily so the big `DELETE` runs faster"
  answer: 1
  why: "One huge `DELETE` holds locks for long, bloats undo/WAL and makes replicas lag badly; running it at midnight does not change that. Small, short batches with pauses can be stopped and resumed."
  wrong:
    - "Midnight only means fewer users; the `DELETE` still holds locks for long, bloats WAL/undo and lags the replicas."
    - "The bigger the transaction, the longer the locks and the larger the undo; on failure, rolling back 50 million rows takes just as long."
    - "That log feeds the replicas and crash recovery. Turning it off leaves replicas out of sync, and the `DELETE` still holds its locks."
---

## Short answer

Delete in small batches along an index, one short transaction per batch, and watch replica lag as you go. If the table is already partitioned by time, use `DROP PARTITION`.

```mermaid
flowchart TD
  P{"Partitioned<br/>by time?"} -->|"yes"| D["DROP PARTITION"]
  P -->|"no"| B["Delete a few thousand<br/>rows by index"]
  B --> L{"Replica lag OK?"}
  L -->|"OK"| B
  L -->|"high"| W["Pause / stop"]
  W --> B
```

**3 points to say:**

1. Small batches, short transactions.
2. Watch replica lag; be able to stop.
3. Partition by time from the start.

## 1. One big DELETE holds locks and makes replicas lag

`DELETE FROM audit_log WHERE created_at < ...` touches 50 million rows in one transaction. Each deleted row stays locked until commit, so any other write to it has to wait. Undo and WAL grow along with it, which eats disk and leaves replicas far behind. If MySQL has to cancel the statement midway, the rollback is very slow too. Running it at midnight only reduces how many people notice.

## 2. Each batch DELETEs 5,000 rows in its own transaction

50 million rows in batches of 5,000 is 10,000 batches. Each one releases its locks when it commits:

```sql
-- PostgreSQL
DELETE FROM audit_log WHERE id IN (
  SELECT id FROM audit_log
  WHERE created_at < now() - interval '180 days'
  ORDER BY id LIMIT 5000);

-- MySQL: no LIMIT inside an IN subquery, so put it on the DELETE
DELETE FROM audit_log
WHERE created_at < now() - INTERVAL 180 DAY
ORDER BY id LIMIT 5000;
```

Keep a batch under about a second. Start with 1,000–5,000 rows, and shrink the batch or pause when replicas lag. The `created_at` column needs an index.

The job needs a stop switch and must be able to resume where it left off. If the old data has to be kept, copy it to an archive table and delete it in the same transaction.

## 3. DROP PARTITION instead of deleting row by row

With a log table partitioned by month, keeping 180 days means dropping the expired partition each month. The DB discards that whole chunk of data, so it writes almost no log and finishes quickly.

## Follow-up questions

- **What if you have to delete 90% of the table?** Create a new table with the 10% to keep, sync new writes with a trigger or CDC, then swap names. `gh-ost` and `pg_repack` copy every row, so they can't filter for you.
- **Does the disk space come back afterwards?** No. PostgreSQL `VACUUM` only makes the space reusable; returning it needs `pg_repack` or `VACUUM FULL` (locks the table). MySQL needs `OPTIMIZE TABLE`.
- **Trap:** Batching with `OFFSET` makes each batch rescan what it already passed, so it gets slower towards the end. Walk the key (`id > :last`) or an indexed column.
