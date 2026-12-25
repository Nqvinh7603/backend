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

**`FOR UPDATE SKIP LOCKED`** locks rows but **skips rows someone else has locked** instead of waiting, so **many workers** can take jobs without stepping on each other.

```mermaid
flowchart TD
  J["Job table, PENDING"] --> W1["Worker 1: FOR UPDATE<br/>SKIP LOCKED LIMIT 10"]
  J --> W2["Worker 2: same query"]
  W1 -->|"locks first 10 jobs"| A["Processes jobs 1–10"]
  W2 -->|"skips locked rows"| B["Processes jobs 11–20"]
```


**3 points to say:**

1. Fits job queues and outboxes.
2. Results are deliberately incomplete: never count with it.
3. Long jobs: claim, commit at once, process later.

## 1. How does a worker take jobs?

Like a counter with several clerks: a file someone is already holding gets skipped, you take the next one.

```sql
SELECT id, payload FROM job
WHERE status = 'PENDING'
ORDER BY created_at LIMIT 10
FOR UPDATE SKIP LOCKED;   -- other workers get 10 other jobs
```

## 2. What are the traps?

- **Deliberately incomplete results**: don't use it to count or check "any seats left".
- **Locks held during processing**: long jobs make long transactions.
- **No strict ordering** across workers.
- **Needs an index** matching `WHERE` + `ORDER BY`.

## 3. What about long-running jobs?

1. Pick jobs, set `status = 'PROCESSING'`, `locked_until = now() + 5 min`, **commit at once**.
2. Process outside the transaction.
3. Another job reclaims work past `locked_until`.

## Follow-up questions

- **How is `NOWAIT` different?** It errors immediately on a locked row instead of quietly skipping.
- **Why not Kafka?** A queue in the database writes jobs in the same transaction as the business data, with no extra infrastructure.
- **Trap:** "`SKIP LOCKED` is safe for any query." It skips data on purpose.
