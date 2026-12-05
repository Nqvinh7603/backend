---
title: "Databases: transactions, isolation levels and locking"
description: "Why correct code goes wrong under concurrency: ACID in InnoDB, isolation levels and anomalies (lost update, write skew), locks, gap locks, deadlocks, MVCC, SKIP LOCKED and retrying the right way."
date: 2026-11-17
area: database
level: senior
access: pro
kind: concept
series: backend-fundamentals
tags: [acid, isolation-level, mvcc, optimistic-locking, deadlock, skip-locked]
---

> **Databases** series: [1. Tables and basic SQL](/en/posts/database) · [2. ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by) · [3. Normalization](/en/posts/database-phan-2) · [4. Library exercise](/en/posts/database-bai-tap-thu-vien) · [5. Indexes and query performance](/en/posts/database-phan-3) · **6. Transactions and locking**

:::summary
```mermaid
flowchart LR
  R["Read into the app, compute, write back"] --> L["Lost update"]
  L --> U["Atomic UPDATE"]
  L --> P["FOR UPDATE"]
  L --> V["version column"]
```

- A **transaction** either fully succeeds or leaves no trace.
- MySQL's REPEATABLE READ does **not** stop lost updates or write skew; PostgreSQL RR raises an error so you retry.
- Fix lost updates with `SET x = x + ?`, a condition in `WHERE`, `FOR UPDATE`, or a `version` column.
- "Create it if missing" relies on a **unique constraint**, not on `SELECT ... FOR UPDATE`.
- Deadlocks are normal: lock in id order, retry the whole transaction from outside.

**Read on if:** you have seen a balance drift when two requests touched the same row.
:::

::::sheet
### Transactions and ACID
A **transaction** is a group of operations that all succeed or leave no trace, like a bank transfer: both accounts change or neither does. Here is how InnoDB keeps **ACID**.

```mermaid
flowchart TD
  S["START TRANSACTION"] --> U["2 UPDATEs: -500000, +500000"]
  U -- "on every write" --> K["Consistency: constraints, FKs, app logic"]
  U -- "others reading" --> I["Isolation: locks + MVCC"]
  U --> Q{"Error midway?"}
  Q -- "yes: ROLLBACK" --> A["Atomicity: undo log restores old values"]
  Q -- "no: COMMIT" --> D["Durability: fsync redo log (WAL)"]
```

### What the isolation level lets you see
The **isolation level** decides how much of other transactions' changes you see. But **lost updates** and **write skew** are what actually lose money, and every database handles them differently.

```mermaid
flowchart TD
  RU["READ UNCOMMITTED"] -- "no dirty reads" --> RC["READ COMMITTED: PostgreSQL default"]
  RC -- "rereads return the same value" --> RR["REPEATABLE READ: MySQL default"]
  RR -- "MySQL still lets through" --> L["lost update, write skew"]
  RR -- "Postgres raises an error" --> PL["lost update: retry"]
  RR -- "no phantoms" --> SZ["SERIALIZABLE"]
  SZ -- "Postgres SSI stops" --> W["write skew"]
```

### How a lost update happens
A wallet holds 100, T1 adds 10, T2 adds 50. Each side **reads into the app and writes back**, so the result is 110 instead of 160, even on MySQL RR.

```mermaid
sequenceDiagram
  participant T1
  participant DB as wallet.balance
  participant T2
  T1->>DB: SELECT balance → 100
  T2->>DB: SELECT balance → 100
  T2->>DB: UPDATE balance = 100 + 50
  T2->>DB: COMMIT → 150
  T1->>DB: UPDATE balance = 100 + 10
  T1->>DB: COMMIT → 110
  Note over DB: should be 160, T2's 50 is lost
```

### Four ways to fix a lost update
Let the database do the read-modify-write, lock the row when you read it (**pessimistic**), or check a version column (**optimistic**, good when conflicts are rare).

```sql
-- 1. Atomic: 100 + 10 + 50 = 160, nothing lost
UPDATE wallet SET balance = balance + 10 WHERE id = 1;
-- 2. Condition in WHERE: 0 rows = sold out
UPDATE product SET stock = stock - 1
 WHERE id = ? AND stock >= 1;
-- 3. Pessimistic: the other side waits for COMMIT
SELECT balance FROM wallet WHERE id = 1 FOR UPDATE;
-- 4. Optimistic: 0 rows = reread and try again
UPDATE wallet SET balance = ?, version = version + 1
 WHERE id = 1 AND version = ?;
```

### Write skew and how to stop it
Both sides read the same data but change **two different rows**, so nothing conflicts. Stop it with `FOR UPDATE` on the rows you read, or by locking one **representative** row (`shift`).

```mermaid
sequenceDiagram
  participant A as Doctor A
  participant DB as doctor_shift, shift 7
  participant B as Doctor B
  A->>DB: count on_call = TRUE → 2
  B->>DB: count on_call = TRUE → 2
  A->>DB: UPDATE A's row: on_call = FALSE
  B->>DB: UPDATE B's row: on_call = FALSE
  A->>DB: COMMIT
  B->>DB: COMMIT
  Note over DB: nobody waited, shift 7 has 0 on call
```

### Locks, deadlocks and retries
InnoDB locks every **index record** it scans. A **deadlock** is a wait cycle between two transactions; InnoDB rolls back one side's **whole transaction** (error 1213).

```mermaid
sequenceDiagram
  participant T1 as T1 (A pays B)
  participant DB as InnoDB
  participant T2 as T2 (B pays A)
  T1->>DB: lock account A
  T2->>DB: lock account B
  T1->>DB: wants lock B, waits for T2
  T2->>DB: wants lock A, waits for T1
  DB-->>T2: error 1213, whole transaction rolled back
  Note over DB: prevent: always lock the lowest id first
```

```java
for (int attempt = 1; ; attempt++) { // outside the tx
  try { // every attempt is a new transaction
    tx.executeWithoutResult(s -> doTransfer()); return;
  } catch (ConcurrencyFailureException e) { // 1213
    if (attempt == 3) throw e;
    sleep(random(20, 50L * attempt)); // backoff
  }
}
```

### Remember
- Undo log gives atomicity, redo log durability, locks + MVCC isolation.
- MySQL RR stops neither lost updates nor write skew.
- "Create it if it doesn't exist" must rely on a unique constraint.
- Retry the whole transaction, from outside, bounded, with backoff.
### Interview points
- Does MySQL RR prevent lost updates? → No; Postgres RR errors so you retry.
- Optimistic or pessimistic? → Rare conflicts: version column; frequent conflicts: `FOR UPDATE`.
- Why retry outside the transaction? → The deadlock already rolled back everything; start over.
### Common mistakes
- `FOR UPDATE` on a missing row, then `INSERT`: gap locks deadlock two requests.
- `UPDATE` on an unindexed column: locks every scanned row, nearly the whole table.
- Calling a `@Transactional` method from the same class: no proxy, no transaction.
::::

::::lab
**Task:** Write `POST /transfers` for MiniWallet (Phase 1, `wallet-service`, PostgreSQL), fire concurrent requests to watch lost updates happen, then fix it with a pessimistic and an optimistic lock.

**Write yourself:** `TransferService.transfer`, the concurrent test, the retry loop · **Agent may help with:** `pom.xml`, Flyway `V1`, entities, Testcontainers.

1. Write a `@Transactional` `transfer`: `findById` both accounts, set the new balances, save a `transfer` and two `ledger_entry` rows; no `@Version` yet.
2. Write a test: A and B hold 1000 each; 16 threads fire 100 requests A→B of 10; print balances, total, ledger.
3. Run it: all 100 requests return `201` but the total is not 2000 (differs per run).
4. Fix 1: read with `@Lock(PESSIMISTIC_WRITE)`, smaller id first; fire 100 more requests B→A: the total is exactly 2000.
5. Fix 2: drop `@Lock`, add `@Version`, put a 5-attempt retry loop outside the transaction using `TransactionTemplate`; return `409` when attempts run out.
6. Run again and print the retries and the `409`s: the total is still 2000.

### What you should see
```text
naive        http={201=100}  A=890.00 B=1130.00 total=2020.00  transfers=100 ledger: A-1000.00 B+1000.00
pessimistic  http={201=200}  A=1000.00 B=1000.00 total=2000.00  transfers=200 ledger: A+0.00 B+0.00
optimistic   http={201=171, 409=29}  A=1010.00 B=990.00 total=2000.00  transfers=171 ledger: A+10.00 B-10.00
             retries=316, gave up after 5 attempts (409)=29
```

### Break it
In the pessimistic version, lock the sender first and fire the 200 two-way requests again: PostgreSQL reports `deadlock detected`; I measured 12 requests with `201`, 188 with `409`, in 133 seconds.

### Questions the agent asks you
- Why does READ COMMITTED still lose updates?
- Why must the retry loop sit outside `@Transactional`?
- Optimistic gave up on 29 requests; when would you still choose it?
::::

## 1. The problem

A wallet holds 100. Two top-ups of 10 and 50 arrive at once; each reads the balance and writes it back. The result is **110 instead of 160** on a default MySQL 8.4, with no error at all.

## 2. Key idea

A **transaction** groups statements: all of them succeed or none do. The **isolation level** decides how much of other transactions' unfinished work you see. The default level does not save you from "read into the app, compute, write back".

### 2.1 Which anomalies get through the defaults?

| Anomaly | What it is | MySQL RR | PostgreSQL RC |
| --- | --- | --- | --- |
| **Dirty read** | reading uncommitted data | blocked | blocked |
| **Non-repeatable read** | re-reading a row gives a different value | blocked | gets through |
| **Phantom read** | re-reading returns new rows | blocked for plain reads | gets through |
| **Lost update** | a later write overwrites an earlier one | **gets through** | gets through (RR raises an error) |
| **Write skew** | two sides change two different rows and together break a rule | **gets through** | gets through (only SERIALIZABLE stops it) |

### 2.2 What fixes it?

| Fix | Use when | Don't use when |
| --- | --- | --- |
| `UPDATE ... SET x = x + ?` (atomic) | the DB can do the math | complex logic in the app |
| Condition in `WHERE` (`AND stock >= 1`) | decrementing stock, changing status | |
| `SELECT ... FOR UPDATE` (pessimistic) | conflicts are frequent | long transactions, HTTP calls inside |
| `version` column (optimistic) | conflicts are rare, spans several requests | many conflicts: constant retries |
| **Unique constraint** | "create if missing", idempotency | |

### 2.3 Where do locks cause incidents?

- InnoDB locks **every index record it scans**: an `UPDATE` on an unindexed column locks almost the whole table.
- RR adds **gap locks** (locks on the space between records). Two requests that `FOR UPDATE` a missing row and then both `INSERT` deadlock.
- **Deadlock**: InnoDB aborts one side's whole transaction (error 1213). Prevent it by locking in id order.
- A long-open transaction blocks **MVCC** from cleaning old versions: tables bloat, queries slow down.
- Several workers taking jobs: `FOR UPDATE SKIP LOCKED` skips rows already locked.

## 3. In Java

The retry goes **outside** the transaction, because a deadlock has already rolled back the whole transaction.

```java
// NO @Transactional on this method
public void transfer(long from, long to, BigDecimal amount) {
    for (int attempt = 1; ; attempt++) {
        try {
            tx.executeWithoutResult(s -> doTransfer(from, to, amount)); // a fresh transaction each time
            return;
        } catch (ConcurrencyFailureException e) { // deadlock 1213, serialization 40001, optimistic
            if (attempt == 3) throw e;
            sleepQuietly(ThreadLocalRandom.current().nextLong(20, 50L * attempt)); // random backoff
        }
    }
}
// doTransfer locks the smaller id first: 200 requests both ways, total=2000.00
```

JPA has `@Version` and `@Lock(PESSIMISTIC_WRITE)`. Other languages: the same retry loop, catching error 1213 or SQLState `40001`.

::::deep[Common `@Transactional` traps]
- Calling a `@Transactional` method from another method **in the same class**: it bypasses the proxy, so there is no transaction.
- Spring only rolls back on `RuntimeException`/`Error`; checked exceptions need `rollbackFor`.
- No HTTP calls or emails inside a transaction: they hold locks and connections longer, and get sent again on retry.
::::

::::deep[Write skew: two doctors asking for the same night off]
Shift 7 has two doctors on call, and the rule is "at least 1 on call". Each counts 2 and then updates **their own row**: nobody waits for anybody, and shift 7 ends up with 0. The fix is to force the conflict onto one row:

```sql
SELECT id FROM shift WHERE id = 7 FOR UPDATE;  -- lock one row that stands for the whole shift
-- then count and UPDATE doctor_shift
```

On PostgreSQL you can also run SERIALIZABLE and retry on serialization failures.
::::

## 4. Working with AI

**Hand to AI:** concurrent tests with Testcontainers, migrations that add indexes, `version`, unique constraints.

**Check in AI-written code:**

- [ ] No "read into the app, compute, write back" without `FOR UPDATE` or `version`.
- [ ] "Create if missing" has a unique constraint, not just `findBy...` then `save`.
- [ ] Several rows are locked in id order; the `WHERE` of `UPDATE`/`DELETE` has an index.
- [ ] The retry loop sits outside `@Transactional`, bounded and with backoff.

## 5. Exercises

### Exercise 1: Flash sale with negative stock

1,000 requests buy a product with 1 left. The AI's code reads `stock`, and `if (stock > 0)` subtracts 1. More than 1 gets sold. Fix it.

::::deep[Solution to Exercise 1]
Push the condition into one atomic `UPDATE`:

```sql
UPDATE product SET stock = stock - 1 WHERE id = :id AND stock >= 1;
-- 1st call: 1 row; 2nd call: 0 rows = sold out
```

The `UPDATE` takes an X lock on the row, so requests queue up on their own; no separate `FOR UPDATE` needed. Add `CHECK (stock >= 0)` as a last safety net.
::::

### Exercise 2: Pick one of two proposals

When A pays B and B pays A at the same time, the log shows error 1213. The AI proposes: (A) catch the error and rerun just the failed `UPDATE`; (B) lock both accounts in ascending id order and retry the whole transaction from outside. Pick one and explain.

::::deep[Solution to Exercise 2]
Pick **B**. (A) is wrong: the deadlock already rolled back the whole transaction, so rerunning one `UPDATE` runs it in a new autocommit transaction and leaves half-done data. Spring also marks the transaction rollback-only, so the final commit throws `UnexpectedRollbackException`.

```sql
SELECT id FROM account WHERE id = LEAST(:from_id, :to_id) FOR UPDATE;
SELECT id FROM account WHERE id = GREATEST(:from_id, :to_id) FOR UPDATE;
-- check the balance, then the two UPDATEs
```

Two opposite transfers both ask for the smaller id first, so one waits until the other is completely done.
::::

## Summary

- The isolation level only decides what you see of other people's work.
- MySQL RR does not stop lost updates or write skew.
- Fix lost updates with an atomic update, a condition in `WHERE`, `FOR UPDATE` or `version`.
- "Create if missing" relies on a unique constraint.
- Retry the whole transaction, from outside, bounded and with backoff.

Further reading: [Locks in InnoDB](/en/posts/innodb-lock-va-data-locks).

## Useful phrases for interviews

- "MySQL's REPEATABLE READ doesn't detect lost updates, so I'd use an atomic update or a version column."
- "To avoid deadlocks we always acquire locks in the same order and keep transactions short."
- "Atomicity comes from the undo log, and durability from the redo log, which is fsynced at commit."
- "Snapshot isolation stops non-repeatable reads, but write skew still needs SERIALIZABLE or explicit locks."
- "I'd push the check into the UPDATE's WHERE clause, so the database does the read-modify-write atomically."
- "For a job queue in the database, I'd claim rows with FOR UPDATE SKIP LOCKED so workers never wait on each other."
- "When InnoDB picks a deadlock victim it rolls back the whole transaction, so the retry has to wrap the entire transaction, not a single statement."
- "Optimistic locking works well when conflicts are rare, and the version can travel with the client between requests."
- "A long-running transaction keeps an old snapshot alive, so purge can't keep up and every query slows down."
