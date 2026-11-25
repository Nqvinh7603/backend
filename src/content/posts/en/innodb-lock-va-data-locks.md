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

When two requests change **the same** thing, **ordering** decides whether the result is right, and that's the job of locks. This post walks through InnoDB's lock types and reads `performance_schema.data_locks` to see what each statement locks. Read first: [transactions, isolation levels and locking](/en/posts/transaction-isolation-locking) (S/X locks, gap locks, deadlock basics) and [part 1](/en/posts/transaction-ben-trong-mvcc-undo-log) (consistent reads versus current reads).

:::summary
- Read-check-write is a check-then-act race; wrapping it in a RR transaction is still wrong because a plain `SELECT` locks nothing.
- Cheapest fix: fold the condition into the write (`... WHERE amount >= 30`). If you must read first, use `FOR UPDATE`, not `FOR SHARE` (deadlock-prone).
- An `UPDATE` by primary key equality takes a single record lock (`X,REC_NOT_GAP`) at both RR and RC.
- At RR, InnoDB locks the **ranges** of the index it scanned (gap, next-key) to prevent phantoms; RC locks far less.
- #1 trap: an `UPDATE` on an unindexed column at RR locks the whole table. Don't guess: read `data_locks` on the version you actually run.
- Hot row: holding its lock for 5 ms caps it at ~200 transactions/second, and more servers don't help.

**Picture it:** a record lock locks one room; a gap lock blocks the hallway between two rooms so nobody can build a new room there.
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

## 1. The problem: a transfer that makes the balance negative

**Key idea:** the decision uses a stale balance; an RR transaction doesn't help because a plain `SELECT` locks nothing.

A sends 30 to B and 40 to C at the same moment; the balance of 50 must never go negative:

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

This is a check-then-act race, not a lost update (`amount = amount - x` doesn't overwrite the other's value). At REPEATABLE READ a plain `SELECT` reads the snapshot and locks nothing.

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

The answer to "which lock?": an **exclusive lock** (`FOR UPDATE`), specifically a **record lock** because the condition is a primary key equality (section 3).

::::deep[What a race condition is]
A race condition: the result depends on how concurrent steps interleave. The three fixes above go from cheapest to most expensive.
::::

## 2. MySQL's lock types

**Key idea:** locks split by operation (S, X, intention) and by scope; for applications, row locks matter most.

### 2.1. By operation: shared, exclusive and intention

| Lock | Taken by | Who can hold it |
| --- | --- | --- |
| **Shared (S)** | `SELECT ... FOR SHARE` | Several transactions at once |
| **Exclusive (X)** | `SELECT ... FOR UPDATE`, `UPDATE`, `DELETE` | One transaction; blocks both S and X |
| **Intention (IS/IX)** | Automatic, on the table | Announces "I'm about to lock some rows" |

X only blocks **locking reads**; a plain `SELECT` still reads the row thanks to MVCC.

::::deep[Intention lock compatibility table]
An intention lock is like an "occupied" sign at the building entrance: `LOCK TABLES ... WRITE` checks the sign, not every door. MVCC: the database keeps old row versions so readers don't wait for writers. Intention locks let a whole-table lock detect a conflict without scanning every row.

| Held \ Requested | IS | IX | S (table) | X (table) |
| --- | --- | --- | --- | --- |
| IS | granted | granted | granted | blocked |
| IX | granted | granted | blocked | blocked |
| S (table) | granted | blocked | granted | blocked |
| X (table) | blocked | blocked | blocked | blocked |

Two intention locks never block each other: a thousand transactions can all hold IX on one table and still run in parallel; real conflicts happen at row level.
::::

### 2.2. By scope: from the instance down to a record

Scope ranges from the whole instance (backups), the table, AUTO-INC, down to rows. The four row lock kinds differ in whether they also lock the gap:

| Lock | Name in `data_locks` | Locks the gap? | Meaning |
| --- | --- | --- | --- |
| Record lock | `X,REC_NOT_GAP` | No | Exactly one index record |
| Gap lock | `X,GAP` | Yes | The gap **before** a record, blocking inserts |
| Next-key lock | `X` | Yes | The record plus the gap before it |
| Insert intention | `X,GAP,INSERT_INTENTION` | (waits on gaps) | Asks to insert; blocked by others' gap/next-key locks |

::::deep[AUTO-INC lock modes and the global lock for backups]
| Level | Example | When you meet it |
| --- | --- | --- |
| Global | `FLUSH TABLES WITH READ LOCK` | Backup tools need a consistent point; blocks every write on the instance |
| Table | `LOCK TABLES t READ/WRITE`, metadata locks (MDL), intention locks | MDL: `ALTER TABLE` waits for every transaction using the table |
| AUTO-INC | A special lock while handing out `AUTO_INCREMENT` values | Bulk inserts |
| Row | Record, gap, next-key, insert intention | Every `UPDATE`, `DELETE`, locking read, `INSERT` |

The **AUTO-INC lock** has improved a lot. The `innodb_autoinc_lock_mode` setting:

- `0` (traditional): a table-level lock until the end of the `INSERT`, so concurrent inserts queue.
- `1` (consecutive): simple inserts hold only a very short mutex; bulk inserts with an unknown row count (`INSERT ... SELECT`) still lock the table.
- `2` (interleaved): **the default since MySQL 8.0** (I checked on 8.4: the value is 2). No table lock; ids from concurrent bulk inserts may interleave. It's safe because the binlog defaults to `ROW` format.

In every mode, ids handed to an insert that rolled back are never reused, so gaps in the id sequence are normal.

:::til[MySQL 8 has `LOCK INSTANCE FOR BACKUP`, lighter than the global lock]{level=senior}
`FLUSH TABLES WITH READ LOCK` blocks **every** write on the instance. If a long query is running it has to wait, and new writes queue up behind it: the whole system stalls.

MySQL 8.0 added `LOCK INSTANCE FOR BACKUP`: it only blocks DDL and a few admin operations and lets DML keep running, enough for hot backups such as MySQL Enterprise Backup or Percona XtraBackup. With `mysqldump`, use `--single-transaction` to get a consistent snapshot through MVCC instead of locks.
:::
::::

## 3. Reading `performance_schema.data_locks`

**Key idea:** don't guess: open a transaction, run one statement, read `data_locks`, roll back.

```sql
SELECT index_name, lock_type, lock_mode, lock_status, lock_data
FROM performance_schema.data_locks
WHERE object_name = 'account_balance';
```

Test table on MySQL 8.4.11 (Docker): `account_balance(account_number PK, owner_id, balance, note)`, index `idx_owner(owner_id)`, 4 rows with `account_number` = 1, 2, 5, 9 (`owner_id` 10, 20, 20, 30); `note` has no index.

| Statement | REPEATABLE READ | READ COMMITTED |
| --- | --- | --- |
| `UPDATE ... WHERE account_number = 2` | `X,REC_NOT_GAP` on 2 | same as RR |
| `UPDATE ... WHERE account_number BETWEEN 2 AND 5` | `X,REC_NOT_GAP` on 2, `X` (next-key) on 5 | `X,REC_NOT_GAP` on 2 and 5 |
| `UPDATE ... WHERE owner_id = 20` (secondary index) | `idx_owner`: `X` on (20,2), (20,5), `X,GAP` on (30,9); `PRIMARY`: `REC_NOT_GAP` on 2, 5 | `REC_NOT_GAP` on (20,2), (20,5) and PK 2, 5 |
| `UPDATE ... WHERE note = 'c'` (no index) | `X` on **all 4 rows** + the `supremum pseudo-record` | only `REC_NOT_GAP` on 5 |
| `SELECT ... WHERE account_number = 4 FOR UPDATE` (doesn't exist) | `X,GAP` on 5 | no row locks at all |

Every case also has a `TABLE ... IX` row. At RR, InnoDB locks the **ranges** of the index it scanned to prevent phantoms; the less selective the index, the wider the range. RC makes no such promise, so it locks far less.

::::deep[Reading the table row by row]
- **Primary key equality**: one record lock at both levels. The cheapest case, and the "record lock" answer for the transfer problem.
- **A primary key range at RR**: the next-key lock on 5 covers the gap (2, 5). I tried it: `INSERT ... VALUES (4, ...)` in another session waited (`X,GAP,INSERT_INTENTION`, `WAITING` on record 5), while `VALUES (7, ...)` went straight through.
- **A non-unique secondary index at RR**: two sets of locks (secondary index and primary key), plus a gap lock blocking inserts with `owner_id` between 20 and 30.
- **No index at RR**: every scanned row is locked, i.e. the whole table, including the "supremum" (a pseudo-record marking the gap after the last row). RC releases rows that don't match the `WHERE` right away.
- Phantoms: rerunning a locking read in the same transaction must not show new rows. (Nichter advises not to dig too deep because "InnoDB is a black box".)
::::

:::pitfall[`FOR SHARE` is not enough for "read, check, then write"]{level=mid}
Both requests get S on A, both see enough money, both ask for X: deadlock, and InnoDB rolls one back (MySQL 8.4: error 1213). When you read to **decide a write**, use `FOR UPDATE` or put the condition into the `UPDATE`.
:::

::::deep[The outdated range-lock diagram and how to see who blocks whom]
S is compatible with S, so both get it; each waits for the other to release its S and InnoDB detects the deadlock. `FOR UPDATE` takes X from the start, so the second request waits.

:::pitfall[The range-lock diagram in many references no longer matches MySQL 8.4]{level=senior}
Many references (including the diagram in the book *Efficient MySQL Performance*) show `UPDATE ... WHERE account_number BETWEEN 2 AND 5` at RR also taking a **next-key lock on the record right after the range** (or on the supremum if there's none). That's the behaviour of older MySQL versions.

On MySQL 8.4 I measured: a record lock on 2, a next-key lock on 5, and **nothing** on 9. When you need to know exactly what a statement locks, run it on the version you actually use and read `data_locks`; don't trust a diagram.
:::

When there is real waiting, the `sys.innodb_lock_waits` view tells you who blocks whom, and even suggests the `KILL` statement:

```text
waiting_query: INSERT INTO account_balance VALUES (4,40,0,'x')
blocking_pid: 21
blocking_query: DO SLEEP(6)
wait_age: 00:00:01
sql_kill_blocking_connection: KILL 21
```

`blocking_query` is the statement the blocking connection is **running now**, not the one that took the lock (here the lock came from an earlier `UPDATE`). To find the statement that caused the lock, look at `performance_schema.events_statements_history` for that thread.
::::

## 4. Lock contention: low or high

**Key idea:** high contention caps throughput by lock hold time; adding servers doesn't help.

| 1,000 requests per second | Contention |
| --- | --- |
| Spread over a million accounts | **Low**: rarely touch the same row |
| All on the seats-left counter of a flight that just went on sale | **High**: queue for the lock |

Hold the hot row's lock for 5 ms and that row serves at most ~200 transactions per second. Monitor `SHOW GLOBAL STATUS LIKE 'Innodb_row_lock%'` (`Innodb_row_lock_waits`, `Innodb_row_lock_time_avg`) and `sys.innodb_lock_waits`. [Part 4](/en/posts/optimistic-va-pessimistic-locking) compares pessimistic, optimistic, conditional updates and a Redis lock on the booking exercise.

::::deep[Contention and choosing a locking strategy]
Contention is how much requests compete for the same resource. Its level decides between pessimistic and optimistic locking.
::::

## Exercises

### Exercise 1: Which lock solves the transfer problem

**Task:** for the transfer problem in section 1, (a) which lock type by operation is needed, (b) which kind of row lock.

::::deep[Solution to exercise 1]
(a) An exclusive lock, because the second request must wait for both the read-to-decide and the write. `FOR SHARE` isn't enough: both sides holding S and then both requesting X deadlock.

(b) A record lock: the condition is a primary key equality, so `data_locks` shows only `X,REC_NOT_GAP` on account A (the first row of the table in section 3). Better still, skip the read: `UPDATE account SET amount = amount - 30 WHERE id = 'A' AND amount >= 30` takes exactly that record lock in one statement.
::::

### Exercise 2: Predict, then verify the locks

**Task (my own addition):** before putting an `UPDATE` on a hot path, predict what it locks and verify it.

::::deep[Solution to exercise 2: a script that reads data_locks]
The process I used for the table in section 3: create a small table with the same kinds of indexes as production, open a transaction at the application's isolation level, run the statement, read `data_locks`, roll back. Turn it into a script that takes the statement as a parameter, so it can run in CI when a hot query changes:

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
::::

## Remember

- [ ] Read-check-write in an RR transaction still goes negative; fold the condition into the `UPDATE`.
- [ ] Reading to write: `FOR UPDATE`, not `FOR SHARE` (deadlock).
- [ ] Record, gap, next-key, insert intention locks and their names in `data_locks`.
- [ ] RR locks the scanned ranges; an unindexed column locks the whole table; RC locks less.
- [ ] Predict the locks, then verify with `data_locks` on the exact version.
- [ ] A hot row held for 5 ms: at most ~200 transactions per second.

## Useful phrases for interviews

- "Checking in a plain SELECT and then writing is a check-then-act race, even inside a transaction."
- "An equality match on the primary key takes a single record lock, which is the cheapest case."
- "At repeatable read, InnoDB locks the ranges it scanned, not just the matching rows, to prevent phantoms."
- "Intention locks live at table level and never conflict with each other."
- "Before shipping a hot query, I run it in a transaction and read performance_schema.data_locks."
- "Without an index, an UPDATE at repeatable read effectively locks the whole table."
- "One hot row caps throughput at roughly one over the lock hold time."
