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
### A check-then-act race makes a balance negative
Two requests both read a balance of 50 and subtract, so the balance ends at -20. This is a **check-then-act** race. A REPEATABLE READ (RR) transaction doesn't prevent it, because a plain `SELECT` takes no row lock.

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

### Conditional UPDATE, FOR UPDATE and a version column
The cheapest fix is to put the condition into the `UPDATE`. If you must read before deciding, use `FOR UPDATE` so the next request waits.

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

### Row lock types in InnoDB
Many transactions can hold a shared (S) lock, but only one can hold an exclusive (X) lock. Some types also lock the **gap** between records.

| Lock | Name in `data_locks` | Locks |
| --- | --- | --- |
| Record | `X,REC_NOT_GAP` | Exactly one index record |
| Gap | `X,GAP` | The gap before a record, blocks inserts |
| Next-key | `X` | A record + the gap before it |
| Insert intention | `X,GAP,INSERT_INTENTION` | Waits to insert into a locked gap |

### What an UPDATE locks by index and isolation level
To see what a statement locks, run it in an open transaction and read **`performance_schema.data_locks`** from another session. Under RR, InnoDB also locks the index ranges it scanned, to prevent phantoms.

- PK equality: one record lock, under both RR and READ COMMITTED (RC)
- PK range, RR: next-key locks, blocking inserts into the range
- Secondary index, RR: locks the secondary index, PK and gap
- Unindexed column: RR locks every row, RC keeps locks only on matching rows

### Lock contention on a hot row
**Lock contention** means many requests are waiting for the same lock. A row locked for 5 ms each time serves at most 200 transactions per second, even with more servers.

| Scenario | Contention |
| --- | --- |
| 1,000 req/s over 1 million accounts | Low, rarely waits |
| 1,000 req/s on one flight's seat counter | High, queues on the lock |

### Remember
- Plain `SELECT` reads via MVCC and isn't blocked by X locks.
- Intention locks (IS/IX) signal that a transaction will lock rows in a table.
- READ COMMITTED locks far less than REPEATABLE READ.
- Monitor `Innodb_row_lock_waits` and `Innodb_row_lock_time_avg`.
### Interview points
- Which lock does a transfer need? → An exclusive record lock, taken with `FOR UPDATE` by primary key.
- Why does `FOR SHARE` deadlock? → Both hold S, then both request X.
- What are gap locks for? → Preventing phantoms under REPEATABLE READ.
### Common mistakes
- Running an `UPDATE` by an unindexed column under RR, which locks the whole table.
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

The code sits inside `@Transactional` and the database runs at REPEATABLE READ, MySQL's default. The author believed that was safe. But a plain `SELECT` locks nothing; it only reads a snapshot. By the time the second request subtracts, the 50 it read is out of date.

## Conditional UPDATE and FOR UPDATE prevent a negative balance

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

## The data_locks table shows what a statement locks

Many people guess what a statement locks, although MySQL can show you directly. Open a transaction, run the statement, don't commit yet, and switch to another session:

```sql
-- See exactly what a statement locks (from another session while the transaction is open)
SELECT index_name, lock_type, lock_mode, lock_status, lock_data
FROM performance_schema.data_locks WHERE object_name = 'account';
-- PRIMARY | RECORD | X,REC_NOT_GAP | GRANTED | 'A'
```

`X` is a write lock, and `REC_NOT_GAP` means it covers that row and nothing else. This is the smallest possible lock: a lookup by primary key, one row, and nobody working with other accounts is affected.

Change the condition and the result changes quite a lot. The table below was measured on MySQL 8.4, on a four-row table with keys 1, 2, 5 and 9. The `owner_id` column has an index, `note` doesn't.

| Statement | REPEATABLE READ | READ COMMITTED |
| --- | --- | --- |
| `WHERE id = 2` | `X,REC_NOT_GAP` on 2 | same as RR |
| `WHERE id BETWEEN 2 AND 5` | record on 2, next-key on 5 | records on 2 and 5 |
| `WHERE owner_id = 20` (secondary) | next-keys on the secondary + a gap up to the next row, records on the PK | records only |
| `WHERE note = 'c'` (unindexed) | `X` on **all 4 rows** + supremum | only the matching row |
| `WHERE id = 4 FOR UPDATE` (missing) | `X,GAP` on 5 | no lock |

Many diagrams online show the second row also locking 9. Older MySQL versions did that; 8.4 doesn't. When in doubt, try it on the version you actually run.

## Gap locks and next-key locks at REPEATABLE READ

In the last line of the table above, the statement searches for 4, finds nothing, and still takes a lock. It locks the empty space before 5, which is called a gap lock. While it is held, nobody can insert a 3 or a 4.

MySQL does this to guarantee REPEATABLE READ for locking reads: run the statement again in the same transaction and no new row will have slipped in. A next-key lock is a row together with the gap right before it. PostgreSQL has no such lock.

What this means in practice shows in the `note` line. Without an index the statement has to scan the whole table, and it locks every row it scans. A job that changes three rows can block the entire system. So every column in the `WHERE` of a frequently run `UPDATE` or `DELETE` needs an index. Moving a job to READ COMMITTED also helps a great deal, because rows that don't match are released right away.

## Lock contention on a hot row

Correct locking can still be slow. The seat counter of a popular flight is one row, and only one transaction can hold it at a time. If each holds it for 5 ms, the ceiling is 200 transactions a second, however many servers you add.

Start by shortening the hold: put the `UPDATE` on the hot row at the end of the transaction, right before the commit. If that isn't enough, spread it over several rows, for example by dividing the seats into ten parts. To see who is waiting for whom, look at `sys.innodb_lock_waits`.

## Exercises

### Exercise 1: Find the bug in a transfer using SELECT FOR SHARE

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

### Exercise 2: An UPDATE job causes Lock wait timeout exceeded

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
