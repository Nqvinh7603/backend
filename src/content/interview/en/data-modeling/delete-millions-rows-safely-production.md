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

Don't run one big `DELETE`: delete **in small batches** following an index, each batch a **short transaction**, watching replica lag. With **time-based partitions**, `DROP PARTITION` is best.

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

## 1. What harm does one big DELETE do?

Like clearing a warehouse by closing it all day: it gets cleared, but nobody can pick up goods.
- **Holds locks for long**: blocks other writes.
- **Bloats the log** (undo/WAL): uses disk, replicas lag badly.
- If cancelled midway, **the rollback takes ages**.

## 2. What does a safe batch look like?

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

- Keep each batch under about a second; start at 1,000–5,000 rows and shrink when replicas lag.
- You need an index on `created_at`.
- Have a stop switch and be resumable; if you archive, archive and delete **in the same transaction**.

## 3. How do partitions help?

Partition log and audit tables by month from the start, and 180-day retention is just dropping an old partition monthly: no row locks, no big log, done in an instant.

## Follow-up questions

- **Deleting 90% of a table?** Create a new table with the 10% to keep and swap names; with live writes, keep the new table in sync (trigger or CDC) until the swap. `gh-ost` and `pg_repack` copy every row, so they cannot filter for you.
- **Does disk space come back by itself?** No. PostgreSQL: `VACUUM` only makes the space reusable; returning disk needs `pg_repack` or `VACUUM FULL` (locks the table). MySQL needs `OPTIMIZE TABLE`.
- **Trap:** "Delete with `OFFSET`." Each later batch rescans what's already passed; always walk the key (`id > :last`) or an indexed column.
