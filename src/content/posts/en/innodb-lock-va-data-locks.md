---
title: "Locks in InnoDB: see what each statement locks with data_locks"
description: "An account holds 50, transfers of 30 and 40 both go through, and the balance ends at -20 even though the code runs in a transaction. Fix it properly, then use data_locks on MySQL 8.4 to see what each statement really locks."
date: 2026-11-18
area: database
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [innodb-locks, data-locks, gap-lock, intention-lock, lock-contention]
---

> **Transactions and locking in depth** series: [1. Transactions from the inside](/en/posts/transaction-ben-trong-mvcc-undo-log) · [2. Harmful transactions](/en/posts/transaction-gay-hai-va-cach-tim) · **3. Locks in InnoDB** · [4. Optimistic, pessimistic and the booking lab](/en/posts/optimistic-va-pessimistic-locking)

:::summary
If you read a balance with a plain `SELECT` and then decide to write, two requests can still slip past each other, with or without a transaction. Put the condition into the `UPDATE` itself, or read with `FOR UPDATE`. At MySQL's default level a write locks everything it scanned, so a missing index on the `WHERE` column locks the whole table.
:::

::::sheet
### A transfer that drives a balance negative
Two requests both read a balance of 50, both see enough money, both subtract: the balance hits -20. It's a **check-then-act** race; wrapping it in an RR transaction doesn't help because a plain `SELECT` **takes no lock**.

```mermaid
sequenceDiagram
  participant R1 as A→B 30
  participant DB as account A
  participant R2 as A→C 40
  R1->>DB: SELECT amount (50)
  R2->>DB: SELECT amount (50)
  R1->>DB: UPDATE amount - 30 (20)
  R2->>DB: UPDATE amount - 40 (-20)
```

### Three fixes
Cheapest first. When you read in order to decide a write, use **`FOR UPDATE`** (X lock from the start, others wait), not `FOR SHARE`.

```sql
-- 1. Fold the check into the write
UPDATE account SET amount = amount - 30
WHERE id = 'A' AND amount >= 30;
-- 2. Pessimistic: lock the row on read
SELECT amount FROM account
WHERE id = 'A' FOR UPDATE;
-- 3. Optimistic: check a version on write
UPDATE account SET amount = 20, version = 8
WHERE id = 'A' AND version = 7;
```

### Row lock types
**Shared (S)** lets many sessions hold a locking read; **Exclusive (X)** allows only one. The four row locks differ in whether they also lock the **gap** between records.

| Lock | Name in `data_locks` | Locks |
| --- | --- | --- |
| Record | `X,REC_NOT_GAP` | Exactly one index record |
| Gap | `X,GAP` | The gap before a record, blocks inserts |
| Next-key | `X` | A record + the gap before it |
| Insert intention | `X,GAP,INSERT_INTENTION` | Wants to insert, waits on others' gaps |

### What one UPDATE locks
Don't guess: open a transaction, run the statement, read **`performance_schema.data_locks`**, roll back. Under **RR**, InnoDB locks the scanned index ranges to prevent phantoms.

- PK equality: one record lock, under both RR and RC
- PK range, RR: next-key, blocks inserts into the range
- Secondary index, RR: locks the secondary index, PK and gap
- Unindexed column, RR: the whole table; RC only matching rows

### Hot rows
**Contention** is how much requests fight over one resource. Hold a hot row's lock for 5 ms and it serves at most ~**200 transactions/second**; more servers don't help.

| Scenario | Contention |
| --- | --- |
| 1,000 req/s over 1 million accounts | Low, rarely waits |
| 1,000 req/s on one flight's seat counter | High, queues on the lock |

### Remember
- Plain `SELECT` reads via MVCC and isn't blocked by X locks.
- Intention locks (IS/IX) flag that rows in a table will be locked.
- RC locks far less than RR.
- Watch `Innodb_row_lock_waits` and `Innodb_row_lock_time_avg`.
### Interview points
- Which lock for a transfer? → An exclusive record lock: `FOR UPDATE` by primary key.
- Why does `FOR SHARE` deadlock? → Both hold S, both request X.
- What are gap locks for? → Preventing phantoms under REPEATABLE READ.
### Common mistakes
- `UPDATE` on an unindexed column under RR locks the whole table.
- Trusting an RR transaction to prevent check-then-act.
- Guessing locks instead of reading `data_locks` on your exact version.
::::

Account A holds 50. Two transfers arrive at almost the same moment, one for 30 and one for 40. The code reads the balance, sees that there is enough and subtracts. Both transfers succeed, and A is left with -20.

```mermaid
sequenceDiagram
  participant R1 as Request A→B 30
  participant DB as account A (50)
  participant R2 as Request A→C 40
  R1->>DB: SELECT amount (50)
  R2->>DB: SELECT amount (50)
  R1->>DB: UPDATE amount - 30 (20)
  R2->>DB: UPDATE amount - 40 (-20)
```

The code sits inside `@Transactional` and the database runs at REPEATABLE READ, MySQL's default. The author believed that was safe. But a plain `SELECT` locks nothing; it only reads a snapshot. By the time the second request subtracts, the 50 it is holding is out of date.

## Let the UPDATE do the checking

The cheapest fix is to drop the read altogether:

```sql
-- Fold the check into the write: one atomic statement, one record lock
UPDATE account SET amount = amount - 30 WHERE id = 'A' AND amount >= 30;
-- affected rows = 0: insufficient funds

-- Or lock on read
START TRANSACTION;
SELECT amount FROM account WHERE id = 'A' FOR UPDATE;   -- the other request waits here
UPDATE account SET amount = amount - 30 WHERE id = 'A';
COMMIT;
```

When two requests run the first statement together, one of them has to wait. When its turn comes, it compares `amount >= 30` with the latest number, and if there isn't enough it changes no rows. Your part is to check the affected row count. Forget that, and the customer is told the transfer succeeded while the money hasn't moved.

When you need other data to decide, such as a daily limit or the account status, use the second way. `FOR UPDATE` takes the write lock at the moment of reading, and the next request waits there. The lock is held until commit, so don't make an HTTP call in between.

Another way is to add a `version` column and check it on write. It suits rows that few people touch at the same time; [part 4](https://steelreed.com/en/posts/optimistic-va-pessimistic-locking/) compares them in detail.

## See what a statement locks

People tend to guess about locks, while MySQL will simply show you. Open a transaction, run the statement, don't commit yet, and switch to another session:

```sql
-- See exactly what a statement locks (from another session while the transaction is open)
SELECT index_name, lock_type, lock_mode, lock_status, lock_data
FROM performance_schema.data_locks WHERE object_name = 'account';
-- PRIMARY | RECORD | X,REC_NOT_GAP | GRANTED | 'A'
```

`X` is a write lock, and `REC_NOT_GAP` means it covers that row and nothing else. This is the best case: a lookup by primary key, one row, and nobody working with other accounts is affected.

Change the condition and the result changes quite a lot. The table below was measured on MySQL 8.4, on a four-row table with keys 1, 2, 5 and 9. The `owner_id` column has an index, `note` doesn't.

| Statement | REPEATABLE READ | READ COMMITTED |
| --- | --- | --- |
| `WHERE id = 2` | `X,REC_NOT_GAP` on 2 | same as RR |
| `WHERE id BETWEEN 2 AND 5` | record on 2, next-key on 5 | records on 2 and 5 |
| `WHERE owner_id = 20` (secondary) | next-keys on the secondary + a gap up to the next row, records on the PK | records only |
| `WHERE note = 'c'` (unindexed) | `X` on **all 4 rows** + supremum | only the matching row |
| `WHERE id = 4 FOR UPDATE` (missing) | `X,GAP` on 5 | no lock |

Many diagrams online show the second row also locking 9. Older MySQL versions did that; 8.4 doesn't. When in doubt, try it on the version you actually run.

## Locking places where no row exists

The last line of the table looks odd: it searches for 4, finds nothing, and still takes a lock. What it locks is the empty space before 5, called a gap lock. While it is held, nobody can insert a 3 or a 4.

MySQL does this to keep REPEATABLE READ's promise for locking reads: run the statement again in the same transaction and no new row will have slipped in. A next-key lock is a row together with the gap right before it. PostgreSQL has no such lock.

What this means in practice shows in the `note` line. Without an index the statement has to scan the whole table, and it locks wherever it goes. A job that changes three rows can block the entire system. So every column in the `WHERE` of a frequently run `UPDATE` or `DELETE` needs an index. Moving a job to READ COMMITTED also helps a great deal, because rows that don't match are released right away.

## When everyone needs the same row

Correct locking can still be slow. The seat counter of a popular flight is one row, and only one transaction can hold it at a time. If each holds it for 5 ms, the ceiling is 200 transactions a second, however many servers you add.

Start by shortening the hold: put the `UPDATE` on the hot row at the end of the transaction, right before the commit. If that isn't enough, spread it over several rows, for example by dividing the seats into ten parts. To see who is waiting for whom, look at `sys.innodb_lock_waits`.

## Exercises

### Exercise 1: Review "locked to be safe"

An AI wrote this and noted "it's locked, so it can't go negative". The balance indeed stays above zero, but something else goes wrong. Find it, write a test that shows it, then fix it.

```sql
START TRANSACTION;
SELECT amount FROM account WHERE id = 'A' FOR SHARE;
-- app: if (amount >= 30)
UPDATE account SET amount = amount - 30 WHERE id = 'A';
COMMIT;
```

::::deep[Solution to Exercise 1]
`FOR SHARE` is a read lock, and two requests can hold it at once. Both see enough money, then both ask for the write lock. Each waits for the other to release its read lock. InnoDB notices the deadlock and rolls one back with error 1213, so that customer sees an error even though the account may still have enough money.

The test: two threads released together by a `CountDownLatch`, on a real MySQL through Testcontainers, counting 1213 errors. You usually get one per pair.

Fix it with `UPDATE ... WHERE id = 'A' AND amount >= 30` and check the row count, or change `FOR SHARE` to `FOR UPDATE`.
::::

### Exercise 2: The job that freezes suspicious accounts

A new job runs `UPDATE account SET status = 'FROZEN' WHERE note LIKE '%fraud%'` at REPEATABLE READ and takes 40 seconds. Meanwhile the transfer API returns `Lock wait timeout exceeded` again and again. Why, what do you do in the first 15 minutes, and how do you rewrite the job? Would an index on `note` help?

::::deep[Solution to Exercise 2]
The statement scans the whole table and keeps a lock on every row it has passed until it commits. The further it gets, the more accounts are blocked. An ordinary index on `note` doesn't help, because `LIKE '%fraud%'` starts with `%` and still has to read everything.

For now, stop the job. MySQL rolls back what it changed and releases the locks, and transfers that are sent again will go through.

Then rewrite it: find the ids with a plain `SELECT`, which locks nothing, and run `UPDATE ... WHERE id IN (...)` in small batches, one transaction each. Before deploying, run one batch and look at `data_locks` to make sure only those ids are locked.
::::

## Useful phrases for interviews

- "Checking in a plain SELECT and then writing is a check-then-act race, even inside a transaction."
- "An equality match on the primary key takes a single record lock, which is the cheapest case."
- "At repeatable read, InnoDB locks the ranges it scanned, not just the matching rows, to prevent phantoms."
- "Intention locks live at table level and never conflict with each other."
- "Before shipping a hot query, I run it in a transaction and read performance_schema.data_locks."
- "Without an index, an UPDATE at repeatable read effectively locks the whole table."
- "One hot row caps throughput at roughly one over the lock hold time."
