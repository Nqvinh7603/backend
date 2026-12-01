---
title: "What is FOR UPDATE SKIP LOCKED for, and what are its pitfalls?"
level: mid
access: pro
order: 240
subtopic: database-locks
tags: [skip-locked, queue, locking]
posts: [transaction-isolation-locking, dat-ve-may-bay-giu-ghe-dong-thoi]
related: [database-deadlock-prevention, concurrent-seat-booking-no-double-sell]
quiz:
  question: "Why should you not use `SELECT ... FOR UPDATE SKIP LOCKED` to count free seats?"
  options:
    - "It skips rows that are locked, so the result is deliberately incomplete"
    - "It locks the whole table, blocking everyone who is booking"
    - "It waits for every other lock to release before counting, so it is slow"
    - "It reads uncommitted rows too, so it overcounts"
  answer: 0
  why: "SKIP LOCKED skips rows others have locked instead of waiting, so the result set is deliberately incomplete: good for handing work to workers, wrong for counting or checking availability. Waiting on locks is what plain `FOR UPDATE` does."
---

## Short answer

**`SELECT ... FOR UPDATE SKIP LOCKED`** locks matching rows but **skips rows already locked** instead of waiting, so **many workers** can pull work from one table without stepping on each other. Available in PostgreSQL 9.5+ and MySQL 8.0+.

```mermaid
flowchart TD
  J["Job table, PENDING"] --> W1["Worker 1: FOR UPDATE<br/>SKIP LOCKED LIMIT 10"]
  J --> W2["Worker 2: same query"]
  W1 -->|"locks first 10 jobs"| A["Processes jobs 1–10"]
  W2 -->|"skips locked rows"| B["Processes jobs 11–20"]
```

**3 points to say:**

1. Fits **job queues, outbox relays, assigning free seats**: other workers take other work instead of waiting.
2. The result is **deliberately incomplete**: never use it to count or check "is there room"; it needs an **index** matching `WHERE` + `ORDER BY`, and it is not strict FIFO.
3. Long jobs: **claim the work and commit at once** (`PROCESSING`, `locked_until`), process outside the transaction; to fail immediately instead, use **`NOWAIT`**.

## 1. How does a worker take work?

```sql
BEGIN;
SELECT id, payload FROM job
WHERE status = 'PENDING'
ORDER BY created_at
LIMIT 10
FOR UPDATE SKIP LOCKED;          -- another worker gets 10 different jobs
-- process, then
UPDATE job SET status = 'DONE' WHERE id = ANY(:ids);
COMMIT;
```

## 2. What are the pitfalls?

- **Results are deliberately incomplete**: use it to "grab any free work", never to count or check "is there space"; locked rows look as if they don't exist.
- **Locks held during processing**: long jobs or external calls mean long transactions holding connections.
- **No strict FIFO** across workers.
- **Needs an index** matching `WHERE` + `ORDER BY` (e.g. a partial index `WHERE status = 'PENDING'`), or each scan walks many locked/finished rows.
- **PostgreSQL**: a queue table under constant UPDATE/DELETE produces many dead tuples and needs aggressive autovacuum.

## 3. What about long-running jobs?

Claim the work and **commit at once**, then process outside the transaction:

1. `UPDATE job SET status = 'PROCESSING', locked_until = now() + interval '5 min'` for the chosen ids, commit.
2. Process outside any transaction.
3. A reaper job reclaims work whose `locked_until` has passed.

## 4. How does `NOWAIT` differ?

`NOWAIT` **errors immediately** if the row is locked; good for failing fast to a user. `SKIP LOCKED` silently skips.

## Follow-up questions

- **Why not Kafka/RabbitMQ?** You can, but a DB queue lets you write the job in the same transaction as the business change, with no extra infrastructure at moderate load.
- **Auto-assigning seats?** `SKIP LOCKED` spreads contention over many rows instead of piling onto one seat.
- **A worker dies midway?** Its transaction rolls back, locks release, the job is `PENDING` again; with `locked_until`, the reaper handles it.
- **Trap:** "`SKIP LOCKED` is safe for any read." It skips data on purpose.
