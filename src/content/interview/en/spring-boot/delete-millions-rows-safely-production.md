---
title: "How would you delete 50 million old rows from a live production table?"
level: senior
access: pro
order: 320
tags: [data-cleanup, batch, soft-delete, database]
posts: [xoa-du-lieu-cu-an-toan]
related: [distributed-scheduled-jobs-quartz-shedlock, micrometer-metrics-cardinality-alerting, check-then-act-race-get-or-create]
---

## Short answer

Not with one big `DELETE`: it holds locks for a long time, bloats undo/WAL, makes replicas lag and takes ages to roll back if cancelled. Instead, delete in small batches (a few thousand rows) along an index, one short transaction per batch, pause between batches, make it stoppable and resumable, and watch replication lag. If the data must be kept, archive and delete in the same transaction. If the table is partitioned by time, `DROP PARTITION` is nearly instant and the best option.

## Deep dive

Soft delete (setting `deleted_at`) keeps history and allows recovery, but the table keeps growing, indexes get bigger, every query must remember the filter, and legal duties (the right to erasure of personal data) require real deletion. So you still need a hard-delete job for data past its retention period.

A safe batch (PostgreSQL):

```sql
WITH batch AS (
  SELECT id FROM audit_log
  WHERE created_at < now() - interval '180 days'
  ORDER BY id LIMIT 5000
  FOR UPDATE SKIP LOCKED
), moved AS (
  INSERT INTO audit_log_archive SELECT a.* FROM audit_log a JOIN batch b ON a.id = b.id
)
DELETE FROM audit_log a USING batch b WHERE a.id = b.id;
```

- **Archive and delete in one transaction:** if separated, a crash in between loses data (deleted but not archived) or duplicates the archive.
- **`FOR UPDATE SKIP LOCKED`:** skips rows locked by other transactions instead of waiting, so the job doesn't block traffic and several workers can run in parallel without colliding.
- **Choosing the batch size:** start small (1,000–5,000), measure each batch, keep it under about 1 second with low lock waits; shrink automatically when replica lag exceeds a threshold. You need an index on `created_at`.
- **Operations:** run off-peak, ShedLock so only one node runs it, metrics for rows deleted and `last_success`, a config kill switch, a rehearsal on a copy and a dry-run count first.

After a large delete, PostgreSQL needs `VACUUM` (autovacuum may lag behind), and MySQL may need `OPTIMIZE TABLE` to reclaim space.

## Tips & follow-ups

- Follow-up: what if you must delete 90% of the table? Create a new table with the 10% you keep and swap names (handling concurrent writes, e.g. with `gh-ost`/`pg_repack`).
- Senior point: propose monthly partitioning for log/event tables from the start, so cleanup is just dropping partitions.
- Check foreign keys and cascades: deleting parents can drag millions of child rows with it.
- **Common misconception:** "delete using `OFFSET`". Each later batch rescans what was already deleted; always walk by key (`id > :last`) or an indexed condition.
