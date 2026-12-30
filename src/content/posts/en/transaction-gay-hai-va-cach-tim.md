---
title: "Harmful transactions: too large, long-running, stalled, abandoned"
description: "A payment gateway hangs for 30 seconds and 20 requests are enough to drain the pool, while the database does almost nothing. How to find and fix transactions that stay open too long, from HTTP calls inside them to leaked connections and whole-table UPDATEs."
date: 2026-11-18
area: database
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [long-running-transaction, idle-in-transaction, connection-leak, batch-update, lock-wait]
---

> **Transactions and locking in depth** series: [1. Transactions from the inside](/en/posts/transaction-ben-trong-mvcc-undo-log) · **2. Harmful transactions** · [3. Locks in InnoDB](/en/posts/innodb-lock-va-data-locks) · [4. Optimistic, pessimistic and the booking lab](/en/posts/optimistic-va-pessimistic-locking)

:::summary
As long as a transaction is open, it holds its locks and a connection, even when it isn't running anything. Move HTTP calls outside, split large UPDATEs into batches, and hunt down connections that were borrowed and never returned. Put timeouts at several layers, because each layer sees only one kind of failure.
:::

::::sheet
### Four kinds of harmful transaction
A long-open transaction holds locks and a **snapshot**. Other writers wait, InnoDB can't purge undo logs, and PostgreSQL can't VACUUM dead tuples.

| Kind | What it looks like |
| --- | --- |
| Too large | Changes too many rows |
| Long-running | Takes too long from BEGIN to COMMIT |
| Stalled | Runs nothing between two SQL statements |
| Abandoned | Code has exited, transaction still open |

### Split a large UPDATE into batches by primary key
One whole-table `UPDATE` locks a huge number of rows, makes replicas lag and rolls back slowly. Batch it by primary key, and make each batch safe to rerun.

```sql
-- MySQL (PostgreSQL has no UPDATE ... LIMIT: use id IN (SELECT ... LIMIT))
-- repeat until affected rows = 0
UPDATE orders SET status = 'ARCHIVED'
WHERE created_at < '2024-01-01'
  AND status <> 'ARCHIVED'
ORDER BY id
LIMIT 5000;
```

### Long-running and stalled transactions
A long-running transaction usually comes from a missing index, an N+1 or lock waits. A stalled one usually comes from an HTTP call between two SQL statements.

```mermaid
flowchart TD
  A["Tx 1: write PAYING, commit"] --> B["Call the gateway, outside tx"]
  B --> C["Tx 2: write the result"]
  C --> D["Idempotency key for safe retries"]
```

### Abandoned transactions caused by connection leaks
A **connection leak** is when code borrows a connection, hits an exception and never returns it. The transaction stays open until MySQL's **wait_timeout**, 8 hours by default.

- Find it on MySQL: join `innodb_trx` to processlist, filter `command = 'Sleep'`
- Find it on PostgreSQL: filter `state = 'idle in transaction'`
- Find the leaking code: turn on HikariCP's `leakDetectionThreshold`
- Fix: try-with-resources, or let Spring manage it

### Set timeouts at four layers
Each layer catches only one kind of failure. Set database timeouts per user, higher for batch jobs than the web app.

| Layer | Tool |
| --- | --- |
| Application | `@Transactional(timeout = 5)`, HTTP client timeout |
| Pool | `leakDetectionThreshold` (logs only) |
| Database | `lock_timeout`, `idle_in_transaction_session_timeout` |
| Monitoring | Oldest transaction age, history list length |

### Remember
- At REPEATABLE READ (MySQL's default), a `SELECT`-only transaction still holds a snapshot and blocks cleanup.
- `innodb_lock_wait_timeout` defaults to 50 seconds, too long for web.
- A big transaction you kill keeps its locks until rollback finishes.
- On MySQL, `SET TRANSACTION` without `SESSION` affects only the next transaction.
### Interview points
- Why is "idle in transaction" dangerous? → It runs nothing but still holds locks and a snapshot.
- How do you fix a million-row `UPDATE`? → Batch by primary key, each batch safe to rerun.
- Where do timeouts go? → In the app, pool and database, plus monitoring alerts.
### Common mistakes
- Making HTTP calls inside `@Transactional`, so a hanging gateway drains the pool.
- Setting one low database timeout for every user, killing legitimate batch jobs.
- Assuming two `UPDATE`s share one transaction while autocommit is on.
::::

`checkout()` is `@Transactional`: it locks the order with `FOR UPDATE`, calls the payment gateway and writes the result. Tonight the gateway hangs for 30 seconds. The pool has 20 connections, and from request 21 on every API stops, including the product list. Database CPU is close to zero, with 20 open transactions waiting for your code.

## Move HTTP calls outside the transaction

**Split the work into two short transactions with the HTTP call in between, so a hanging gateway no longer holds a connection.**

```java
public void checkout(long orderId, String idemKey) {
    tx.executeWithoutResult(s -> orders.markPaying(orderId));          // short transaction 1
    PaymentResult r = paymentClient.charge(orderId, idemKey);          // HTTP outside any transaction
    tx.executeWithoutResult(s -> orders.applyResult(orderId, r));      // short transaction 2
}
```

If the app dies right after the money was taken, the order is stuck as "paying". You need a job that finds such orders, asks the gateway again and writes the result. `idemKey` lets you call again without charging twice.

Sending email, rendering PDFs and uploading to S3 belong outside the transaction too.

## Find and fix connection leaks

**Code that borrows a connection, hits an exception and leaves without closing keeps its transaction open. MySQL waits 8 hours before cutting it off.**

This is called a connection leak, and 8 hours is the default `wait_timeout`. Look for connections that are asleep while their transaction is open:

```sql
-- MySQL: open transactions whose connection is Sleeping
SELECT t.trx_mysql_thread_id AS conn_id, p.user, p.host, p.time AS idle_s,
       TIMESTAMPDIFF(SECOND, t.trx_started, NOW()) AS trx_age_s, t.trx_rows_locked
FROM information_schema.innodb_trx t
JOIN information_schema.processlist p ON p.id = t.trx_mysql_thread_id
WHERE p.command = 'Sleep' ORDER BY trx_age_s DESC;

-- PostgreSQL
SELECT pid, application_name, now() - xact_start AS trx_age, now() - state_change AS idle_for
FROM pg_stat_activity WHERE state = 'idle in transaction' ORDER BY xact_start;
```

1. Name each service so you can tell who is holding: `ApplicationName` on PostgreSQL (column `application_name`), `connectionAttributes` on MySQL (table `performance_schema.session_connect_attrs`).
2. Turn on HikariCP's `leakDetectionThreshold` to print the stack trace of the place that borrowed ([how to catch a connection leak](https://steelreed.com/en/interview/sql-queries/hikaricp-connection-leak-detection/)).
3. Fix it with try-with-resources, or let Spring handle all of it.

Don't rush to `KILL`. If the transaction has changed many rows, MySQL must roll them all back, and the locks stay in place while it does.

## Split a large UPDATE into batches

**One `UPDATE` of millions of rows holds its locks until it finishes and delays the replicas. Use batches of 5,000 rows, one transaction each.**

```java
// Batching: one short transaction per batch, walking the primary key
long lastId = 0;
while (true) {
    List<Long> ids = jdbc.queryForList("""
        SELECT id FROM orders WHERE id > ? AND created_at < '2024-01-01' AND status <> 'ARCHIVED'
        ORDER BY id LIMIT 5000""", Long.class, lastId);
    if (ids.isEmpty()) break;
    tx.executeWithoutResult(s -> jdbc.update(
        """
        UPDATE orders SET status = 'ARCHIVED'
        WHERE id BETWEEN ? AND ? AND created_at < '2024-01-01' AND status <> 'ARCHIVED'""",
        ids.getFirst(), ids.getLast()));
    lastId = ids.getLast();                                            // pause briefly if replicas lag
}
```

| Case | Batch it? |
| --- | --- |
| Running again does no harm, thanks to a condition like `status <> 'ARCHIVED'` | Yes. Stopping midway leaves half the table changed, and you can continue |
| Everything has to change at the same moment | No |
| Slow because of a missing index or an N+1 | It won't help; fix the query |

## Set timeouts in the application and the database

**Set timeouts in several layers, because `@Transactional(timeout = 5)` is only checked when the next SQL statement runs.**

While the code is stuck in an HTTP call Spring can't cut it off, so the HTTP client needs a timeout of its own.

| Database | Timeout | Effect |
| --- | --- | --- |
| PostgreSQL | `idle_in_transaction_session_timeout` | Cuts off open transactions that run nothing |
| PostgreSQL | `lock_timeout` | Limits the wait for a lock |
| PostgreSQL 17 and later | `transaction_timeout` | Limits the whole transaction |
| MySQL | `innodb_lock_wait_timeout` | Lock wait, 50 seconds by default; bring it down to a few seconds for web |
| MySQL | `wait_timeout` | Cuts any connection that sleeps too long. There is none just for transactions, so add an alert for transaction age |

Set these per database user: low for the web app, higher for jobs. One low number for the whole server will sooner or later kill a job that was running correctly.

## Exercises

### Exercise 1: Queries slow down behind a 6-hour-old transaction

On MySQL, queries get slower from morning to afternoon and the history list length climbs steadily. `innodb_trx` shows a 6-hour-old transaction with `trx_rows_locked = 1`. The processlist says its connection has been in `Sleep` for 6 hours and comes from the host of the `report` service. What happened, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 1]
The `report` service borrowed a connection and never returned it. With its transaction open, MySQL can't clean up old versions in any table, so the history list length keeps growing.

You can `KILL <conn_id>` right away: it has locked a single row, so the rollback is quick. Then watch the history list length fall back to its usual level.

Turn on `leakDetectionThreshold = 30000` for that service to get the stack trace of the borrower, and fix the code. Add an alert for when the oldest transaction passes 5 minutes. Lowering `wait_timeout` for this user is fine as a safety net, but on its own it only hides the bug.
::::

### Exercise 2: UPDATE 20 million orders in one night

An AI suggests running `UPDATE orders SET status = 'ARCHIVED' WHERE created_at < '2024-01-01'` at midnight, "quick, and nobody is online". The table has 20 million rows and replicas serving reads. What do you tell the person about to run it, and if you use the batching loop above, what do you watch?

::::deep[Solution to Exercise 2]
That statement is one enormous transaction. It locks every row it changes until it ends, and at REPEATABLE READ it locks the gaps too. The replicas have to apply all of it in one go and may fall tens of minutes behind. The worst case is a failure after two hours: the rollback takes about as long, and it's still going in the morning.

With batches, check replica lag after each one, and pause or use fewer rows when it grows. Log `lastId` so you know how far it has got. Try one batch in production at a quiet hour, time it and multiply, to see whether one night is enough. If not, spread it over several nights, since stopping midway does no harm.
::::

## Useful phrases for interviews

- "There are four kinds of harmful transaction: too large, long-running, stalled and abandoned, and each has a different fix."
- "The first question for a huge update is whether it really needs to be atomic; usually I batch it by primary key."
- "I keep external calls out of the transaction, so locks are held only while we talk to the database."
- "An idle-in-transaction session still holds its locks and its snapshot, even though it isn't running anything."
- "To the pool, a leaked connection looks like a busy one, so I rely on leak detection and a report of abandoned transactions."
- "I set timeouts per database user: tight for the web application, looser for batch jobs."
- "Killing a big transaction on MySQL triggers an equally big rollback, so prevention beats cure."
