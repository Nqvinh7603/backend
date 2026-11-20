---
title: "Databases: transactions, isolation levels and locking"
description: "Why correct code goes wrong under concurrency: ACID and how InnoDB implements it, isolation levels and anomalies (lost update, write skew), locks, gap locks, deadlocks, MVCC, SKIP LOCKED and retrying the right way."
date: 2026-11-17
area: database
level: senior
kind: concept
series: backend-fundamentals
tags: [acid, isolation-level, mvcc, optimistic-locking, deadlock, skip-locked]
---

> **Databases** series: [1. Tables and basic SQL](/en/posts/database) · [2. ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by) · [3. Normalization](/en/posts/database-phan-2) · [4. Library exercise](/en/posts/database-bai-tap-thu-vien) · [5. Indexes and query performance](/en/posts/database-phan-3) · **6. Transactions and locking**

Code that works with one user can still break when two requests touch the same row: it oversells stock, money vanishes when two wallet top-ups run at once, a job runs twice. After this post you'll know how to keep data correct (atomic updates, locks, versions, unique constraints) and how to retry properly; examples were run on MySQL 8.4 (InnoDB), with notes where PostgreSQL differs. Read [Indexes and query performance](/en/posts/database-phan-3) first: InnoDB locks **index records**, so you need indexes to see why a single `UPDATE` can lock a whole table.

:::summary
- ACID in InnoDB: the undo log gives atomicity, the redo log (WAL) gives durability, locks + MVCC give isolation.
- MySQL's REPEATABLE READ does **not** stop lost updates or write skew; PostgreSQL RR stops lost updates (errors so you retry), and only SERIALIZABLE (SSI) stops write skew.
- Fixing lost updates: `SET x = x + ?`, a condition in `WHERE`, `FOR UPDATE`, or a `version` column.
- InnoDB locks every index record it scans: an `UPDATE` without an index can lock the whole table, and RR gap locks cause puzzling deadlocks.
- "Create it if it doesn't exist" must rely on a **unique constraint**, not `SELECT ... FOR UPDATE`.
- #1 trap: retrying inside the transaction is pointless. A deadlock rolls back the **whole** transaction, so the retry loop goes outside, bounded and with backoff.

**Picture it:** a transaction is a bank transfer: both accounts change, or neither does. The isolation level decides how much of other people's half-finished work you get to see.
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

## 1. Transactions and ACID

**Key idea:** a transaction is a group of operations that either all succeed or none happen. InnoDB keeps the four ACID properties with the undo log, the redo log, locks and MVCC.

```sql
START TRANSACTION;
UPDATE account SET balance = balance - 500000 WHERE id = 1;
UPDATE account SET balance = balance + 500000 WHERE id = 2;
INSERT INTO transfer_log (from_id, to_id, amount) VALUES (1, 2, 500000);
COMMIT;   -- or ROLLBACK on error
```

| Property | Meaning | How InnoDB does it |
| --- | --- | --- |
| **Atomicity** | All or nothing | The **undo log** keeps old values for rollback |
| **Consistency** | Always from one valid state to another | Constraints, FKs, plus correct application logic |
| **Isolation** | Concurrent transactions don't see each other's half-done state (per isolation level) | Locks + MVCC |
| **Durability** | Committed data survives a crash | The **redo log** (WAL: write the log first, data pages later) is fsynced at commit |

:::tradeoff[`innodb_flush_log_at_trx_commit`: safety vs commit speed]{level=senior}
`1` (the default) fsyncs the redo log on every commit, the safest option. `2` or `0` is faster but can lose about a second of transactions if the OS or machine crashes. Postgres has `synchronous_commit` with the same idea.
:::

:::pitfall[`@Transactional` is ignored when called from a method in the same class]{level=mid}
- `@Transactional` works through a proxy. Calling a `@Transactional` method from another method **in the same class** (self-invocation) bypasses the proxy, so there is no transaction.
- By default Spring only rolls back on `RuntimeException`/`Error`; checked exceptions need `rollbackFor`.
- Don't make HTTP calls to other services inside a transaction: a long transaction holds locks and a pool connection.
:::

## 2. Isolation levels and anomalies

**Key idea:** the isolation level decides how much of other transactions' changes you can see. The SQL standard table only covers three read anomalies; lost update and write skew are what actually lose money, and each database handles them differently.

An anomaly is a wrong result that appears when two transactions interleave:

| Anomaly | Description |
| --- | --- |
| **Dirty read** | You read data another transaction **hasn't committed** (and then it rolls back). |
| **Non-repeatable read** | You read a row twice in one transaction and get two values because someone updated and committed in between. |
| **Phantom read** | You run the same condition twice and the second time a **new row** appears because someone inserted it. |
| **Lost update** | Both sides read, then write based on what they read; the later write overwrites the earlier one. |
| **Write skew** | Both sides read the same data, each writes a **different row**, and together they break a rule (two doctors go off call when "at least one must stay on call"). |

The four levels in the SQL standard:

| Level | Dirty read | Non-repeatable | Phantom |
| --- | --- | --- | --- |
| READ UNCOMMITTED | Possible | Possible | Possible |
| READ COMMITTED | No | Possible | Possible |
| REPEATABLE READ | No | No | Possible (per the standard) |
| SERIALIZABLE | No | No | No |

:::pitfall[InnoDB REPEATABLE READ doesn't prevent lost updates or write skew]{level=senior}
- **MySQL InnoDB defaults to REPEATABLE READ.** Plain reads (consistent reads) use a snapshot taken at the first read, so they see no phantoms. Locking reads (`FOR UPDATE`, `UPDATE`, `DELETE`) read the **latest version** and take **next-key locks** (the row plus the gap before it) to block phantom inserts. But RR **doesn't detect lost updates** and **doesn't prevent write skew**.
- **PostgreSQL defaults to READ COMMITTED.** Postgres RR is real snapshot isolation: if two transactions modify the same row, the second fails with `could not serialize access due to concurrent update` and must retry. SERIALIZABLE (SSI) also stops write skew.
- Oracle has neither READ UNCOMMITTED nor REPEATABLE READ.
:::

### Lost update: a real run

**Key idea:** reading a value into the application, computing, then writing it back loses updates, even on MySQL RR. Let the database do the read-modify-write, or lock, or check a version.

Run on MySQL 8.4 (RR): the wallet holds 100, T1 adds 10, T2 adds 50, each reads in the application and writes back.

```mermaid
sequenceDiagram
  participant T1
  participant DB as wallet.balance
  participant T2
  T1->>DB: SELECT balance (100)
  T2->>DB: SELECT balance (100)
  T2->>DB: UPDATE balance = 100 + 50
  T2->>DB: COMMIT (150)
  T1->>DB: UPDATE balance = 100 + 10
  T1->>DB: COMMIT (110, T2's 50 is lost)
```

The result is **110** instead of 160. Four fixes:

```sql
-- 1. Atomic update: let the database read-modify-write the latest version
UPDATE wallet SET balance = balance + 10 WHERE id = 1;

-- 2. Business condition: only decrement stock if there is some left
UPDATE product SET stock = stock - 1 WHERE id = ? AND stock >= 1;
-- affected rows = 0 means sold out

-- 3. Pessimistic locking: lock the row as you read it
START TRANSACTION;
SELECT balance FROM wallet WHERE id = 1 FOR UPDATE;
UPDATE wallet SET balance = ? WHERE id = 1;
COMMIT;

-- 4. Optimistic locking: a version column
UPDATE wallet SET balance = ?, version = version + 1
WHERE id = 1 AND version = ?;
-- affected rows = 0 means someone changed it first: re-read and retry
```

:::tradeoff[Optimistic vs pessimistic locking]{level=senior}
Optimistic: a `version` column (`UPDATE ... WHERE id = ? AND version = ?`). Pessimistic: `SELECT ... FOR UPDATE`. JPA/Hibernate has `@Version` (throws `OptimisticLockException`) and `@Lock(LockModeType.PESSIMISTIC_WRITE)`.

| | Optimistic | Pessimistic |
| --- | --- | --- |
| Fits | Rare conflicts, read-heavy | Frequent conflicts, expensive retries |
| Cost | Retry on conflict | Holds locks, lowers throughput, can deadlock |
| Survives across requests | Yes (the version goes to the client) | No (locks live only inside the transaction) |
:::

### Write skew: an example and how to stop it

**Key idea:** write skew slips through because the two sides modify different rows, so there's no conflict to detect. The fix is to turn the "hidden" conflict into a conflict on the same row.

Shift 7 has two doctors on call, and both press "take leave". Each transaction counts 2 people, allows it, then updates **its own row**. Both MySQL RR and Postgres RR let it through, and shift 7 has nobody left.

```sql
-- Option 1: lock exactly the rows you read to make the decision
START TRANSACTION;
SELECT doctor_id FROM doctor_shift
WHERE shift_id = 7 AND on_call = TRUE
FOR UPDATE;                         -- the second transaction waits here
-- the application counts: only allow leave if >= 2 are on call
UPDATE doctor_shift SET on_call = FALSE WHERE shift_id = 7 AND doctor_id = 42;
COMMIT;

-- Option 2: lock one row that stands for the whole group (materialize the conflict)
START TRANSACTION;
SELECT id FROM shift WHERE id = 7 FOR UPDATE;
-- ... read, check, write as above
COMMIT;
```

- Don't write `SELECT COUNT(*) ... FOR UPDATE`: MySQL accepts it, but PostgreSQL rejects `FOR UPDATE` with aggregate functions.
- Option 2 is needed when the rows to lock may **not exist yet** (e.g. "no two overlapping bookings"), because you can't lock a row that isn't there.
- On Postgres you can also run SERIALIZABLE and retry on serialization failures.

### Choosing an isolation level in practice

**Key idea:** many large MySQL shops move from RR to READ COMMITTED to cut gap locks and deadlocks. But neither level replaces atomic updates, explicit locks or versions.

::::deep[READ COMMITTED vs REPEATABLE READ on MySQL in detail]
:::tradeoff[READ COMMITTED vs REPEATABLE READ on MySQL]{level=senior}
- **REPEATABLE READ:** one snapshot for the whole transaction, so a report made of several `SELECT`s sees consistent data. The cost: locking reads use next-key/gap locks, so lock waits and deadlocks are likely when many transactions insert into the same range.
- **READ COMMITTED:** a fresh snapshot per statement, almost no gap locks, and InnoDB releases locks on scanned rows that don't match the `WHERE`. Fewer deadlocks, better write throughput. The cost: two reads in one transaction can differ, and the binlog must be `ROW` format (the default since MySQL 5.7.7).

Neither prevents lost updates or write skew. PostgreSQL already defaults to READ COMMITTED.
:::
::::

## 3. Locking and MVCC

**Key idea:** writes take locks; plain reads take no lock and read an older version instead (MVCC). Most incidents come from locking more than you think, holding locks too long, or retrying in the wrong place.

### 3.1. Lock types in InnoDB

**Key idea:** InnoDB locks index records, not abstract "rows"; under RR it also locks the gaps between records.

- **Shared (S)** and **Exclusive (X)** row locks: `SELECT ... FOR SHARE` takes S; `FOR UPDATE`, `UPDATE`, `DELETE` take X.
- A **gap lock** locks the gap between index records. A **next-key lock** = record lock + the gap before it. They exist under RR to stop phantoms, are almost unused under READ COMMITTED, and cause "mysterious" deadlocks when many transactions insert into the same range.
- **Metadata lock (MDL):** `ALTER TABLE` waits for every transaction using the table to finish. One forgotten uncommitted transaction + one `ALTER` = every later query queues up, a classic production incident.

:::pitfall[An `UPDATE` on an unindexed column can lock the whole table]{level=senior}
`UPDATE ... WHERE note = 'x'` on an unindexed column has to scan and **lock every row it scans** (under RR). One update missing an index can lock the whole table.
:::

To see exactly what each statement locks (record, gap, next-key, insert intention, intention locks, AUTO-INC) under RR and RC, [Locks in InnoDB](/en/posts/innodb-lock-va-data-locks) reads `performance_schema.data_locks` case by case on MySQL 8.4.

### 3.2. `SKIP LOCKED` and `NOWAIT`

**Key idea:** `FOR UPDATE SKIP LOCKED` lets many workers take work from one table without fighting over it or waiting on each other. `NOWAIT` fails immediately instead of waiting for a lock.

The "job queue in the database" pattern (MySQL 8+, Postgres 9.5+):

```sql
START TRANSACTION;
SELECT id FROM job
WHERE status = 'READY' AND run_at <= NOW()
ORDER BY run_at
LIMIT 10
FOR UPDATE SKIP LOCKED;     -- skip any row another worker has locked
UPDATE job SET status = 'RUNNING' WHERE id IN (...);
COMMIT;
```

The full version (a `locked_until` lease for workers that die mid-job, a sweeper that returns expired work to the queue, a partial index over waiting rows only) is in the "database as a queue" section of [Message brokers and how to choose one](/en/posts/message-broker-va-cach-chon).

::::deep[Job queue in the database or a message broker]
:::tradeoff[A job queue in the database (`SKIP LOCKED`) vs a message broker]{level=senior}
A `job` table + `SKIP LOCKED` handles tens to a few hundred jobs per second. Its big advantage: you create the job **in the same transaction** as the business data (placing an order and queuing its email commit or roll back together), with no extra infrastructure. The cost: every worker polls the database, the job table bloats without cleanup, and fanning one event out to many consumers is awkward.

A message broker (Kafka, RabbitMQ) fits high throughput, many independent consumers, or keeping an event stream. The cost: one more system to run, and you lose atomicity with the database. To write to the DB and publish an event safely you need a **transactional outbox**: write the event to an outbox table in the same transaction, and a separate process pushes it to the broker.
:::
::::

### 3.3. Deadlocks

**Key idea:** a deadlock is a wait cycle (T1 holds A and waits for B, T2 holds B and waits for A). InnoDB detects it and rolls one side back with error 1213; your job is to make it rare and retry when it happens.

Prevention:

1. **Lock in a consistent order**, e.g. a transfer always locks the account with the smaller id first.
2. Keep transactions **short**, no network calls inside.
3. Index the `WHERE` of `UPDATE`/`DELETE` so fewer rows get locked.
4. **Retry** a bounded number of times: deadlocks are normal in a concurrent system, not a bug you can fully eliminate. See the latest one with `SHOW ENGINE INNODB STATUS`.

[Airline booking: holding seats when many people book at once](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi) applies these ideas to a real problem: a deadlock from locking seats in the order the customer clicked (fixed with a fixed `ORDER BY`), the `SKIP LOCKED` trap that reports sold out while seats remain, and a conditional update for the seat counter with no prior lock.

### 3.4. MVCC: readers don't block writers

**Key idea:** MVCC (Multi-Version Concurrency Control) means the database keeps several versions of a row, so readers read the version that fits their snapshot instead of waiting for writers. The cost: old versions can only be cleaned up once no snapshot needs them.

- **InnoDB:** the newest version lives in the clustered index; older versions are rebuilt from the **undo log** through a pointer chain. Each consistent read has a **read view** (the list of running transactions) that picks the visible version. RC makes a new read view **per statement**, RR makes **one** for the whole transaction.
- **PostgreSQL:** every `UPDATE` writes a **new copy of the row** into the heap (the table's row storage), and the old one is marked with `xmax`. `VACUUM` cleans up old versions later.

:::pitfall[Long-running transactions bloat the undo log or dead tuples]{level=senior}
A long-running transaction keeps an old snapshot alive, so the undo log (MySQL, watch *history list length*) or dead tuples (Postgres) can't be cleaned up. Tables bloat and every query slows down. A batch job holding a transaction for 2 hours, or a console session that ran `BEGIN` and went to lunch, both cause it.
:::

MVCC internals (undo log, read view, purge, measured history list length) and the comparison with PostgreSQL are in [Transactions from the inside](/en/posts/transaction-ben-trong-mvcc-undo-log); how to find and fix transactions left open too long is in [Harmful transactions](/en/posts/transaction-gay-hai-va-cach-tim).

### 3.5. Check-then-insert and gap locks

**Key idea:** "create it if it doesn't exist" with `FOR UPDATE` doesn't stop duplicates, and under RR it deadlocks. Only a **unique constraint** stops them reliably.

```sql
START TRANSACTION;
SELECT * FROM wallet WHERE user_id = 42 FOR UPDATE;   -- no row yet
-- the application sees nothing, so it inserts
INSERT INTO wallet (user_id, balance) VALUES (42, 0);
COMMIT;
```

:::pitfall[`SELECT ... FOR UPDATE` on a missing row deadlocks when two requests insert at once]{level=senior}
Under RR, a `FOR UPDATE` that finds no row takes a **gap lock** on the range where the row would be. Gap locks from two transactions **don't conflict**, so both pass the check. Then each `INSERT` needs an *insert intention lock* on that same range and is blocked by the other's gap lock: a cycle, and InnoDB rolls one back with error 1213.

The right way: let the unique constraint do the check. `INSERT ... ON DUPLICATE KEY UPDATE` or `INSERT IGNORE` and check affected rows (MySQL), `INSERT ... ON CONFLICT DO NOTHING` (Postgres), or just insert and catch the duplicate-key error.
:::

Unique constraints are also the foundation of idempotency. [Idempotency part 1](/en/posts/idempotency-trong-he-thong-phan-tan) explains why a lock (even `FOR UPDATE` or a Redis lock) isn't idempotency: a lock stops concurrent runs, not a retry that arrives after the first run finished. It also measures that on PostgreSQL a second `INSERT ... ON CONFLICT DO NOTHING` **waits** for the transaction holding the same key to commit or roll back before returning.

### 3.6. Retrying the right way

**Key idea:** deadlocks, lock wait timeouts and serialization failures are normal, so the application must retry. But it must retry **the whole transaction**: each attempt is a new transaction.

```java
@Service
public class TransferService {
    private final TransactionTemplate tx;
    private final AccountRepository accounts;

    public TransferService(TransactionTemplate tx, AccountRepository accounts) {
        this.tx = tx;
        this.accounts = accounts;
    }

    // NO @Transactional here: each attempt must be a fresh transaction
    public void transfer(long from, long to, BigDecimal amount) {
        for (int attempt = 1; ; attempt++) {
            try {
                tx.executeWithoutResult(status -> doTransfer(from, to, amount));
                return;
            } catch (ConcurrencyFailureException e) {   // deadlock, lock timeout, serialization, optimistic
                if (attempt == 3) throw e;
                sleepQuietly(ThreadLocalRandom.current().nextLong(20, 50L * attempt));
            }
        }
    }

    private void doTransfer(long from, long to, BigDecimal amount) {
        // lock in ascending id order, see exercise 3
    }

    private static void sleepQuietly(long millis) {
        try { Thread.sleep(millis); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); }
    }
}
```

Spring translates MySQL deadlocks (1213) and Postgres serialization failures (SQLState `40001`) into subclasses of `ConcurrencyFailureException`, so catching the parent is enough. `@Retryable` (Spring Retry) works too, as long as it sits **outside** the transaction proxy.

:::pitfall[Retrying inside the same transaction after a deadlock is meaningless]{level=senior}
A deadlock victim (1213) has its **whole transaction rolled back**, not just the failed statement. Re-running that one `UPDATE` executes in a new autocommit transaction, losing every earlier change and leaving half-done data. In Spring the transaction is already marked rollback-only, so the final commit throws `UnexpectedRollbackException`.

Rule: the retry loop sits **outside** the transaction boundary, bounded, with randomized backoff. The work inside must be safe to re-run: don't send emails or call external APIs inside a transaction that may be retried.
:::

[Code review: two worked reviews](/en/posts/code-review-bat-dong-va-review-mau) points these mistakes out in a real PR: a Spring Boot booking flow that sends emails and publishes events inside the transaction.

### 3.7. Advisory locks: locking by name

**Key idea:** when the thing to lock is a "task" rather than a row (only one instance runs the 2 a.m. reconciliation job, only one request builds customer 42's report), the database has built-in advisory locks by name.

::::deep[Advisory locks in MySQL and PostgreSQL]
:::til[Databases have built-in advisory locks for locking by name, no table needed]{level=senior}
- MySQL: `GET_LOCK('report:42', 5)` (waits up to 5 seconds, returns 1 if acquired) and `RELEASE_LOCK('report:42')`. The lock belongs to the **session/connection**, not the transaction: commit doesn't release it. With a connection pool, forgetting `RELEASE_LOCK` keeps the lock alive until the connection closes.
- PostgreSQL: `pg_advisory_xact_lock(key)` releases automatically when the transaction ends, safer with pools; `pg_try_advisory_lock` tries without waiting.
- ShedLock uses the same idea (with a lock table) so a `@Scheduled` task runs on only one instance.
:::
::::

When the work to lock isn't inside a DB transaction (calling an external API, a job across many pods), people reach for a Redis lock. The "When you don't need a Redis lock" section of [Reviewing a Redis distributed lock](/en/posts/redis-distributed-lock-review) compares Redis locks with database mechanisms (conditional statements, optimistic locks, `FOR UPDATE`, advisory locks) and shows when Redis is really needed.

## Exercises

The course has no exercises for this part; these are my own.

### Exercise 1: A flash sale that never oversells

**Task:** 1,000 concurrent requests try to buy a product with 1 left. Current code: read `stock`, and `if (stock > 0)` run `UPDATE stock = stock - 1`. It sells more than 1. Fix it.

::::deep[Solution to exercise 1]
Drop the application-level check-then-act and push the condition into an atomic `UPDATE`:

```sql
UPDATE product SET stock = stock - 1 WHERE id = :id AND stock >= 1;
```

Tested: the first purchase gets affected rows = 1, the second gets 0. In Java, `int updated = repo.decrementStock(id)`; if `updated == 0`, return "sold out". The `UPDATE` takes an X lock on the row, so requests serialize right on that row with no separate `SELECT ... FOR UPDATE`. Add `CHECK (stock >= 0)` as a last safety net. At very large scale one "hot" row becomes a bottleneck; only then do you need Redis `DECR` or splitting stock into several rows (buckets).

The same conditional-update trick makes handlers idempotent: in the auto-cancel ride case study in [Redis: choosing data structures](/en/posts/redis-cau-truc-du-lieu-thuc-te), the cancel is `UPDATE ride SET status = 'CANCELLED' WHERE id = ? AND status = 'WAITING'`, so a duplicate worker, or one racing a driver who just accepted, simply gets 0 rows.
::::

### Exercise 2: A job queue with many workers

**Task:** 5 instances process the `job` table and sometimes a job runs twice. Fix it.

::::deep[Solution to exercise 2]
Each worker claims jobs with `SELECT ... FOR UPDATE SKIP LOCKED` and switches them to `RUNNING` in the same transaction (section 3.2). It needs an index on `(status, run_at)`. Add `locked_until`/a heartbeat so jobs from a worker that died mid-run get picked up again, and make handlers **idempotent**, because "exactly once" doesn't exist once crashes are involved.
::::

### Exercise 3: Money transfers without deadlocks

**Task:** an API transfers money between two accounts. When A pays B and B pays A at the same time, the logs occasionally show deadlock error 1213. Fix it so it doesn't deadlock and balances never go negative.

::::deep[Solution to exercise 3]
It deadlocks because request 1 locks A then waits for B, while request 2 locks B then waits for A. Always lock in **ascending id order**, whatever the direction:

```sql
START TRANSACTION;
SELECT id, balance FROM account WHERE id = LEAST(:from_id, :to_id)    FOR UPDATE;
SELECT id, balance FROM account WHERE id = GREATEST(:from_id, :to_id) FOR UPDATE;
-- the application checks :from_id's balance >= :amount, otherwise ROLLBACK
UPDATE account SET balance = balance - :amount WHERE id = :from_id;
UPDATE account SET balance = balance + :amount WHERE id = :to_id;
INSERT INTO transfer_log (from_id, to_id, amount) VALUES (:from_id, :to_id, :amount);
COMMIT;
```

- Two opposite-direction requests now both ask for the smaller id's lock first, so one waits until the other finishes: no cycle.
- Add `CHECK (balance >= 0)` as a safety net.
- Keep the retry loop from section 3.6, since deadlocks can still come from elsewhere (gap locks, secondary indexes).
- Reject `from_id = to_id` in the application. The client should send an idempotency key so a double click doesn't transfer twice.
::::

## Remember

- Explain why MySQL REPEATABLE READ still loses updates while PostgreSQL RR raises an error.
- List the four fixes for lost updates and know when to pick optimistic vs pessimistic.
- Explain write skew and the two ways to turn it into a conflict on one row.
- Know why `FOR UPDATE` on a missing row deadlocks, and what replaces it.
- Write a retry loop in the right place: outside the transaction, bounded, with backoff.

## Interview questions

### Junior

:::interview[What does ACID stand for?]{level=junior}
**The four transaction properties: Atomicity, Consistency, Isolation, Durability.**

Atomicity: all or nothing. Consistency: constraints always hold. Isolation: concurrent transactions don't see each other's half-done state (per the isolation level). Durability: committed data survives a crash, thanks to the redo log/WAL.
:::

:::interview[How do dirty reads, non-repeatable reads and phantom reads differ?]{level=junior}
**A dirty read sees uncommitted data; a non-repeatable read re-reads a row and gets a different value; a phantom read re-runs a condition and sees a new row.**

Non-repeatable reads come from another transaction updating and committing; phantoms come from another transaction inserting. READ COMMITTED stops the first, REPEATABLE READ also stops the second, SERIALIZABLE stops all three.
:::

### Mid

:::interview[Optimistic vs pessimistic locking: what's the difference and when do you use each?]{level=mid}
**Optimistic doesn't lock and checks a version on write; pessimistic locks the row on read with `SELECT ... FOR UPDATE`.**

Optimistic retries on conflict; it fits rare conflicts and state that spans several requests. Pessimistic fits frequent conflicts or expensive retries, but lowers throughput and can deadlock.
:::

:::interview[What is a deadlock and how do you prevent it?]{level=mid}
**Two or more transactions wait for each other's locks in a cycle; InnoDB detects it and rolls one back (error 1213).**

For example, T1 holds A and waits for B, T2 holds B and waits for A. Prevent it by locking in a consistent order, keeping transactions short, indexing the `WHERE` of `UPDATE`/`DELETE` so fewer rows are locked, and always having a bounded retry around the transaction, because deadlocks can't be eliminated entirely.
:::

:::interview[What is `FOR UPDATE SKIP LOCKED` for?]{level=mid}
**Letting many workers take work from one table without fighting over it or waiting on each other.**

Each worker locks a batch of ready rows and skips rows another worker already locked. Used for job queues in the database and handing out tickets/voucher codes from a pool. It needs an index on the filter and order, and handlers must be idempotent because a worker can die mid-job.
:::

:::interview[Does READ UNCOMMITTED really allow dirty reads on PostgreSQL and MySQL?]{level=mid}
**MySQL InnoDB does: other transactions see uncommitted data. PostgreSQL doesn't: it accepts the syntax but behaves exactly like READ COMMITTED. Oracle doesn't offer this level at all.**

The SQL standard only says which anomalies each level may allow; it doesn't force a database to allow them. SQL Server at READ UNCOMMITTED (`NOLOCK`) can even skip or double-read rows when a page splits mid-scan. Under MVCC, RU isn't meaningfully faster than RC either, so there's almost no reason to use it in a business system.
:::

### Senior

:::interview[Does MySQL's REPEATABLE READ prevent lost updates? How does PostgreSQL compare?]{level=senior}
**No, not when the application reads and writes back a precomputed value; PostgreSQL RR detects it and raises a serialization error.**

InnoDB lets the `UPDATE` overwrite the latest version without complaint. PostgreSQL RR sees the row was changed by another transaction after the snapshot and errors so the application retries. Database-neutral fixes: an atomic update (`SET x = x + ?`), a condition in the WHERE, `FOR UPDATE`, or an optimistic version.
:::

:::interview[What is write skew and which isolation level prevents it?]{level=senior}
**Two transactions read the same data, each changes a different row, and together they break a rule; only SERIALIZABLE (Postgres SSI) or explicit locking stops it.**

For example, two doctors both go off call when only two are on call. Snapshot isolation (MySQL RR, Postgres RR) doesn't stop it. Alternatives: `FOR UPDATE` on the relevant rows, locking one "representative" row, or turning the rule into a database constraint.
:::

:::interview[How does MVCC work in InnoDB, and why are long transactions dangerous?]{level=senior}
**Each row points to undo records holding old versions and a read view picks the visible one; a long transaction keeps an old read view, so purge can't clean the undo.**

Each row stores the id of the last transaction that changed it and a pointer into the undo log. A consistent read rebuilds the version from undo when needed. A long transaction makes history list length grow, and every read wades through longer version chains. It also holds locks and metadata locks, which can block `ALTER TABLE`.
:::

:::interview[An UPDATE causes wide locking and deadlocks. How do you investigate?]{level=senior}
**First check whether the `WHERE` uses an index, because InnoDB locks every index record it scans.**

Look at `SHOW ENGINE INNODB STATUS` (the LATEST DETECTED DEADLOCK section) and `performance_schema.data_locks` to see which locks are held and awaited. Fix: add the index, lock in a consistent order, shorten the transaction, consider READ COMMITTED to cut gap locks if the business allows it, and retry on deadlock.
:::

:::interview[Why must the retry loop sit outside the transaction?]{level=senior}
**Because a deadlock or serialization failure rolls back the whole transaction, so each attempt must be a new transaction.**

Spring also marks the transaction rollback-only; re-running one statement inside loses earlier changes or ends in `UnexpectedRollbackException`. Use `TransactionTemplate` in a loop, or `@Retryable` around the `@Transactional` proxy, bounded, with randomized backoff, and no external side effects inside the transaction.
:::

:::interview[Two requests both "create it if it doesn't exist". How do you avoid duplicates?]{level=senior}
**Put a unique constraint on the business key and let the database reject the duplicate; checking in the application always races.**

`SELECT ... FOR UPDATE` on a missing row doesn't help, and under RR it deadlocks, because both sides' gap locks don't conflict but block each other's inserts. Use `INSERT ... ON DUPLICATE KEY UPDATE`/`INSERT IGNORE` (MySQL) or `ON CONFLICT` (Postgres), or insert and catch the duplicate error to read back the existing row.
:::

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

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
