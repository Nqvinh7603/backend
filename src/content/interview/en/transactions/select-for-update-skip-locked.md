---
title: "What is FOR UPDATE SKIP LOCKED for, and what are its pitfalls?"
level: mid
access: pro
order: 110
tags: [skip-locked, queue, locking]
posts: [transaction-isolation-locking, dat-ve-may-bay-giu-ghe-dong-thoi]
related: [database-deadlock-prevention, concurrent-seat-booking-no-double-sell]
---

## Short answer

`SELECT ... FOR UPDATE SKIP LOCKED` locks the matching rows but skips rows already locked by other transactions instead of waiting. That lets many workers pull work from one table without stepping on each other: job queues, outbox relays, auto-assigning free seats. Available on PostgreSQL 9.5+ and MySQL 8.0+.

## Deep dive

```sql
BEGIN;
SELECT id, payload FROM job
WHERE status = 'PENDING'
ORDER BY created_at
LIMIT 10
FOR UPDATE SKIP LOCKED;
-- process, then
UPDATE job SET status = 'DONE' WHERE id = ANY(:ids);
COMMIT;
```

Pitfalls:

- Results are inconsistent by design: use it to "grab any free work", never to count or check "is there space left" (locked rows look as if they don't exist).
- Locks are held for the whole processing time: long jobs or external API calls mean long transactions and held connections. Instead, claim work by UPDATing to `PROCESSING` with a `locked_until`, commit immediately, process outside the transaction, and have a reaper reclaim expired work.
- No strict FIFO across workers.
- Needs an index matching `WHERE` + `ORDER BY` (e.g. a partial index `WHERE status = 'PENDING'`), otherwise each poll scans piles of locked/finished rows.
- PostgreSQL: queue tables with constant UPDATE/DELETE create many dead tuples and need aggressive autovacuum.

The `NOWAIT` variant errors immediately if the row is locked — good when you want to fail fast for a user.

## Tips & follow-ups

- Follow-up: why not Kafka/RabbitMQ? You could, but a database queue lets you enqueue in the same transaction as the business write, with no extra infrastructure at moderate load.
- Senior angle: auto-assigning seats with `SKIP LOCKED` spreads contention across rows instead of piling onto one seat.
- **Common misconception:** `SKIP LOCKED` is safe for any read. It deliberately misses data.
