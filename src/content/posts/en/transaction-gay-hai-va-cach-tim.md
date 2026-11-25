---
title: "Harmful transactions: too large, long-running, stalled, abandoned"
description: "The four kinds of transaction that slow down or freeze a production database: symptoms, queries to find them on MySQL 8.4 and PostgreSQL 16, fixes in the code, the pool and the database, plus the details people get wrong about SET TRANSACTION and autocommit."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [long-running-transaction, idle-in-transaction, connection-leak, batch-update, lock-wait]
---

> **Transactions and locking in depth** series: [1. Transactions from the inside](/en/posts/transaction-ben-trong-mvcc-undo-log) · **2. Harmful transactions** · [3. Locks in InnoDB](/en/posts/innodb-lock-va-data-locks) · [4. Optimistic, pessimistic and the booking lab](/en/posts/optimistic-va-pessimistic-locking)

[Part 1](/en/posts/transaction-ben-trong-mvcc-undo-log) showed that a long-open transaction holds locks and a snapshot: InnoDB can't purge the undo log (history list length grows) and PostgreSQL can't vacuum dead tuples. This part is the practical side: **recognizing, finding and fixing** those transactions, and where to put timeouts.

:::summary
- Four kinds: **too large**, **long-running**, **stalled**, **abandoned** (the client is gone, the transaction is still open).
- Too large: batch by primary key, each batch short and safe to rerun.
- No HTTP calls inside `@Transactional`: locks and the connection are held for the whole call.
- Find them: MySQL `innodb_trx` + a `Sleep` processlist entry; PostgreSQL `state = 'idle in transaction'`.
- Each timeout layer catches one kind of failure; set them per user so batch jobs survive.
- #1 trap: a leaked connection keeps a transaction open for 8 hours (MySQL's `wait_timeout`), invisible to the pool.

**Picture it:** a transaction is holding the key to a meeting room: a long meeting, stepping out for a call or forgetting to return the key all leave others waiting at the door.
:::

**At a glance:**

```mermaid
flowchart LR
  A["Harmful transactions"] --> B["Too large"]
  A --> C["Long-running"]
  A --> D["Idle mid-way"]
  A --> E["Abandoned"]
  B --> B2["Batch by primary key"]
  C --> C2["Root cause: index, N+1, lock"]
  D --> D2["Move HTTP outside"]
  E --> E2["Fix connection leak"]
  B2 & C2 & D2 & E2 --> F["innodb_trx, pg_stat_activity"]
  F --> G["Timeouts per layer, per user"]
```

::::sheet
### Why transactions do harm
A long-open transaction holds **locks** and a **snapshot**: other writers wait, InnoDB can't purge undo logs, PostgreSQL can't VACUUM dead tuples.

| Kind | What it looks like |
| --- | --- |
| Large | Changes too many rows |
| Long-running | BEGIN to COMMIT takes too long |
| Stalled | Sits idle between statements |
| Abandoned | Client gone, transaction still open |

### Large transactions: batch them
One whole-table `UPDATE` locks a huge number of rows, causes **replica lag** and a slow rollback. Batch by primary key; each batch must be **safe to rerun**.

```sql
-- repeat until affected rows = 0
UPDATE orders SET status = 'ARCHIVED'
WHERE created_at < '2024-01-01'
  AND status <> 'ARCHIVED'
ORDER BY id
LIMIT 5000;
```

### Long-running and stalled
Long-running usually means a missing index, N+1 or **lock waits**. Stalled: every SQL statement is fast, but in between the app **makes an HTTP call** and the locks stay held.

```mermaid
flowchart TD
  A["Tx 1: write PAYING, commit"] --> B["Call the gateway, outside tx"]
  B --> C["Tx 2: write the result"]
  C --> D["Idempotency key for safe retries"]
```

### Abandoned: connection leaks
Borrow a connection, open a transaction, hit an exception without closing: the pool loses track, MySQL closes it only after **wait_timeout**, **8 hours** by default.

- Find (MySQL): `innodb_trx` joined to processlist `command = 'Sleep'`
- Find (PostgreSQL): `state = 'idle in transaction'`
- Locate the leak: HikariCP `leakDetectionThreshold`
- Fix: try-with-resources, or let Spring manage it

### Timeouts at four layers
There is no single knob; each layer catches one kind of failure. Set them **per user**: low for the web app, higher for batch jobs.

| Layer | Tool |
| --- | --- |
| Application | `@Transactional(timeout = 5)` |
| Pool | `leakDetectionThreshold` (logs only) |
| Database | `lock_timeout`, `idle_in_transaction_session_timeout` |
| Monitoring | Oldest transaction age, HLL |

### Remember
- A `SELECT`-only transaction still holds a snapshot, blocking purge and VACUUM.
- `innodb_lock_wait_timeout` defaults to 50 s, too long for web.
- Killing a big transaction: InnoDB must roll back, locks stay held.
- `SET TRANSACTION` without `SESSION` affects only the next transaction.
### Interview points
- Why is "idle in transaction" dangerous? → Runs nothing yet holds locks and a snapshot.
- Fix a million-row `UPDATE`? → Batch by primary key, each batch idempotent.
- Where do timeouts go? → Four layers: app, pool, database, monitoring.
### Common mistakes
- HTTP calls inside `@Transactional`: the gateway hangs 30 s, the pool drains.
- One low database timeout for every user, killing legitimate batch jobs.
- Assuming two `UPDATE`s are atomic while autocommit is on.
::::

## 1. The four kinds of harmful transaction

**Key idea:** each kind has its own cause and cure, so name it correctly before fixing it.

| Kind | What it looks like | Usual cause |
| --- | --- | --- |
| Too large | Changes too many rows | One `UPDATE`/`DELETE` over a whole table |
| Long-running | Too long from `BEGIN` to `COMMIT` | Slow statements, too many statements, lock waits |
| Stalled | Sits idle between statements | HTTP calls or heavy work inside the transaction |
| Abandoned | The client is gone, the transaction is still open | Connection leaks, half-closed connections |

The queries in this post were tested on MySQL 8.4.11 and PostgreSQL 16.14 (Docker).

### 1.1. Too large

**Key idea:** millions of changed rows mean many locks, lagging replicas and slow rollbacks; it can almost always be batched.

For example `UPDATE orders SET status = 'ARCHIVED' WHERE created_at < '2024-01-01'`: it locks a huge number of rows (plus gap locks at RR) and produces lots of undo and redo; replicas apply the whole transaction in one go, so they lag. Ask first: **why** must it be one transaction? Usually it needn't. Batch by primary key:

```sql
-- Loop from the application or a job until affected rows = 0
UPDATE orders
SET status = 'ARCHIVED'
WHERE created_at < '2024-01-01' AND status <> 'ARCHIVED'
ORDER BY id
LIMIT 5000;
```

The price: you lose atomicity for the whole operation, so each batch must be **safe to rerun** (`status <> 'ARCHIVED'` takes care of that).

::::deep[Finding large transactions and batching on PostgreSQL]
- Gap locks lock the gaps between rows too.
- Find it: `information_schema.innodb_trx` has `trx_rows_modified` and `trx_rows_locked`; `performance_schema.events_statements_history` tells you which statement. On PostgreSQL: `pg_stat_activity` together with `pg_stat_user_tables.n_tup_upd`.
- `UPDATE ... ORDER BY ... LIMIT` is MySQL syntax. On PostgreSQL write `WHERE id IN (SELECT id FROM orders WHERE ... ORDER BY id LIMIT 5000)`.
- A few thousand rows per batch, with a short pause between batches so replicas keep up. The post on [deleting old data safely](/en/posts/xoa-du-lieu-cu-an-toan) covers this pattern in detail for `DELETE`.
::::

### 1.2. Long-running

**Key idea:** caused by slow statements (missing indexes), too many statements (N+1 inside `@Transactional`) or **lock waits**; find the root cause first, then set limits.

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

Fix: add indexes, move work that needn't be atomic outside, cut the number of statements. Limits: `@Transactional(timeout = 5)`, `innodb_lock_wait_timeout` (50 seconds by default, far too long for the web), `lock_timeout` and `statement_timeout` on PostgreSQL.

### 1.3. Stalled

**Key idea:** every statement is fast, but **between statements** the app does something else while locks and the read view stay held.

The app calls HTTP, renders a PDF, waits for a user. The database sees an open transaction running nothing: MySQL `command = 'Sleep'`, PostgreSQL `state = 'idle in transaction'`.

```java
@Transactional
public void checkout(long orderId) {
    Order order = orders.findByIdForUpdate(orderId);   // locks the order row
    PaymentResult r = paymentClient.charge(order);     // 2-second HTTP call, lock still held
    order.markPaid(r.transactionId());
}
```

:::pitfall[An HTTP call inside `@Transactional` holds locks and a connection for the whole call]{level=mid}
If the gateway hangs for 30 seconds, a connection is held for 30 seconds, the pool drains and the whole service stalls; the database only sees an "idle" transaction.

Fix: a short transaction records `PAYING`, the gateway call runs outside, a second short transaction records the result (plus an idempotency key so retries are safe).
:::

| Cure | Note |
| --- | --- |
| External calls **before** or **after** the transaction | The transaction wraps only the DB reads and writes |
| Transactional outbox ([message brokers](/en/posts/message-broker-va-cach-chon)) | When "write to the DB and publish an event" must happen together |
| `idle_in_transaction_session_timeout` (PostgreSQL) | Safety net: cuts off idle transactions automatically |

::::deep[Safety nets on PostgreSQL and MySQL, and a test result]
- The `orders` row is locked `FOR UPDATE` from before the gateway call until the commit; if the gateway takes 2 seconds, every request touching that order waits 2 seconds.
- A common suggestion is switching to READ COMMITTED to avoid gap locks: that reduces how many locks are held, but doesn't cure the real disease, a transaction standing still.
- From PostgreSQL 17 there's also `transaction_timeout`, which caps the total duration. MySQL has no equivalent; `wait_timeout` (8 hours by default) only closes idle connections and is far too long to be a safety net.
- Test on PostgreSQL 16: I set `idle_in_transaction_session_timeout = '2s'`, ran `BEGIN` and one statement, then left the session idle for 4 seconds:

```text
FATAL:  terminating connection due to idle-in-transaction timeout
```
::::

### 1.4. Abandoned

**Key idea:** the client is gone but the transaction is still open, usually from a connection leak; fix it in the app, database timeouts are only a safety net.

A **connection leak**: borrow a connection, open a transaction, hit an exception on a path that never closes it. More rarely, a half-closed connection: the client died but TCP hasn't told the server yet.

:::pitfall[A leaked connection can keep a transaction open for 8 hours]{level=senior}
The pool stops managing a leaked connection; MySQL leaves it in `Sleep` until `wait_timeout` (**8 hours** by default), holding locks and the read view all that time.

The real fix: HikariCP's `leakDetectionThreshold` (to see the leak) and fixing the code; lowering `wait_timeout` for the app's user is only a safety net.
:::

Fix: use try-with-resources or let Spring manage transactions; turn on `leakDetectionThreshold` (say 30 seconds) so HikariCP logs the stack trace of whoever borrowed without returning. `KILL <conn_id>` is the last resort, because InnoDB must roll back all its changes.

| Timeout layer | Catches | Limit |
| --- | --- | --- |
| Application | Expired transactions, requests | Can't catch leaks |
| Pool | Connections borrowed too long | Only logs |
| Database | Lock waits, slow statements, idle transactions | Too low kills batch jobs: set per user |
| Monitoring | Every kind | Only warns, doesn't stop |

::::deep[Connection leaks: what the pool doesn't do, and the report query on MySQL 8.4]
- A leaked connection gets no keepalive, no replacement at `maxLifetime`, no rollback; HLL climbs steadily. PostgreSQL has no default limit like that unless you set `idle_in_transaction_session_timeout`.
- Report: list open transactions whose connection is in `Sleep`, with the last statement they ran so you can trace the code.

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
::::

::::deep[Timeouts at each layer: the exact settings and setting them per user]
:::tradeoff[Where to put timeouts to stop harmful transactions]{level=senior}
There's no single knob; each layer catches a different kind of failure.

- **Application:** Spring's `@Transactional(timeout = ...)` aborts an expired transaction at its next statement; HTTP client timeouts cap the total request time. Cheap, but it can't catch leaked connections.
- **Pool:** HikariCP's `leakDetectionThreshold` catches connections borrowed for too long; it only logs, it doesn't abort. The pool's other settings (`maxLifetime`, `keepaliveTime`, `connectionTimeout`) are in [Connection pooling and HikariCP](/en/posts/connection-pool-hikaricp).
- **Database:** `innodb_lock_wait_timeout` / `lock_timeout` for lock waits; `statement_timeout` (PostgreSQL) or `max_execution_time` (MySQL, `SELECT` only) per statement; `idle_in_transaction_session_timeout` (PostgreSQL) cuts off idle transactions. Set them too low and legitimate batch jobs get killed, so set them per role/user: low for the web app, higher for jobs.
- **Monitoring:** alert on the age of the oldest transaction and on HLL or dead tuple counts. It catches every kind, but it only warns, it doesn't stop anything.
:::
::::

## 2. Details people get wrong

**Key idea:** `SET TRANSACTION` without `SESSION` applies to one transaction only, autocommit is on by default, and transactions don't replace locks.

- **Autocommit is on by default** in MySQL and JDBC: every statement is its own transaction. `START TRANSACTION`/`BEGIN` suspends it until `COMMIT`/`ROLLBACK`; DDL such as `ALTER TABLE` causes an **implicit commit**.
- **Transactions handle atomicity and isolation, locks handle ordering.** At RR you can still sell stock below zero if you read from the snapshot and write back the value you read; see [part 3](/en/posts/innodb-lock-va-data-locks) and [part 4](/en/posts/optimistic-va-pessimistic-locking).

::::deep[How far SET TRANSACTION reaches on MySQL, PostgreSQL and with a connection pool]
:::pitfall[`SET TRANSACTION ISOLATION LEVEL` without SESSION only applies to one transaction]{level=mid}
- **MySQL:** `SET TRANSACTION ISOLATION LEVEL READ COMMITTED` (no keyword) only changes the **next transaction**. `SET SESSION TRANSACTION ...` changes every later transaction in the session; `SET GLOBAL ...` changes **new** sessions.
- **PostgreSQL:** `SET TRANSACTION` must run **inside** a transaction (or write `BEGIN ISOLATION LEVEL ...`). For the whole session use `SET SESSION CHARACTERISTICS AS TRANSACTION ISOLATION LEVEL ...`.
- **Connection pool:** a session-level change that isn't reverted "leaks" into later requests that reuse the connection. Spring's `@Transactional(isolation = ...)` sets it and restores the previous level when the transaction ends.
:::

Transactions handle atomicity and how a unit of work sees data (isolation); locks handle **ordering** when several units change the same thing. The implicit commit on DDL is MySQL behavior.
::::

## Exercises

### Exercise 1: A report of abandoned transactions

**Task:** write a query that lists open transactions whose client is doing nothing, with enough information to trace the code.

::::deep[Solution to Exercise 1: the PostgreSQL version and pointing at the leaking service]
The query in section 1.4 covers MySQL. The PostgreSQL version:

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
::::

### Exercise 2: Breaking up a large transaction

**Task (my own addition):** an `orders` table with 20 million rows; every order before 2024 must become `ARCHIVED` without making replicas lag or locking the table.

::::deep[Solution to Exercise 2: a batching loop over the primary key]
A loop in the application, one short transaction per batch, walking the primary key so each batch locks only the rows it changes:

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

- The condition is repeated in the `UPDATE` because rows may have changed between reading the ids and updating them.
- Batching by a contiguous id range (`BETWEEN`) gives each transaction a tight lock footprint.
- Watch replica lag and shrink the batch size automatically when it grows.

This snippet uses Spring's `JdbcTemplate`/`TransactionTemplate` and wasn't run; the same batching loop was run in the post on deleting old data.
::::

## Remember

- [ ] Name the four kinds of harmful transaction and how to fix each.
- [ ] Batch by primary key, each batch safe to rerun.
- [ ] Explain why an HTTP call inside `@Transactional` drains the pool, and how to split it out.
- [ ] Know the queries for long-open transactions, who blocks whom, and abandoned transactions on MySQL and PostgreSQL.
- [ ] Explain why a leaked connection keeps a transaction open for 8 hours, and which tool catches it.
- [ ] List the timeouts at the four layers and why they're set per user.

## Useful phrases for interviews

- "There are four kinds of harmful transaction: too large, long-running, stalled and abandoned, and each has a different fix."
- "The first question for a huge update is whether it really needs to be atomic; usually I batch it by primary key."
- "I keep external calls out of the transaction, so locks are held only while we talk to the database."
- "An idle-in-transaction session still holds its locks and its snapshot, even though it isn't running anything."
- "Leaked connections are invisible to the pool, so I rely on leak detection and a report of abandoned transactions."
- "I set timeouts per database user: tight for the web application, looser for batch jobs."
- "Killing a big transaction on MySQL triggers an equally big rollback, so prevention beats cure."
