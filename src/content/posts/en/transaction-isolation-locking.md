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

A system that works perfectly with one user can still break when two requests touch the same row: it sells more stock than it has, money disappears when two wallet top-ups run at once, a job runs twice. This post is about what keeps data correct under concurrency: transactions and ACID, isolation levels and their anomalies, InnoDB's lock types, deadlocks, MVCC, and how to retry properly.

Read first: [Indexes and query performance](/en/posts/database-phan-3). InnoDB locks **index records**, so you need to understand indexes to see why a single `UPDATE` can lock a whole table.

Dialect: MySQL 8 with InnoDB; the examples were run on MySQL 8.4. Where PostgreSQL behaves differently in a way that matters, I say so.

## 1. Transactions and ACID

A **transaction** groups operations into one unit: either all of them succeed or none of them happen.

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
| **Consistency** | Moves from one valid state to another (constraints always hold) | Constraints, FKs, plus correct application logic |
| **Isolation** | Concurrent transactions don't see each other's half-finished state (to a degree set by the isolation level) | Locks + MVCC |
| **Durability** | Once committed, it survives a crash | The **redo log** (WAL) is written and fsynced at commit; data pages are flushed later |

:::tradeoff[`innodb_flush_log_at_trx_commit`: safety vs commit speed]{level=senior}
On durability: `innodb_flush_log_at_trx_commit = 1` (the default) fsyncs the redo log on every commit, which is the safest. Setting it to 2 or 0 is faster but can lose about a second of transactions if the OS or machine crashes. Postgres has `synchronous_commit` for the same trade-off.
:::

:::pitfall[`@Transactional` is ignored when called from a method in the same class]{level=mid}
On the Spring side: `@Transactional` opens the transaction through a proxy. Calling a `@Transactional` method from another method **in the same class** (self-invocation) bypasses the proxy, so there's no transaction. By default Spring only rolls back on `RuntimeException`/`Error`, not on checked exceptions unless you set `rollbackFor`. And don't make HTTP calls to other services inside a transaction: a long transaction holds locks and a pool connection the whole time.
:::

## 2. Isolation levels and anomalies

Running transactions concurrently can produce these anomalies:

| Anomaly | Description |
| --- | --- |
| **Dirty read** | Reading another transaction's **uncommitted** data (which it then rolls back). |
| **Non-repeatable read** | Reading the same row twice in one transaction and getting different values, because another transaction updated and committed in between. |
| **Phantom read** | Running the same condition twice and seeing **new rows** the second time (inserted by another transaction). |
| **Lost update** | Two transactions read, then write based on what they read; the later write silently overwrites the earlier one. |
| **Write skew** | Two transactions read the same data, each writes a **different row**, and together the results break a rule (e.g. "at least one doctor must be on call", and two doctors request leave at the same moment). |

The SQL standard defines four levels:

| Level | Dirty read | Non-repeatable | Phantom |
| --- | --- | --- | --- |
| READ UNCOMMITTED | Possible | Possible | Possible |
| READ COMMITTED | No | Possible | Possible |
| REPEATABLE READ | No | No | Possible (per the standard) |
| SERIALIZABLE | No | No | No |

Real databases differ from the standard in important ways, and senior interviews love to dig into this:

:::pitfall[InnoDB REPEATABLE READ doesn't prevent lost updates or write skew]{level=senior}
Real isolation levels differ from the SQL standard:

- **MySQL InnoDB defaults to REPEATABLE READ.** Plain reads (consistent reads) use a snapshot taken at the first read, so they don't see phantoms. Locking reads (`SELECT ... FOR UPDATE`, `UPDATE`, `DELETE`) read the **latest version** and use **next-key locks** (row lock + the gap before it) to block phantom inserts. But InnoDB's RR **doesn't detect lost updates** and **doesn't prevent write skew**.
- **PostgreSQL defaults to READ COMMITTED.** Its REPEATABLE READ is true snapshot isolation: if two transactions modify the same row, the second fails with `could not serialize access due to concurrent update` and has to retry, so lost updates are prevented. Postgres SERIALIZABLE (SSI) also prevents write skew.
- Oracle has neither READ UNCOMMITTED nor REPEATABLE READ.
:::

### Lost update: a real run

I ran this on MySQL 8.4 (default REPEATABLE READ): a wallet holds 100, T1 adds 10, T2 adds 50, and each **reads the value into the application and writes back the computed result**.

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
  T1->>DB: COMMIT (110, T2's +50 is lost)
```

The final balance is **110** instead of 160. Raising the isolation level to RR doesn't save you in MySQL. Four ways to fix it:

```sql
-- 1. Atomic update: let the database read-modify-write the latest version
UPDATE wallet SET balance = balance + 10 WHERE id = 1;

-- 2. With a business condition: decrement stock only if there's some left
UPDATE product SET stock = stock - 1 WHERE id = ? AND stock >= 1;
-- affected rows = 0 means sold out

-- 3. Pessimistic locking: lock the row when reading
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
When the application reads a value and writes it back (prone to lost updates), you can lock optimistically with a `version` column (`UPDATE ... WHERE id = ? AND version = ?`) or pessimistically with `SELECT ... FOR UPDATE`.

JPA/Hibernate gives you `@Version` for optimistic locking (throws `OptimisticLockException`) and `@Lock(LockModeType.PESSIMISTIC_WRITE)` for pessimistic locking.

| | Optimistic | Pessimistic |
| --- | --- | --- |
| Good for | Rare conflicts, read-heavy | Frequent conflicts, expensive retries |
| Cost | Retries on conflict | Holds locks, lowers throughput, can deadlock |
| Works across requests | Yes (send the version to the client) | No (locks only live inside a transaction) |
:::

### Write skew: an example and how to stop it

The rule: every shift must keep at least one doctor on call. Both doctors on shift 7 press "request leave" at the same moment. Each transaction counts two doctors on call, decides "fine, I can go", and then updates **its own row**. No row is modified by both sides, so MySQL RR and Postgres RR both let it through, and shift 7 ends up with nobody.

The fix is to turn the "hidden" conflict into a conflict on the same row:

```sql
-- Option 1: lock exactly the rows you read to make the decision
START TRANSACTION;
SELECT doctor_id FROM doctor_shift
WHERE shift_id = 7 AND on_call = TRUE
FOR UPDATE;                         -- the second transaction waits here
-- the application counts: only allow leave if >= 2 are on call
UPDATE doctor_shift SET on_call = FALSE WHERE shift_id = 7 AND doctor_id = 42;
COMMIT;

-- Option 2: lock one row that represents the whole group (materialize the conflict)
START TRANSACTION;
SELECT id FROM shift WHERE id = 7 FOR UPDATE;
-- ... read, check, write as above
COMMIT;
```

Don't write `SELECT COUNT(*) ... FOR UPDATE`: MySQL accepts it, but PostgreSQL rejects `FOR UPDATE` together with aggregate functions. Option 2 is useful when the rows you'd need to lock might **not exist yet** (e.g. "no two bookings may overlap"), because you can't lock a row that isn't there. On Postgres you can also run the transaction at SERIALIZABLE and retry on serialization failures.

### Choosing an isolation level in practice

:::tradeoff[READ COMMITTED vs REPEATABLE READ on MySQL]{level=senior}
MySQL InnoDB defaults to REPEATABLE READ. Many large systems switch to READ COMMITTED.

- **REPEATABLE READ:** one snapshot for the whole transaction, so a report made of several `SELECT`s sees consistent data. The cost: locking reads take next-key/gap locks, which means more lock waits and deadlocks when several transactions insert into the same range.
- **READ COMMITTED:** a fresh snapshot per statement, almost no gap locks, and InnoDB releases locks on rows it scanned but that didn't match the `WHERE`. Fewer deadlocks and better write throughput. The cost: two reads in the same transaction can see different data, and the binlog must use `ROW` format (the default since MySQL 5.7.7).

Neither one prevents lost updates or write skew. Picking RC or RR is no substitute for atomic updates, explicit locks or a version column. PostgreSQL already defaults to READ COMMITTED.
:::

## 3. Locking and MVCC

### 3.1. Lock types in InnoDB

- **Shared (S)** and **exclusive (X)** row locks. `SELECT ... FOR SHARE` takes S; `FOR UPDATE`/`UPDATE`/`DELETE` take X.

:::pitfall[An `UPDATE` on an unindexed column can lock the whole table]{level=senior}
InnoDB locks **index records**, not abstract "rows". `UPDATE ... WHERE note = 'x'` on an unindexed column has to scan and **lock every row it scans** (under RR). A single UPDATE missing an index can lock the whole table.
:::

- A **gap lock** locks the space between index records; a **next-key lock** = record lock + the gap before it. They exist under RR to prevent phantoms, and they're the source of "mysterious" deadlocks when several transactions insert into the same range. Under READ COMMITTED, InnoDB uses almost no gap locks.
- **Metadata locks (MDL):** `ALTER TABLE` has to wait for every transaction using the table to finish. One forgotten uncommitted transaction plus one `ALTER` and every subsequent query queues up behind it. A classic production incident.

To see exactly what each statement locks (record, gap, next-key, insert intention, intention locks, AUTO-INC) at RR and RC, the post on [locks in InnoDB](/en/posts/innodb-lock-va-data-locks) reads `performance_schema.data_locks` for each case on MySQL 8.4.

### 3.2. `SKIP LOCKED` and `NOWAIT`

The "job queue in the database" pattern (MySQL 8+, Postgres 9.5+):

```sql
START TRANSACTION;
SELECT id FROM job
WHERE status = 'READY' AND run_at <= NOW()
ORDER BY run_at
LIMIT 10
FOR UPDATE SKIP LOCKED;     -- skip rows another worker already locked
UPDATE job SET status = 'RUNNING' WHERE id IN (...);
COMMIT;
```

Several workers run in parallel without grabbing the same job and without waiting on each other. `NOWAIT` raises an error immediately instead of waiting for the lock.

The full version of this job-queue pattern, with a `locked_until` lease for workers that die mid-job, a sweeper that returns expired jobs to the queue and a partial index over the waiting rows only, is in the "database as a queue" section of [Message brokers and how to choose one](/en/posts/message-broker-va-cach-chon).

:::tradeoff[A job queue in the database (`SKIP LOCKED`) vs a message broker]{level=senior}
A `job` table with `FOR UPDATE SKIP LOCKED` handles tens to a few hundred jobs per second and has one big advantage: you create the job **in the same transaction** as the business data (placing an order and queuing its confirmation email commit or roll back together), with no extra infrastructure. The costs: every worker polls the database, the job table bloats unless you clean it, and fanning one event out to many consumers is awkward.

A message broker (Kafka, RabbitMQ) fits high throughput, many independent consumers, or keeping an event stream around. The costs: one more system to operate, and you lose atomicity with the database; to write to the DB and publish an event safely you need a **transactional outbox** (write the event to an outbox table in the same transaction, and a separate process forwards it to the broker).
:::

### 3.3. Deadlocks

T1 locks A then waits for B; T2 locks B then waits for A. InnoDB detects the cycle and rolls one back (error 1213) so the other can continue. Prevention:

1. **Lock in a consistent order**, e.g. a transfer always locks the account with the smaller id first.
2. Keep transactions **short**; no network calls inside them.
3. Index the `WHERE` columns of your `UPDATE`/`DELETE` statements so they lock fewer rows.
4. **Retry** a bounded number of times on deadlock. Deadlocks are a normal part of concurrent systems, not a bug you can eliminate completely. Inspect the latest one with `SHOW ENGINE INNODB STATUS`.

[Airline booking: holding seats when many people book at once](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi) applies these ideas to a real problem: a live demo of the deadlock you get by locking seats in the order the customer clicked them (fixed with a stable `ORDER BY`), the `SKIP LOCKED` trap that reports "sold out" while seats are still free, and a conditional update for the seat counter that needs no up-front lock.

### 3.4. MVCC: readers don't block writers

**MVCC** (Multi-Version Concurrency Control): instead of making readers wait for writers, the database keeps **multiple versions** of a row, and each transaction reads the version that matches its snapshot.

- **InnoDB:** the newest version lives in the clustered index; older versions are reconstructed from the **undo log** via a chain of pointers. Each consistent read has a **read view** (the list of active transactions) that decides which version is visible. RC creates a new read view for **every statement**; RR creates **one** for the whole transaction.
- **PostgreSQL:** every `UPDATE` writes a **new copy of the row** into the heap and marks the old one with `xmax`. `VACUUM` cleans up the old versions later.

:::pitfall[Long-running transactions bloat the undo log or dead tuples]{level=senior}
With MVCC, the production consequence is: **long-running transactions are the enemy**. They hold an old snapshot, so the undo log (MySQL, watch the *history list length*) or dead tuples (Postgres) can't be purged. Tables bloat and every query gets slower. A batch job holding a transaction open for two hours, or a console session that ran `BEGIN` before lunch, can both cause this.
:::

MVCC's internals (undo log, read views, purge, measured history list length) and the comparison with PostgreSQL are in [Transactions from the inside](/en/posts/transaction-ben-trong-mvcc-undo-log); how to find and fix transactions left open too long is in [Harmful transactions](/en/posts/transaction-gay-hai-va-cach-tim).

### 3.5. Check-then-insert and gap locks

A very common pattern: "create it if it doesn't exist", with a `FOR UPDATE` added "to be safe".

```sql
START TRANSACTION;
SELECT * FROM wallet WHERE user_id = 42 FOR UPDATE;   -- no row yet
-- the application sees nothing, so it inserts
INSERT INTO wallet (user_id, balance) VALUES (42, 0);
COMMIT;
```

:::pitfall[`SELECT ... FOR UPDATE` on a missing row deadlocks when two requests insert at once]{level=senior}
Under REPEATABLE READ, a `SELECT ... FOR UPDATE` that finds nothing takes a **gap lock** on the range where the row would be. Gap locks from two transactions **don't conflict with each other**, so both pass the check. Then each `INSERT` needs an *insert intention lock* on that same gap, which the other side's gap lock blocks: a cycle, and InnoDB rolls one back with error 1213.

The right way is to let a **unique constraint** do the check: `INSERT ... ON DUPLICATE KEY UPDATE`, or `INSERT IGNORE` and look at the affected rows (MySQL); `INSERT ... ON CONFLICT DO NOTHING` (Postgres). Or just insert and catch the duplicate-key error. Without a unique constraint there is no reliable way to prevent duplicates.
:::

Unique constraints are also the foundation of idempotency. [Idempotency part 1](/en/posts/idempotency-trong-he-thong-phan-tan) explains why a lock (`FOR UPDATE` or a Redis lock alike) is not idempotency: a lock stops two runs at the same time, not a retry that arrives after the first run has finished. It also measures how a unique index makes others wait: in PostgreSQL, a second `INSERT ... ON CONFLICT DO NOTHING` **waits** for the transaction holding the same key to commit or roll back before it returns.

### 3.6. Retrying the right way

Deadlocks, lock wait timeouts and (on Postgres) serialization failures are a normal part of a concurrent system. The application has to retry, but it has to retry **the whole transaction**:

```java
@Service
public class TransferService {
    private final TransactionTemplate tx;
    private final AccountRepository accounts;

    public TransferService(TransactionTemplate tx, AccountRepository accounts) {
        this.tx = tx;
        this.accounts = accounts;
    }

    // NO @Transactional here: every attempt must be a fresh transaction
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

Spring translates MySQL's deadlock error (1213) and Postgres serialization failures (SQLState `40001`) into subclasses of `ConcurrencyFailureException`, so catching that one parent is enough. Spring Retry (`@Retryable`) does the same job, as long as it sits **outside** the transactional proxy.

:::pitfall[Retrying inside the same transaction after a deadlock is meaningless]{level=senior}
When InnoDB picks your transaction as the deadlock victim (error 1213), it **rolls back the whole transaction**, not just the failing statement. Catching the exception and re-running only that `UPDATE` executes it in a new implicit (autocommit) transaction, with all earlier changes gone: half-applied data. With Spring, the transaction is already marked rollback-only, so the final commit throws `UnexpectedRollbackException`.

The rule: the retry loop lives **outside** the transaction boundary (`TransactionTemplate` inside the loop, or `@Retryable` wrapping the `@Transactional` method), with a bounded number of attempts and randomized backoff. The work inside must be safe to re-run, so don't send emails or call external APIs inside a transaction that may be retried.
:::

To see these mistakes called out in a real PR, [Code review: two worked reviews](/en/posts/code-review-bat-dong-va-review-mau) reviews the booking flow of a Spring Boot project, including sending email and publishing events inside the transaction.

### 3.7. Advisory locks: locking by name

Sometimes what you need to lock isn't a row but a "task": only one instance may run the 2 a.m. reconciliation job, or only one request may build customer 42's report at a time.

:::til[Databases have built-in advisory locks for locking by name, no table needed]{level=senior}
MySQL has `GET_LOCK('report:42', 5)` (waits up to 5 seconds, returns 1 on success) and `RELEASE_LOCK('report:42')`. The lock belongs to the **session/connection**, not the transaction: commit doesn't release it, and with a connection pool a forgotten `RELEASE_LOCK` keeps the lock alive until that connection closes. PostgreSQL has `pg_advisory_xact_lock(key)`, released automatically at the end of the transaction (safer with a pool), and `pg_try_advisory_lock` to try without waiting. Libraries like ShedLock use the same idea (with a lock table) so a `@Scheduled` job runs on only one instance.
:::

When the work you need to lock is not inside a database transaction (calling an external API, a job running on several pods), people reach for a Redis lock. The "when you don't need a Redis lock" section of [Reviewing a Redis distributed lock](/en/posts/redis-distributed-lock-review) compares a Redis lock with the database's own tools (conditional updates, optimistic locking, `FOR UPDATE`, advisory locks) and shows when Redis is actually needed.

## Exercises

The course has no exercises for this part. These are my own, to practise the ideas above.

### Exercise 1: A flash sale that never oversells

**Task:** 1,000 concurrent requests try to buy a product with 1 unit left. The current code reads `stock`, and `if (stock > 0)` runs `UPDATE stock = stock - 1`. More than one unit gets sold. Fix it.

**Solution:** drop the application-level check-then-act and push the condition into an atomic `UPDATE`:

```sql
UPDATE product SET stock = stock - 1 WHERE id = :id AND stock >= 1;
```

I ran it: the first purchase reports 1 affected row, the second reports 0. In Java, `int updated = repo.decrementStock(id)`; if `updated == 0`, return "sold out". The `UPDATE` takes an X lock on the row, so requests are serialized right there, with no separate `SELECT ... FOR UPDATE` needed. Add `CHECK (stock >= 0)` as a final safety net. At very large scale a single hot row becomes the bottleneck; only then reach for Redis `DECR` or split stock across several rows (buckets).

The same conditional-update trick makes a handler idempotent: in the ride auto-cancel case study in [Redis: choosing data structures](/en/posts/redis-cau-truc-du-lieu-thuc-te), the cancel is `UPDATE ride SET status = 'CANCELLED' WHERE id = ? AND status = 'WAITING'`, so a duplicate worker, or one racing a driver who just accepted the ride, gets 0 affected rows.

### Exercise 2: A job queue with many workers

**Task:** 5 instances process the `job` table and sometimes a job runs twice. Fix it.

**Solution:** each worker claims jobs with `SELECT ... FOR UPDATE SKIP LOCKED` and switches them to `RUNNING` in the same transaction (section 3.2). It needs an index on `(status, run_at)`. Add `locked_until`/a heartbeat so jobs from a worker that died mid-run get picked up again, and make handlers **idempotent**, because "exactly once" doesn't exist once crashes are involved.

### Exercise 3: Money transfers without deadlocks

**Task:** an API transfers money between two accounts. When A pays B and B pays A at the same time, the logs occasionally show deadlock error 1213. Fix it so it doesn't deadlock and balances never go negative.

**Solution:** the deadlock happens because request 1 locks A then waits for B, while request 2 locks B then waits for A. Always lock in **ascending id order**, whatever the direction of the transfer:

```sql
START TRANSACTION;
SELECT id, balance FROM account WHERE id = LEAST(:from_id, :to_id)    FOR UPDATE;
SELECT id, balance FROM account WHERE id = GREATEST(:from_id, :to_id) FOR UPDATE;
-- the application checks that :from_id's balance >= :amount, otherwise ROLLBACK
UPDATE account SET balance = balance - :amount WHERE id = :from_id;
UPDATE account SET balance = balance + :amount WHERE id = :to_id;
INSERT INTO transfer_log (from_id, to_id, amount) VALUES (:from_id, :to_id, :amount);
COMMIT;
```

Two opposite transfers now both ask for the lower id first, so one simply waits for the other to finish and there's no cycle. Add `CHECK (balance >= 0)` as a safety net. Keep the retry loop from section 3.6, because deadlocks can still come from elsewhere (gap locks, secondary indexes). Reject `from_id = to_id` up front in the application. On the API side, the client should send an idempotency key so a double click doesn't transfer twice.

## Interview questions

### Junior

:::interview[What does ACID stand for?]{level=junior}
Atomicity (all or nothing), Consistency (constraints always hold), Isolation (concurrent transactions don't see each other's partial state, to the degree set by the isolation level), Durability (committed data survives a crash, thanks to the redo log/WAL).
:::

:::interview[How do dirty reads, non-repeatable reads and phantom reads differ?]{level=junior}
Dirty read: seeing another transaction's **uncommitted** data. Non-repeatable read: re-reading **the same row** in one transaction and getting a different value because another transaction updated and committed it. Phantom read: re-running **the same condition** and seeing new rows that another transaction inserted. READ COMMITTED prevents the first, REPEATABLE READ adds the second, SERIALIZABLE prevents all three.
:::

### Mid

:::interview[Optimistic vs pessimistic locking: what's the difference and when do you use each?]{level=mid}
Optimistic: no locks; check a version column on write and retry on conflict. Good when conflicts are rare and you need it to span several requests. Pessimistic: `SELECT ... FOR UPDATE` locks the row for the transaction. Good when conflicts are frequent or retries are expensive, but it lowers throughput and can deadlock.
:::

:::interview[What is a deadlock and how do you prevent it?]{level=mid}
Two (or more) transactions wait on each other's locks in a cycle: T1 holds A and waits for B, T2 holds B and waits for A. InnoDB detects the cycle and rolls one back (error 1213). Prevention: lock in a consistent order, keep transactions short, index the `WHERE` of `UPDATE`/`DELETE` so fewer rows are locked, and always have a bounded retry around the transaction, since you can't eliminate deadlocks entirely.
:::

:::interview[What is `FOR UPDATE SKIP LOCKED` for?]{level=mid}
Letting many workers take work from one table without fighting over it or waiting on each other: each worker locks a batch of ready rows and skips any row another worker already holds. Use it for a job queue in the database, or handing out tickets/vouchers from a pre-generated pool. It needs an index on the filter and sort columns, and handlers must be idempotent because a worker can die halfway.
:::

### Senior

:::interview[Does MySQL's REPEATABLE READ prevent lost updates? How does PostgreSQL compare?]{level=senior}
No, not when the application reads a value and writes back a computed one. InnoDB lets the `UPDATE` overwrite the latest version without complaint. PostgreSQL's REPEATABLE READ detects that the row changed after its snapshot and throws a serialization error so the application can retry. Database-agnostic fixes: an atomic update (`SET x = x + ?`), a condition in WHERE, `FOR UPDATE`, or an optimistic version column.
:::

:::interview[What is write skew and which isolation level prevents it?]{level=senior}
Two transactions read the same data that satisfies a rule, each modifies a different row, and together they break the rule (two doctors both going off call when only two are on). Snapshot isolation (MySQL RR, Postgres RR) doesn't stop it. You need SERIALIZABLE (Postgres SSI), explicit locks on the data you read (`FOR UPDATE` on the relevant rows, or locking a single "representative" row), or turning the rule into a database constraint.
:::

:::interview[How does MVCC work in InnoDB, and why are long transactions dangerous?]{level=senior}
Each row stores the id of the last transaction that changed it and a pointer to the undo log holding older versions. A consistent read uses its read view to pick the visible version, rebuilding it from undo if necessary. A long transaction keeps an old read view alive, so purge can't clean up the undo log (the history list length grows) and every read has to walk longer version chains, slowing everything down. It also holds locks and metadata locks that can block `ALTER TABLE`.
:::

:::interview[An UPDATE causes wide locking and deadlocks. How do you investigate?]{level=senior}
Check whether its `WHERE` uses an index, because InnoDB locks every index record it scans, so a full scan locks the whole table. Look at `SHOW ENGINE INNODB STATUS` (LATEST DETECTED DEADLOCK) and `performance_schema.data_locks` to see which locks are held and awaited. Fixes: add the index, lock in a consistent order, shorten transactions, consider READ COMMITTED to reduce gap locking if the business allows it, and retry on deadlock.
:::

:::interview[Why must the retry loop sit outside the transaction?]{level=senior}
On a deadlock or serialization failure the database rolls back **the whole transaction**, and Spring marks the transaction rollback-only. Re-running a single statement inside it either loses the earlier changes or ends in `UnexpectedRollbackException`. A correct retry opens a new transaction per attempt: `TransactionTemplate` inside a loop, or `@Retryable` around the `@Transactional` proxy, with a bounded number of attempts, randomized backoff, and no external side effects inside the transaction.
:::

:::interview[Two requests both "create it if it doesn't exist". How do you avoid duplicates?]{level=senior}
Checking in the application and then inserting is always racy. Adding `SELECT ... FOR UPDATE` on a missing row doesn't help either; under RR it even deadlocks, because the two gap locks don't conflict with each other but each blocks the other's insert. The right way: a unique constraint on the business key, then `INSERT ... ON DUPLICATE KEY UPDATE`/`INSERT IGNORE` (MySQL) or `ON CONFLICT` (Postgres), or insert and catch the duplicate-key error and read the existing row.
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
