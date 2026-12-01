---
title: "How would you delete 50 million old rows from a live production table?"
level: senior
access: pro
order: 260
subtopic: schema-patterns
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
---

## Short answer

Never run one big `DELETE`: delete **in small batches** along an index, each batch a **short transaction**, watching **replication lag**. With **time-based partitions**, `DROP PARTITION` is best.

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

1. Delete **in small batches**, short transactions, along an **indexed key**, optionally `SKIP LOCKED` and archiving in the same transaction.
2. Watch **replica lag**, pause between batches, have a **kill switch**, and be resumable.
3. Design **time-based partitions** so cleanup is just `DROP PARTITION`.

## 1. What harm does one big DELETE do?

- **Holds locks for a long time**: blocks write traffic to the table.
- **Bloats undo/WAL**: eats disk, replicas fall behind.
- **Takes ages to roll back** if cancelled halfway.

## 2. What does a safe batch look like? (PostgreSQL)

```sql
WITH batch AS (
  SELECT id FROM audit_log
  WHERE created_at < now() - interval '180 days'
  ORDER BY id LIMIT 5000
  FOR UPDATE SKIP LOCKED
), moved AS (
  INSERT INTO audit_log_archive SELECT a.* FROM audit_log a JOIN batch b ON a.id = b.id
)
DELETE FROM audit_log a USING batch b WHERE a.id = b.id;   -- archive + delete, 1 transaction
```

- **Archive and delete in one transaction**: split them and a crash in between loses data or archives duplicates.
- **`SKIP LOCKED`**: skips rows locked by others instead of waiting, so it doesn't block traffic and can run in parallel.

## 3. How do you pick a batch size and run it?

- **Batch size**: start at 1,000–5,000 and keep each batch under about 1 second; back off automatically when replica lag crosses a threshold.
- **Index**: you need an index on `created_at`.
- **One node at a time**: ShedLock.
- **Observability**: a metric for rows deleted, `last_success`, an emergency off switch in config.
- **Rehearse**: run it on a copy, dry-run a count first.

## 4. Why not just soft delete?

**Soft delete** (`deleted_at`) keeps history and allows restores, but the table keeps growing and every query must remember to filter. Right-to-erasure laws also require real deletion. So you still need a hard-delete job for expired data.

## Follow-up questions

- **Need to delete 90% of the table?** Build a new table with the 10% you keep and swap names; for concurrent writes use a tool like `gh-ost` (MySQL) or `pg_repack` (PostgreSQL).
- **Does the disk space come back on its own?** PostgreSQL needs `VACUUM` (autovacuum may not keep up); MySQL may need `OPTIMIZE TABLE`.
- **What else is easy to forget?** Foreign keys and cascades: deleting a parent can drag millions of child rows with it.
- **Trap:** "Delete by `OFFSET`." Every later batch rescans what it already passed; always walk a key (`id > :last`) or an indexed condition.

::::deep[The design-level proposal]
Log, event and audit tables should be partitioned by month from day one. Then a 180-day retention policy is just a monthly job that drops old partitions: no row locks, no big WAL, no vacuum. Raising this in an interview shows you think about operations, not just the SQL statement.
::::
