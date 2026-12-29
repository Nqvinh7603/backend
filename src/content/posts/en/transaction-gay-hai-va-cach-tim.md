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

`checkout()` is `@Transactional`. It locks the order with `FOR UPDATE`, calls the payment gateway and writes the result. Normally the gateway answers in half a second. Tonight it hangs for 30.

The pool has 20 connections. The 20th request takes the last one. From request 21 on, every API stops, including the product list, which has nothing to do with payments. You open the database and see CPU close to zero and 20 open transactions. They aren't running anything; they're waiting for your code.

## Move HTTP calls outside the transaction

Split the work into two short transactions, with the HTTP call in between:

```java
public void checkout(long orderId, String idemKey) {
    tx.executeWithoutResult(s -> orders.markPaying(orderId));          // short transaction 1
    PaymentResult r = paymentClient.charge(orderId, idemKey);          // HTTP outside any transaction
    tx.executeWithoutResult(s -> orders.applyResult(orderId, r));      // short transaction 2
}
```

If the gateway hangs now, only that request's thread waits. The connection is already back in the pool.

This leaves one case that you have to handle yourself. If the app dies right after the money was taken, the order is stuck as "paying". So you need a job that looks for such orders, asks the gateway again and writes the result. `idemKey` is what lets you call again without charging the customer twice. Sending email, rendering PDFs and uploading to S3 belong outside the transaction for the same reason.

## Find and fix connection leaks

This kind is harder to see. Some code borrows a connection by hand, opens a transaction, hits an exception and leaves without closing anything, which is called a connection leak. The connection never returns to the pool, and its transaction stays open. MySQL waits for `wait_timeout`, 8 hours by default, before cutting it off.

To find it, look for connections that are asleep while their transaction is still open:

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

Give each service its own name so you can tell who is holding the transaction. PostgreSQL uses `ApplicationName`, which shows up in the `application_name` column. MySQL uses `connectionAttributes`, which you look up in `performance_schema.session_connect_attrs`. To find the line of code, turn on HikariCP's `leakDetectionThreshold`, which prints the stack trace of the place that borrowed. The fix is try-with-resources, or letting Spring handle all of it. There is more in [how to catch a connection leak](https://steelreed.com/en/interview/sql-queries/hikaricp-connection-leak-detection/).

Don't rush to `KILL`. If the transaction has changed many rows, MySQL must roll all of them back, and the locks stay in place while it does.

## Split a large UPDATE into batches

The first two kinds hold a transaction open while doing nothing. This one does too much work in one transaction, for example a single `UPDATE` changing the status of millions of old orders. It locks all those rows until it finishes, and the replicas fall behind as well. Split it up:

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

Each batch is 5,000 rows and commits before the next one starts. In exchange, stopping midway leaves half the table changed and half not. That's acceptable if running it again does no harm, and the condition `status <> 'ARCHIVED'` takes care of that. If everything has to change at the same moment, don't batch it this way.

When a transaction is slow because of a missing index or an N+1, fix the query. Batching won't help.

## Set timeouts in the application and the database

Many people believe that `@Transactional(timeout = 5)` cuts a transaction off after exactly 5 seconds. In fact Spring only checks when you run the next SQL statement. While the code is stuck in an HTTP call it can do nothing, so the HTTP client needs a timeout of its own.

On PostgreSQL, `idle_in_transaction_session_timeout` cuts off transactions that are open but running nothing, `lock_timeout` limits the wait for a lock, and since version 17 `transaction_timeout` covers the whole transaction. MySQL has no timeout just for idle transactions, only `wait_timeout`, which cuts any connection that sleeps too long, so add an alert for transaction age. It does have `innodb_lock_wait_timeout`, 50 seconds by default, which is far too long for a web page; I usually bring it down to a few seconds.

Set these per database user: low for the web app's user, higher for the jobs' user. Put one low number on the whole server and sooner or later it will kill a job that was doing exactly what it should.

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
