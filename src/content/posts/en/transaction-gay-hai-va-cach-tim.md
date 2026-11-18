---
title: "Harmful transactions: too large, long-running, stalled, abandoned"
description: "The four kinds of transaction that slow down or freeze a production database: symptoms, queries to find them on MySQL 8.4 and PostgreSQL 16 (tested), fixes in the code, the pool and the database, plus the details people get wrong about SET TRANSACTION and autocommit."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [long-running-transaction, idle-in-transaction, connection-leak, batch-update, lock-wait]
---

> **Transactions and locking in depth** series: [1. Transactions from the inside](/en/posts/transaction-ben-trong-mvcc-undo-log) · **2. Harmful transactions** · [3. Locks in InnoDB](/en/posts/innodb-lock-va-data-locks) · [4. Optimistic, pessimistic and the booking lab](/en/posts/optimistic-va-pessimistic-locking)

[Part 1](/en/posts/transaction-ben-trong-mvcc-undo-log) showed why a long-open transaction hurts: it holds locks, and it holds a snapshot that stops InnoDB from purging the undo log (history list length grows, reads slow down) or stops PostgreSQL from vacuuming dead tuples. This part is the practical side: **recognizing, finding and fixing** those transactions.

There are four kinds, each with its own cause and cure:

| Kind | What it looks like | Usual cause |
| --- | --- | --- |
| Too large | Changes too many rows | One `UPDATE`/`DELETE` over a whole table |
| Long-running | Too long from `BEGIN` to `COMMIT` | Slow statements, too many statements, lock waits |
| Stalled | Sits idle between statements | The app calls HTTP or does heavy work inside the transaction |
| Abandoned | The client is gone, the transaction is still open | Connection leaks, half-closed connections |

The queries in this post were tested on MySQL 8.4.11 and PostgreSQL 16.14 (Docker).

## 1. The four kinds of harmful transaction

### 1.1. Too large

**Symptom:** a single transaction changes hundreds of thousands or millions of rows: `UPDATE orders SET status = 'ARCHIVED' WHERE created_at < '2024-01-01'`. It locks a huge number of rows (plus gap locks at RR), produces a lot of undo and redo, makes replicas lag (the whole transaction is applied in one go on the replica), and takes a long time to roll back if it's cancelled.

**Find it:** `information_schema.innodb_trx` has `trx_rows_modified` and `trx_rows_locked`; `performance_schema.events_statements_history` tells you which statement. On PostgreSQL, use `pg_stat_activity` together with `pg_stat_user_tables.n_tup_upd`.

**Fix it:** the slides' first question is the right one: **why** does it need to touch that many rows? Usually not all of them need to be in one transaction. Split the work into batches by primary key, one short transaction per batch:

```sql
-- Loop from the application or a job until affected rows = 0
UPDATE orders
SET status = 'ARCHIVED'
WHERE created_at < '2024-01-01' AND status <> 'ARCHIVED'
ORDER BY id
LIMIT 5000;
```

`UPDATE ... ORDER BY ... LIMIT` is MySQL syntax; PostgreSQL doesn't have it, so write `WHERE id IN (SELECT id FROM orders WHERE ... ORDER BY id LIMIT 5000)`. A few thousand rows per batch, with a short pause between batches so replicas keep up. The post on [deleting old data safely](/en/posts/xoa-du-lieu-cu-an-toan) covers this pattern in detail for `DELETE`. The price: you lose atomicity for the whole operation, so each batch must be **safe to rerun** (the `status <> 'ARCHIVED'` condition takes care of that).

### 1.2. Long-running

**Symptom:** a transaction takes many seconds or minutes from start to commit. Causes: its statements are slow (missing indexes, large scans), or the application runs too many statements in one transaction (an N+1 loop inside `@Transactional`), or it's **waiting for a lock** held by another transaction.

**Find it:**

```sql
-- MySQL: the oldest open transactions and what they're doing
SELECT trx_mysql_thread_id, trx_state,
       TIMESTAMPDIFF(SECOND, trx_started, NOW()) AS age_s,
       trx_rows_locked, trx_rows_modified, trx_query
FROM information_schema.innodb_trx
ORDER BY trx_started
LIMIT 5;

-- Who is blocking whom (a sys schema view)
SELECT waiting_query, blocking_pid, blocking_query, wait_age
FROM sys.innodb_lock_waits;
```

**Fix it:** find the root cause first (the slides rightly hint that it's often a lock wait). Then: add indexes for the slow statements, move work that doesn't need to be atomic out of the transaction, cut the number of statements. At the application level, set limits: `@Transactional(timeout = 5)` in Spring, `innodb_lock_wait_timeout` (50 seconds by default, far too long for a web request), and `lock_timeout` plus `statement_timeout` on PostgreSQL.

### 1.3. Stalled

**Symptom:** every SQL statement is fast, but **between statements** the application does something else: calls a payment service over HTTP, renders a PDF, waits for a user. The database sees an open transaction running nothing (MySQL: `command = 'Sleep'` in the processlist; PostgreSQL: `state = 'idle in transaction'`). All locks and the read view are held the whole time.

```java
@Transactional
public void checkout(long orderId) {
    Order order = orders.findByIdForUpdate(orderId);   // locks the order row
    PaymentResult r = paymentClient.charge(order);     // 2-second HTTP call, lock still held
    order.markPaid(r.transactionId());
}
```

:::pitfall[An HTTP call inside `@Transactional` holds locks and a connection for the whole call]{level=mid}
In the `checkout` method above, the `orders` row is locked `FOR UPDATE` from before the payment gateway call until the commit. If the gateway takes 2 seconds, every other request touching that order waits 2 seconds; if it hangs for 30 seconds, a pooled connection is held for 30 seconds, the pool drains and the whole service stalls. The database only sees an "idle" transaction and has no idea who the application is waiting for. The fix is to split it: a short transaction that records a `PAYING` status, the gateway call outside any transaction, then a second short transaction that records the result (plus an idempotency key so retries are safe).
:::

**Fix it:** the slides' question, "do these statements need to be in one transaction?", usually has the answer no. Make external calls **before** or **after** the transaction, and keep the transaction wrapped tightly around the database reads and writes. When you need "write to the DB and publish an event" to happen together, use a transactional outbox (see [message brokers](/en/posts/message-broker-va-cach-chon)). The slides also suggest switching to READ COMMITTED to avoid gap locks: that reduces how many locks are held, but it doesn't cure the real disease, which is a transaction standing still.

PostgreSQL has an automatic safety net. I set `idle_in_transaction_session_timeout = '2s'`, ran `BEGIN` and one statement, then left the session idle for 4 seconds:

```text
FATAL:  terminating connection due to idle-in-transaction timeout
```

From PostgreSQL 17 there's also `transaction_timeout`, which caps the total duration of a transaction. MySQL has no equivalent setting for the "idle inside a transaction" state; `wait_timeout` (8 hours by default) only closes idle connections and is far too long to be a safety net.

### 1.4. Abandoned

**Symptom:** the client has disappeared but the transaction is still open. Two causes: a **connection leak** in the application (borrow a connection from the pool, open a transaction, hit an exception on a path that never closes it), and more rarely a half-closed connection (the client died but TCP hasn't told the server yet).

:::pitfall[A leaked connection can keep a transaction open for 8 hours]{level=senior}
Once code borrows a connection from the pool and never returns it, the pool stops managing it: no keepalive, no replacement at `maxLifetime`, no rollback. On the MySQL side that connection sits in `Sleep` and is only closed when it hits `wait_timeout`, which defaults to **8 hours**. If it has an open transaction, that transaction holds its locks and read view the whole time (HLL climbs steadily). PostgreSQL has no default limit like that unless you set `idle_in_transaction_session_timeout`. What actually solves it is HikariCP's `leakDetectionThreshold` (to see where the leak is) and fixing the code (to stop it); lowering `wait_timeout` for the app's user is only a safety net.
:::

**Find it:** the slides suggest "generate a report to find abandoned transactions". Here is the query I use on MySQL 8.4: open transactions whose connection is in `Sleep`, with the last statement they ran so you can trace the code:

```sql
SELECT t.trx_mysql_thread_id AS conn_id, p.user, p.host,
       p.time AS idle_s,
       TIMESTAMPDIFF(SECOND, t.trx_started, NOW()) AS trx_age_s,
       t.trx_rows_locked, t.trx_rows_modified,
       s.sql_text AS last_statement
FROM information_schema.innodb_trx t
JOIN information_schema.processlist p ON p.id = t.trx_mysql_thread_id
JOIN performance_schema.threads th ON th.processlist_id = t.trx_mysql_thread_id
LEFT JOIN performance_schema.events_statements_current s ON s.thread_id = th.thread_id
WHERE p.command = 'Sleep'
  AND TIMESTAMPDIFF(SECOND, t.trx_started, NOW()) > 10
ORDER BY t.trx_started;
```

The result of a test session that ran an `UPDATE` and then went quiet:

```text
conn_id | idle_s | trx_age_s | trx_rows_locked | last_statement
    336 |      3 |         3 |               1 | UPDATE account_balance SET balance=balance-1 WHERE account_number=1
```

**Fix it:** in the application. Always use try-with-resources or let Spring manage transactions; turn on HikariCP's `leakDetectionThreshold` (say 30 seconds) so it logs the stack trace of whoever borrowed a connection and didn't return it; lower `wait_timeout` for the application's user as a safety net. On PostgreSQL, add `idle_in_transaction_session_timeout`. The last resort is `KILL <conn_id>`, but remember InnoDB will roll back all of its changes, which can take time.

:::tradeoff[Where to put timeouts to stop harmful transactions]{level=senior}
There's no single knob; each layer catches a different kind of failure.

- **Application:** Spring's `@Transactional(timeout = ...)` marks the transaction as expired and aborts it at the next statement; cap the total request time with HTTP client timeouts. Cheap, but it can't catch leaked connections.
- **Pool:** HikariCP's `leakDetectionThreshold` catches connections borrowed for too long; it only logs, it doesn't abort.
- **Database:** `innodb_lock_wait_timeout` / `lock_timeout` limit lock waits; `statement_timeout` (PostgreSQL) or `max_execution_time` (MySQL, `SELECT` only) limit each statement; `idle_in_transaction_session_timeout` (PostgreSQL) cuts off idle transactions. Set them too low and legitimate batch jobs get killed, so set them per role/user: low for the web app's user, higher for the job's user.
- **Monitoring:** alert on the age of the oldest transaction and on HLL or dead tuple counts. It's the only layer that catches every kind, but it only warns, it doesn't stop anything.
:::

## 2. Details people get wrong

:::pitfall[`SET TRANSACTION ISOLATION LEVEL` without SESSION only applies to one transaction]{level=mid}
On MySQL, `SET TRANSACTION ISOLATION LEVEL READ COMMITTED` (no keyword) only changes the level for the **next transaction**; after that the session goes back to its default. `SET SESSION TRANSACTION ...` changes it for every later transaction in the session, and `SET GLOBAL ...` for **new** sessions. On PostgreSQL, `SET TRANSACTION` must run **inside** a transaction (or write `BEGIN ISOLATION LEVEL ...`); for the whole session use `SET SESSION CHARACTERISTICS AS TRANSACTION ISOLATION LEVEL ...`. With a connection pool, changing the level at session scope without changing it back "leaks" into later requests that reuse the connection; Spring's `@Transactional(isolation = ...)` sets it and restores the previous level when the transaction ends.
:::

- **Autocommit is on by default** in MySQL (and by default in JDBC): every statement is its own transaction. `START TRANSACTION`/`BEGIN` suspends it until `COMMIT`/`ROLLBACK`. On MySQL, DDL statements such as `ALTER TABLE` cause an **implicit commit** of the open transaction.
- **Transactions and locking solve two different problems.** Transactions handle atomicity and how a unit of work sees data (isolation); locks handle **ordering** when several units change the same thing. A transaction at RR can still sell stock below zero if it reads from the snapshot and writes back the value it read. Locking is covered in [part 3](/en/posts/innodb-lock-va-data-locks) and [part 4](/en/posts/optimistic-va-pessimistic-locking).

## Exercises

### Exercise 1: A report of abandoned transactions

**Task:** write a query that lists open transactions whose client is doing nothing, with enough information to trace the code.

**Solution:** the query in section 1.4 covers MySQL. The PostgreSQL version:

```sql
SELECT pid, usename, application_name, client_addr,
       now() - xact_start  AS trx_age,
       now() - state_change AS idle_for,
       left(query, 80)      AS last_statement
FROM pg_stat_activity
WHERE state IN ('idle in transaction', 'idle in transaction (aborted)')
  AND now() - state_change > interval '10 seconds'
ORDER BY xact_start;
```

Give each service its own `application_name` (the `ApplicationName` JDBC property on PostgreSQL, `connectionAttributes` on MySQL) and the report points straight at the leaking service. Run the query periodically and export the row count as a metric to alert on.

### Exercise 2: Breaking up a large transaction

**Task (my own addition):** an `orders` table with 20 million rows; every order before 2024 must become `ARCHIVED` without making replicas lag or locking the table.

**Solution:** a loop in the application, one short transaction per batch, walking the primary key so each batch locks only the rows it changes:

```java
long lastId = 0;
while (true) {
    long from = lastId;
    List<Long> ids = jdbc.queryForList(
        "SELECT id FROM orders WHERE id > ? AND created_at < '2024-01-01' AND status <> 'ARCHIVED' ORDER BY id LIMIT 5000",
        Long.class, from);
    if (ids.isEmpty()) break;
    tx.executeWithoutResult(s -> jdbc.update(
        "UPDATE orders SET status = 'ARCHIVED' WHERE id BETWEEN ? AND ? AND created_at < '2024-01-01' AND status <> 'ARCHIVED'",
        ids.getFirst(), ids.getLast()));
    lastId = ids.getLast();
    Thread.sleep(50);   // give replicas and other requests room
}
```

The condition is repeated in the `UPDATE` because rows may have changed between reading the ids and updating them. Batching by a contiguous id range (`BETWEEN`) gives each transaction a tight lock footprint. Watch replica lag and shrink the batch size automatically when it grows. (This snippet uses Spring's `JdbcTemplate`/`TransactionTemplate` and wasn't run; the same batching loop was run in the post on deleting old data.)

## Interview questions

### Junior

:::interview[What is autocommit, and why does it matter that it's on by default?]{level=junior}
With autocommit on, every statement is its own transaction and commits immediately. MySQL and JDBC enable it by default. To make several statements one unit you need `START TRANSACTION`/`BEGIN` (or `setAutoCommit(false)`, or `@Transactional`). Forgetting this leads people to believe two `UPDATE`s are atomic together when they aren't.
:::

:::interview[Can a transaction with only `SELECT` statements do any harm?]{level=junior}
Yes. At REPEATABLE READ it holds a snapshot; while it's open, InnoDB can't purge the undo log and PostgreSQL can't vacuum dead tuples newer than that snapshot. If it's `SELECT ... FOR UPDATE`, it also holds locks. So read-only transactions must be short too, and long reports belong on a replica.
:::

### Mid

:::interview[What is an "idle in transaction" session and why is it dangerous?]{level=mid}
It's a transaction that's open while the client sends nothing, usually because the application does other work between statements (an HTTP call) or leaked the connection. It still holds locks and a snapshot, so it blocks other writers and blocks VACUUM (PostgreSQL) or purge (InnoDB). Find it with `pg_stat_activity.state`, or `innodb_trx` plus a `Sleep` processlist entry; stop it with `idle_in_transaction_session_timeout` and by fixing the code.
:::

:::interview[How do you fix a million-row `UPDATE` that is making replicas lag?]{level=mid}
First ask whether a million rows really need to be atomic. Usually not, so batch by primary key (a few thousand rows per transaction), repeat the condition in each batch so it's safe to rerun, pause between batches and watch replica lag. The price is losing global atomicity, so the operation must be idempotent.
:::

:::interview[How far does `SET TRANSACTION ISOLATION LEVEL` reach?]{level=mid}
On MySQL, with no keyword it only affects the next transaction; `SESSION` affects the whole session; `GLOBAL` affects new sessions. On PostgreSQL it must be set inside the transaction (or via `BEGIN ISOLATION LEVEL ...`), and for the whole session you use `SET SESSION CHARACTERISTICS`. With a connection pool, a session-level change that isn't reverted affects later requests; Spring's `@Transactional(isolation = ...)` restores it automatically.
:::

### Senior

:::interview[A service occasionally slows the whole database down for a few minutes, then it recovers. What do you suspect and how do you check?]{level=senior}
I'd suspect a periodically long-open transaction (a report, a batch, or a request calling a slow API inside a transaction) holding locks or a snapshot. During the incident check `sys.innodb_lock_waits` (who blocks whom), `innodb_trx` (age, rows locked), and whether HLL on the dashboard shows a sawtooth at the same times; on PostgreSQL, `pg_stat_activity` and `pg_locks`. Fix it by shrinking transactions to the DB work, batching the batch jobs, setting per-user timeouts, and running long reports on a replica.
:::

:::interview[Why might killing a large transaction on MySQL not end the incident right away?]{level=senior}
InnoDB rolls back by applying every undo record in reverse, so a transaction that changed millions of rows over an hour can take about as long to roll back, and it keeps holding its locks meanwhile. Restarting the server doesn't help either: after startup InnoDB still has to finish rolling that transaction back. So the right approach is prevention: batching, capping transaction size, and thinking twice before killing (sometimes letting it finish is faster).
:::

:::interview[At which layers do you set timeouts to stop harmful transactions?]{level=senior}
Application: `@Transactional(timeout)` and HTTP client timeouts. Pool: HikariCP's `leakDetectionThreshold` to spot connections held too long. Database: `innodb_lock_wait_timeout`/`lock_timeout` for lock waits, `statement_timeout` or `max_execution_time` per statement, `idle_in_transaction_session_timeout` on PostgreSQL; set per user so the web app gets low limits and jobs higher ones. Monitoring: alerts on the oldest transaction's age and on HLL/dead tuples. Each layer catches a different failure; none is enough alone.
:::

## Useful phrases for interviews

- "There are four kinds of harmful transaction: too large, long-running, stalled and abandoned, and each has a different fix."
- "The first question for a huge update is whether it really needs to be atomic; usually I batch it by primary key."
- "I keep external calls out of the transaction, so locks are held only while we talk to the database."
- "An idle-in-transaction session still holds its locks and its snapshot, even though it isn't running anything."
- "Leaked connections are invisible to the pool, so I rely on leak detection and a report of abandoned transactions."
- "I set timeouts per database user: tight for the web application, looser for batch jobs."
- "Killing a big transaction on MySQL triggers an equally big rollback, so prevention beats cure."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
