---
title: "What is FOR UPDATE SKIP LOCKED for, and what are its pitfalls?"
level: mid
access: pro
order: 240
subtopic: database-locks
tier: extended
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
  wrong:
    - "It locks only the rows it returns, not the whole table."
    - "The reverse: `SKIP LOCKED` never waits; it passes over any row that is locked."
    - "It does not read uncommitted data. The error is an undercount, since locked rows are left out."
---

## Short answer

It locks the rows it returns and passes over rows someone else has locked, so many workers can take jobs at once without getting the same ones.

```mermaid
flowchart TD
  J["Job table, PENDING"] --> W1["Worker 1: FOR UPDATE<br/>SKIP LOCKED LIMIT 10"]
  J --> W2["Worker 2: same query"]
  W1 -->|"locks first 10 jobs"| A["Processes jobs 1–10"]
  W2 -->|"skips locked rows"| B["Processes jobs 11–20"]
```

**3 points to say:**

1. Fits job queues and outboxes.
2. Results are deliberately incomplete, so never count with it.
3. For long jobs, commit first and process later.

## 1. Two workers share a job table

The `job` table has 20 `PENDING` rows and two workers run this query:

```sql
SELECT id, payload FROM job
WHERE status = 'PENDING'
ORDER BY created_at LIMIT 10
FOR UPDATE SKIP LOCKED;   -- other workers get 10 other jobs
```

Worker 1 locks jobs 1 to 10. Worker 2 passes over those ten rows and takes jobs 11 to 20. With `FOR UPDATE` alone, worker 2 would wait for worker 1 to commit. Add an index on `(status, created_at)`, because workers run this query constantly.

## 2. Why you can't count free seats with `SKIP LOCKED`

Say 5 seats are free and 3 of them are locked by customers who are booking. The query sees only 2. Those customers may still cancel, so 2 doesn't tell you how many seats are left. Order isn't guaranteed either: an older job can finish later.

## 3. For jobs that take minutes, commit before processing

If you commit only after processing, the transaction runs long and holds its locks the whole time. Split it up:

1. Pick the jobs, set `status = 'PROCESSING'` and `locked_until = now() + 5 min`, then commit.
2. Process outside the transaction and mark the job done at the end.
3. A scheduled task puts jobs past `locked_until` back to `PENDING`.

If a worker takes longer than 5 minutes, a job may run twice, so the processing must be safe to repeat.

## Follow-up questions

- **How is `NOWAIT` different?** It raises an error at once on a locked row instead of quietly skipping it.
- **Why not Kafka?** A job table can be written in the same transaction as the business data and needs no extra infrastructure.
- **Trap:** Adding `SKIP LOCKED` to a stock check to avoid waiting. Locked rows vanish, and customers see "sold out" while stock remains.
