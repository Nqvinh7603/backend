---
title: "Databases: transactions, isolation levels and locking"
description: "A wallet holds 100, top-ups of 10 and 50 arrive together, and the balance ends at 110 with no error anywhere. Why a transaction doesn't save you here, how MySQL and PostgreSQL differ, and how to fix lost updates, write skew and deadlocks."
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
A transaction makes sure its steps all succeed or are all undone, but it doesn't make others wait while you read and then write. For a balance or stock, let the database do the arithmetic in one `UPDATE`, or lock the row as you read it. "Create it if it's missing" has to rest on a unique constraint. After a deadlock, run the whole transaction again, from outside.
:::

::::sheet
### Transactions and ACID
A **transaction** is a group of operations that all succeed or are all undone, such as the two balance changes in a bank transfer. The diagram shows how InnoDB guarantees ACID.

```mermaid
flowchart TD
  S["START TRANSACTION"] --> U["2 UPDATEs: -500000, +500000"]
  U -- "on every write" --> K["Consistency: constraints, FKs, app logic"]
  U -- "others reading" --> I["Isolation: locks + MVCC"]
  U --> Q{"Error midway?"}
  Q -- "yes: ROLLBACK" --> A["Atomicity: undo log restores old values"]
  Q -- "no: COMMIT" --> D["Durability: fsync redo log (WAL)"]
```

### What isolation levels prevent in PostgreSQL and MySQL
The **isolation level** decides how much a transaction sees of other transactions' changes. Lost updates and write skew often corrupt balances, and every database handles them differently.

```mermaid
flowchart TD
  RU["READ UNCOMMITTED"] -- "no dirty reads" --> RC["READ COMMITTED: PostgreSQL default"]
  RC -- "rereads return the same value" --> RR["REPEATABLE READ: MySQL default"]
  RR -- "MySQL still lets through" --> L["lost update, write skew"]
  RR -- "Postgres raises an error" --> PL["lost update: retry"]
  RR -- "no phantoms" --> SZ["SERIALIZABLE"]
  SZ -- "Postgres SSI stops" --> W["write skew"]
```

### Lost update when two requests top up a wallet
A wallet holds 100, T1 adds 10, T2 adds 50. Both read the balance, compute in the app and write back, so it ends at 110 instead of 160. MySQL's REPEATABLE READ doesn't stop it.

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
Let the database do the arithmetic, lock the row when you read it (pessimistic), or check a version column when you write (optimistic, good when conflicts are rare).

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
**Write skew** happens when two transactions read the same data but change two different rows. Stop it with `FOR UPDATE` on the rows you read, or have both lock one shared row in `shift`.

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
InnoDB locks every index record it scans. A **deadlock** is two transactions waiting for each other's locks, and InnoDB rolls back one side's whole transaction (error 1213).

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
- The undo log gives atomicity, the redo log gives durability, locks and MVCC give isolation.
- MySQL's REPEATABLE READ stops neither lost updates nor write skew.
- "Create it if it doesn't exist" must rely on a unique constraint.
- Retry the whole transaction from outside, with a limit and backoff.
### Interview points
- Does REPEATABLE READ prevent lost updates? → Not on MySQL; PostgreSQL raises an error so you retry.
- Do you choose optimistic or pessimistic? → A version column for rare conflicts, `FOR UPDATE` for frequent ones.
- Why retry outside the transaction? → The deadlock rolled back the whole transaction, so you start over.
### Common mistakes
- On MySQL, `FOR UPDATE` on a missing row and then `INSERT` deadlocks two requests through gap locks.
- `UPDATE` by an unindexed column locks every scanned row, nearly the whole table.
- Calling a `@Transactional` method from the same class skips the proxy, so there is no transaction.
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

A customer's wallet holds 100. Two top-ups arrive at the same moment, A adds 10 and B adds 50.

```sql
-- A
START TRANSACTION;
SELECT balance FROM wallet WHERE id = 1;        -- 100
--                 B also reads 100, writes 150 and COMMITs
UPDATE wallet SET balance = 110 WHERE id = 1;   -- 100 + 10, computed in Java
COMMIT;                                         -- final balance: 110
```

It should be 160. B's 50 is gone, with no exception and nothing in the log. MySQL 8.4 with default settings does exactly this. It is called a lost update.

## Compare the default isolation levels of PostgreSQL and MySQL

A transaction guarantees that the statements inside it are all written, or none are. That held for both A and B, but a transaction doesn't make B wait for A to finish reading and writing. How much the two sides see of each other's work is decided by the isolation level, and every database picks its own default.

PostgreSQL defaults to READ COMMITTED, where each `SELECT` sees whatever has been committed by the time it runs. MySQL defaults to REPEATABLE READ: from its first read on, the transaction looks at a snapshot, and reading again gives the same old number. That sounds safer, yet when A writes 110 it still lands on top of B's 150. Under the same name, REPEATABLE READ, PostgreSQL raises an error so that A can run again. So when you switch databases, don't guess the behaviour from the name of the level.

Moving the whole system to SERIALIZABLE does stop it, at the price of more waiting on MySQL and more retries on PostgreSQL. Usually it is enough to fix the one place that is wrong.

## Fix lost updates with an atomic UPDATE or a row lock

The addition happens in Java, between the read and the write. Move it into one atomic statement, `UPDATE wallet SET balance = balance + 10 WHERE id = 1`, and the later statement waits for the earlier one, then adds to the new number. Stock works the same way: add `AND stock >= 1` to the `WHERE` and look at how many rows changed. I always try this first.

When you have to read the row, check a few conditions and only then decide, read it with `SELECT ... FOR UPDATE` so it stays yours until commit. Where two people rarely edit the same thing, use a `version` column. Both are measured side by side in [the 100-seat booking post](https://steelreed.com/en/posts/optimistic-va-pessimistic-locking/).

There is one case where locking can't help: the row doesn't exist yet. Two requests look up the same email, neither finds it, both create an account. Adding `FOR UPDATE` on MySQL makes it worse, because both get a lock on the empty space (a gap lock), then both `INSERT` and deadlock. This needs a unique constraint on the email, so the later one gets a duplicate error.

## Stop write skew with SELECT FOR UPDATE

Shift 7 has two doctors on call, and the rule is that at least one must stay. Both ask for the night off at the same moment. Each transaction counts 2, decides it's fine, and updates its own row. Nobody overwrote anybody, so a `version` check passes too, and shift 7 has no one left. This is called write skew.

The fix is to make both sides lock the same row before counting:

```sql
SELECT id FROM shift WHERE id = 7 FOR UPDATE;  -- lock one row that stands for the whole shift
-- then count and UPDATE doctor_shift
```

Put this statement first in the transaction. On MySQL, if a plain `SELECT` ran before it, the count that follows still looks at the old snapshot. PostgreSQL running at SERIALIZABLE detects write skew by itself and gives one side an error.

## Retry the whole transaction after a deadlock

Once you use locks, two transactions will sometimes wait for each other, which is called a deadlock. A pays B just as B pays A, each holds one account and asks for the other. InnoDB rolls back one side's whole transaction and reports error 1213. Always locking the smaller id first removes nearly all of these. The rest you retry, and you retry the whole transaction:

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

The loop is outside because the old transaction is already gone and there is nothing left in it to continue. And since the code may run again, don't send email or call an API inside `doTransfer`.

Two habits reduce deadlocks and lock waits. The column in an `UPDATE`'s `WHERE` should have an index, because InnoDB locks every record it scans, and without an index that is close to the whole table. And keep transactions short: a long one holds its locks for longer and stops the database from cleaning up old row versions, so tables grow and queries slowly get worse.

## Exercises

### Exercise 1: Flash sale sells more than the stock

One item is left and 1,000 requests want it. The code an AI wrote reads `stock`, and `if (stock > 0)` subtracts 1. More than one gets sold. How do you fix it?

::::deep[Solution to Exercise 1]
Move the condition into the `UPDATE`:

```sql
UPDATE product SET stock = stock - 1 WHERE id = :id AND stock >= 1;
-- 1st call: 1 row; 2nd call: 0 rows = sold out
```

The statement locks the row by itself, so requests already queue up and you don't need `FOR UPDATE`. Add `CHECK (stock >= 0)` to the table as well, so the database still refuses if some other code forgets the condition.
::::

### Exercise 2: Choose how to handle a deadlock in transfers

A pays B and B pays A at the same time, and the log shows error 1213. An AI offers two fixes: (A) catch the error and rerun just the failed `UPDATE`; (B) lock both accounts in ascending id order and retry the whole transaction from outside. Which one do you take, and why?

::::deep[Solution to Exercise 2]
Take B. By the time you see 1213, InnoDB has rolled back the whole transaction, including the debit that ran before it. Rerunning only the failed `UPDATE` puts it in a new transaction that holds just the second half: the receiver is credited and the sender is never charged. If the error passed through a Spring repository, the transaction is also marked rollback-only, and the commit throws `UnexpectedRollbackException`.

```sql
SELECT id FROM account WHERE id = LEAST(:from_id, :to_id) FOR UPDATE;
SELECT id FROM account WHERE id = GREATEST(:from_id, :to_id) FOR UPDATE;
-- check the balance, then the two UPDATEs
```

Two opposite transfers both ask for the smaller id first, so one waits until the other has completely finished.
::::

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
