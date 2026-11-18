---
title: "Locks in InnoDB: from the global lock to gap locks, read through data_locks"
description: "A money transfer that drives a balance negative, MySQL's lock types from global down to row level (intention, AUTO-INC, record, gap, next-key, insert intention), and performance_schema.data_locks for each kind of statement at REPEATABLE READ and READ COMMITTED, measured on MySQL 8.4."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [innodb-locks, data-locks, gap-lock, intention-lock, lock-contention]
---

> **Transactions and locking in depth** series: [1. Transactions from the inside](/en/posts/transaction-ben-trong-mvcc-undo-log) · [2. Harmful transactions](/en/posts/transaction-gay-hai-va-cach-tim) · **3. Locks in InnoDB** · [4. Optimistic, pessimistic and the booking lab](/en/posts/optimistic-va-pessimistic-locking)

Transactions take care of atomicity and of how a unit of work sees the data. But when two requests change **the same** thing, what decides whether the result is right is **ordering**, and that's the job of locks. This post:

1. Starts from a money transfer that drives a balance negative.
2. Walks through MySQL InnoDB's lock types, from locking the whole instance down to locking a single index record.
3. Reads `performance_schema.data_locks` so you can **see** what each statement locks, at REPEATABLE READ and READ COMMITTED.
4. Looks at lock contention: why one hot row caps throughput.

[Part 4](/en/posts/optimistic-va-pessimistic-locking) builds on this to compare pessimistic locking, optimistic locking, conditional updates and a Redis lock with real measurements on a seat booking exercise.

Every experiment ran on MySQL 8.4.11 in Docker. Read first: [transactions, isolation levels and locking](/en/posts/transaction-isolation-locking) (S/X locks, gap locks, deadlock basics) and [part 1](/en/posts/transaction-ben-trong-mvcc-undo-log) of this series (consistent reads versus current reads).

## 1. The problem: a transfer that makes the balance negative

Account A holds 50. Two requests arrive at almost the same moment: A sends 30 to B, and A sends 40 to C. The business rule: the balance must never go negative. The "obvious" code reads the balance, checks it, then subtracts:

```mermaid
sequenceDiagram
  participant R1 as Request A→B 30
  participant DB as account A
  participant R2 as Request A→C 40
  R1->>DB: SELECT amount (50)
  R2->>DB: SELECT amount (50)
  Note over R1: 50 >= 30, allowed
  Note over R2: 50 >= 40, allowed
  R1->>DB: UPDATE amount = amount - 30 (20)
  R2->>DB: UPDATE amount = amount - 40 (-20)
```

Both checks were correct **when they read**, but together they're wrong. This is a check-then-act race: not a lost update (`amount = amount - x` doesn't overwrite the other's value), but a decision based on a value that's already stale. Wrapping both steps in a transaction doesn't save you: at REPEATABLE READ a plain `SELECT` reads the snapshot and locks nothing.

There are three fixes, from cheapest to most expensive:

```sql
-- 1. Fold the check into the write: one atomic statement
UPDATE account SET amount = amount - 30 WHERE id = 'A' AND amount >= 30;
-- affected rows = 0 means insufficient funds

-- 2. Pessimistic: lock the row as you read it (exclusive lock)
START TRANSACTION;
SELECT amount FROM account WHERE id = 'A' FOR UPDATE;   -- the other request waits here
UPDATE account SET amount = amount - 30 WHERE id = 'A';
COMMIT;

-- 3. Optimistic: no lock on read, detect the conflict on write
UPDATE account SET amount = 20, version = version + 1 WHERE id = 'A' AND version = 7;
```

The slides ask: "which kind of lock solves this?" Answer: an **exclusive lock** (`FOR UPDATE`), and because the condition is a primary key equality, it's a **record lock** on exactly one record. Section 3 shows that with `data_locks` output.

## 2. MySQL's lock types

### 2.1. By operation: shared, exclusive and intention

- **Shared (S)**: a read lock. Several transactions can hold S on the same row. Taken by `SELECT ... FOR SHARE`.
- **Exclusive (X)**: a write lock. Only one transaction holds it, and it blocks other transactions' S and X. Taken by `SELECT ... FOR UPDATE`, `UPDATE`, `DELETE`.

Note: "blocks reads" here means it blocks **locking reads**. A plain `SELECT` can still read a row under an X lock thanks to MVCC.

At table level there are also **intention locks**: before locking a row, a transaction puts IS or IX on the **table** to announce "I'm about to lock some rows in S/X mode". The point: a whole-table lock request (`LOCK TABLES ... WRITE`) only has to look at intention locks to detect a conflict, instead of scanning every row.

| Held \ Requested | IS | IX | S (table) | X (table) |
| --- | --- | --- | --- | --- |
| IS | granted | granted | granted | blocked |
| IX | granted | granted | blocked | blocked |
| S (table) | granted | blocked | granted | blocked |
| X (table) | blocked | blocked | blocked | blocked |

Two intention locks never block each other: a thousand transactions can all hold IX on one table and still run in parallel; real conflicts happen at row level.

### 2.2. By scope: from the instance down to a record

| Level | Example | When you meet it |
| --- | --- | --- |
| Global | `FLUSH TABLES WITH READ LOCK` | Backup tools need a consistent point; blocks every write on the instance |
| Table | `LOCK TABLES t READ/WRITE`, metadata locks (MDL), intention locks | MDL: `ALTER TABLE` waits for every transaction using the table |
| AUTO-INC | A special lock while handing out `AUTO_INCREMENT` values | Bulk inserts |
| Row | Record, gap, next-key, insert intention | Every `UPDATE`, `DELETE`, locking read, `INSERT` |

:::til[MySQL 8 has `LOCK INSTANCE FOR BACKUP`, lighter than the global lock]{level=senior}
`FLUSH TABLES WITH READ LOCK` blocks **every** write on the instance, and if a long query is running it has to wait, while new writes queue up behind it: the whole system stalls. MySQL 8.0 added `LOCK INSTANCE FOR BACKUP`, which only blocks DDL and a few admin operations and lets DML keep running, enough for hot backups such as MySQL Enterprise Backup or Percona XtraBackup. With `mysqldump`, use `--single-transaction` to get a consistent snapshot through MVCC instead of locks.
:::

The **AUTO-INC lock** has improved a lot (the slides note this). The `innodb_autoinc_lock_mode` setting:

- `0` (traditional): a table-level lock until the end of the `INSERT`, so concurrent inserts queue.
- `1` (consecutive): simple inserts hold only a very short mutex; bulk inserts with an unknown row count (`INSERT ... SELECT`) still lock the table.
- `2` (interleaved): **the default since MySQL 8.0** (I checked on 8.4: the value is 2). No table lock; ids from concurrent bulk inserts may interleave. It's safe because the binlog defaults to `ROW` format.

In every mode, ids handed to an insert that rolled back are never reused, so gaps in the id sequence are normal.

**Row locks** matter most for applications:

| Lock | Name in `data_locks` | Locks the gap? | Meaning |
| --- | --- | --- | --- |
| Record lock | `X,REC_NOT_GAP` | No | Locks exactly one index record |
| Gap lock | `X,GAP` | Yes | Locks the gap **before** a record, blocking inserts into it |
| Next-key lock | `X` | Yes | The record plus the gap before it |
| Insert intention | `X,GAP,INSERT_INTENTION` | (waits on gaps) | Asks to insert into a gap; blocked by others' gap/next-key locks |

## 3. Reading `performance_schema.data_locks`

Don't guess, look. Each experiment: open a transaction, run one statement, read `data_locks`, roll back.

```sql
SELECT index_name, lock_type, lock_mode, lock_status, lock_data
FROM performance_schema.data_locks
WHERE object_name = 'account_balance';
```

Test table: `account_balance(account_number PK, owner_id, balance, note)` with a secondary index `idx_owner(owner_id)`, holding 4 rows with `account_number` = 1, 2, 5, 9 (`owner_id` 10, 20, 20, 30 respectively). The `note` column has no index.

| Statement | REPEATABLE READ | READ COMMITTED |
| --- | --- | --- |
| `UPDATE ... WHERE account_number = 2` | `X,REC_NOT_GAP` on 2 | same as RR |
| `UPDATE ... WHERE account_number BETWEEN 2 AND 5` | `X,REC_NOT_GAP` on 2, `X` (next-key) on 5 | `X,REC_NOT_GAP` on 2 and 5 |
| `UPDATE ... WHERE owner_id = 20` (secondary index) | `idx_owner`: `X` on (20,2), (20,5), `X,GAP` on (30,9); `PRIMARY`: `REC_NOT_GAP` on 2, 5 | `REC_NOT_GAP` on (20,2), (20,5) and PK 2, 5 |
| `UPDATE ... WHERE note = 'c'` (no index) | `X` on **all 4 rows** + the `supremum pseudo-record` | only `REC_NOT_GAP` on 5 |
| `SELECT ... WHERE account_number = 4 FOR UPDATE` (doesn't exist) | `X,GAP` on 5 | no row locks at all |

Every case also has a `TABLE ... IX` row: the intention lock from section 2.1.

Reading the table:

- **Primary key equality**: a single record lock, at both levels. This is the cheapest case, and it's the "record lock" answer for the transfer problem.
- **A primary key range at RR**: the next-key lock on 5 covers the gap (2, 5), so nobody can insert row 3 or 4. I tried it: while that transaction was open, `INSERT ... VALUES (4, ...)` in another session waited with an `X,GAP,INSERT_INTENTION` lock in `WAITING` state on record 5, while `INSERT ... VALUES (7, ...)` went straight through.
- **A non-unique secondary index at RR**: two sets of locks (on the secondary index and on the primary key), plus a gap lock that blocks inserts with `owner_id` between 20 and 30.
- **No index at RR**: every scanned row is locked, which means the whole table, including the "supremum" (the gap after the last row). At RC, InnoDB immediately releases rows that don't match the `WHERE`.

:::pitfall[`FOR SHARE` is not enough for "read, check, then write"]{level=mid}
It sounds reasonable: read the balance with `SELECT ... FOR SHARE` so nobody changes it while you check, then `UPDATE`. But S is compatible with S, so two transfer requests both get S on account A, both see enough money, then both ask for X to write: each waits for the other to release its S, InnoDB detects a deadlock and rolls one back. I reproduced this on MySQL 8.4: the second session got error 1213. When you read in order to **decide a write**, use `FOR UPDATE` (X from the start, the second request waits) or put the condition into the `UPDATE` itself.
:::

:::pitfall[The range-lock diagram in many references no longer matches MySQL 8.4]{level=senior}
Many references (including the slides' diagram, taken from the book *Efficient MySQL Performance*) show `UPDATE ... WHERE account_number BETWEEN 2 AND 5` at RR also taking a **next-key lock on the record right after the range** (or on the supremum if there's none). That's the behaviour of older MySQL versions. On MySQL 8.4 I measured: a record lock on 2, a next-key lock on 5, and **nothing** on 9. The lesson: when you need to know exactly what a statement locks, run it on the version you actually use and read `data_locks`; don't trust a diagram.
:::

**"Why does it lock extra rows?"** The slides quote an amusing passage in which Nichter advises not to dig too deep because "InnoDB is a black box", and give the short answer: to keep REPEATABLE READ. More precisely: a locking read at RR must guarantee that rerunning it in the same transaction shows no new rows (no phantoms). InnoDB does that by locking the **ranges** of the index it scanned, not just the matching rows. The less selective the index, the wider the range. That's also why RC locks far less: RC doesn't promise phantom protection for locking reads.

When there is real waiting, the `sys.innodb_lock_waits` view tells you who blocks whom, and even suggests the `KILL` statement:

```text
waiting_query: INSERT INTO account_balance VALUES (4,40,0,'x')
blocking_pid: 21
blocking_query: DO SLEEP(6)
wait_age: 00:00:01
sql_kill_blocking_connection: KILL 21
```

`blocking_query` is the statement the blocking connection is **running now**, not the one that took the lock (here the lock came from an earlier `UPDATE`). To find the statement that caused the lock, look at `performance_schema.events_statements_history` for that thread.

## 4. Lock contention: low or high

Contention is how much requests **compete for the same resource**. With the same 1,000 requests per second:

- **Low contention**: spread over a million accounts, two requests touching the same row is rare.
- **High contention**: all on one row, like the seats-left counter of a flight that just went on sale.

High contention caps throughput by lock hold time: if each transaction holds the hot row's lock for 5 ms, that row serves at most about 200 transactions per second, and adding servers doesn't help. Monitor it with `SHOW GLOBAL STATUS LIKE 'Innodb_row_lock%'` (`Innodb_row_lock_waits`, `Innodb_row_lock_time_avg`) and `sys.innodb_lock_waits`.

The level of contention is what decides between pessimistic and optimistic locking. [Part 4](/en/posts/optimistic-va-pessimistic-locking) measures that on the booking exercise.

## Exercises

### Exercise 1: Which lock solves the transfer problem

**Task (paraphrased):** for the transfer problem in section 1, (a) which lock type by operation is needed, (b) which kind of row lock.

**Solution:** (a) an exclusive lock, because the second request must wait for both the read-to-decide and the write; `FOR SHARE` isn't enough, since both sides holding S and then both requesting X deadlock. (b) a record lock: the condition is a primary key equality, so `data_locks` shows only `X,REC_NOT_GAP` on account A (the first row of the table in section 3). Better still, skip the read: `UPDATE account SET amount = amount - 30 WHERE id = 'A' AND amount >= 30` takes exactly that record lock in one statement.

### Exercise 2: Predict, then verify the locks

**Task (my own addition):** before putting an `UPDATE` on a hot path, predict what it locks and verify it.

**Solution:** the process I used for the table in section 3: create a small table with the same kinds of indexes as production, open a transaction at the application's isolation level, run the statement, read `data_locks`, roll back. Turn it into a script that takes the statement as a parameter, so it can run in CI when a hot query changes:

```bash
run() {  # $1 = isolation level, $2 = statement
  mysql -t lab <<SQL
SET SESSION TRANSACTION ISOLATION LEVEL $1;
START TRANSACTION;
$2;
SELECT index_name, lock_type, lock_mode, lock_data
FROM performance_schema.data_locks
WHERE object_name = 'account_balance' ORDER BY index_name, lock_data;
ROLLBACK;
SQL
}
run "REPEATABLE READ" "UPDATE account_balance SET balance = balance + 10 WHERE owner_id = 20"
```

The most common surprises: a statement filtering on a non-unique secondary index also gap-locks the next record, and a statement with no usable index locks the whole table.

## Interview questions

### Junior

:::interview[How do a shared lock and an exclusive lock differ?]{level=junior}
Shared (S) is a read lock: many transactions can hold it at once, but it blocks anyone who wants to write. Exclusive (X) is a write lock: only one transaction holds it, and it blocks others' S and X. `FOR SHARE` takes S; `FOR UPDATE`, `UPDATE` and `DELETE` take X. A plain `SELECT` takes no lock thanks to MVCC.
:::

:::interview[Why is an `UPDATE` by primary key the cheapest kind of locking in InnoDB?]{level=junior}
An equality match on the primary key finds exactly one record in the clustered index, so InnoDB sets a single record lock (`X,REC_NOT_GAP`) on it, at both REPEATABLE READ and READ COMMITTED. No gap lock, no extra locks on secondary indexes, so it doesn't block inserts or updates of other rows.
:::

### Mid

:::interview[What are intention locks for?]{level=mid}
They're table-level locks (IS/IX) set before locking rows, announcing "this transaction holds S/X locks on some rows". A request to lock the whole table then only has to check intention locks instead of scanning every row. Intention locks don't block each other, so they don't reduce row-level concurrency.
:::

:::interview[What does an `UPDATE` on an unindexed column lock at REPEATABLE READ?]{level=mid}
It has to scan the clustered index, and at RR it takes next-key locks on **every record it scanned** plus the supremum, i.e. the whole table, blocking all other updates and inserts. At READ COMMITTED, InnoDB releases the locks on rows that don't match the `WHERE` right away. The right fix is an index for the condition.
:::

### Senior

:::interview[`data_locks` shows `X,GAP` and `X,GAP,INSERT_INTENTION WAITING` on the same record. What is going on?]{level=senior}
One transaction holds a gap (or next-key) lock on the gap before that record, typically from a locking read or a range `UPDATE` at RR, or a `SELECT ... FOR UPDATE` on a value that doesn't exist. Another transaction wants to `INSERT` into that gap, so it waits on an insert intention lock. If both hold the gap and both insert, it becomes a deadlock. Ways out: use a unique constraint instead of check-then-insert, lock by primary key, or consider READ COMMITTED.
:::

:::interview[A diagram says a range UPDATE also locks the record after the range. How do you verify it?]{level=senior}
Run that statement in a transaction on the exact MySQL version you use, then read `performance_schema.data_locks` (`index_name`, `lock_mode`, `lock_data`). On MySQL 8.4, `BETWEEN 2 AND 5` on the primary key only locks record 2 and next-key 5, not the following record; older versions did. Locking behaviour changes between versions, so always measure instead of trusting a diagram.
:::

## Useful phrases for interviews

- "Checking in a plain SELECT and then writing is a check-then-act race, even inside a transaction."
- "An equality match on the primary key takes a single record lock, which is the cheapest case."
- "At repeatable read, InnoDB locks the ranges it scanned, not just the matching rows, to prevent phantoms."
- "Intention locks live at table level and never conflict with each other."
- "Before shipping a hot query, I run it in a transaction and read performance_schema.data_locks."
- "Without an index, an UPDATE at repeatable read effectively locks the whole table."
- "One hot row caps throughput at roughly one over the lock hold time."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
