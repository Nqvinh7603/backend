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
-- MySQL (PostgreSQL has no UPDATE ... LIMIT: use id IN (SELECT ... LIMIT))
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
- At REPEATABLE READ (MySQL's default), a `SELECT`-only transaction still holds a snapshot, blocking purge and VACUUM.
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

`checkout()` is `@Transactional`. It locks the order with `FOR UPDATE`, calls the payment gateway and writes the result. Normally the gateway answers in half a second. Tonight it hangs for 30.

The pool has 20 connections. The 20th request takes the last one. From request 21 on, every API stops, including the product list, which has nothing to do with payments. You open the database and see CPU close to zero and twenty transactions sitting still. They aren't running anything; they're waiting for your code.

## Move the HTTP call outside

Split the work into two short transactions, with the outside call in between:

```java
public void checkout(long orderId, String idemKey) {
    tx.executeWithoutResult(s -> orders.markPaying(orderId));          // short transaction 1
    PaymentResult r = paymentClient.charge(orderId, idemKey);          // HTTP outside any transaction
    tx.executeWithoutResult(s -> orders.applyResult(orderId, r));      // short transaction 2
}
```

If the gateway hangs now, only that request's thread waits. The connection is already back in the pool.

This leaves a gap that you have to take care of. If the app dies right after the money was taken, the order is stuck as "paying". So you need a job that looks for such orders, asks the gateway again and writes the result. `idemKey` is what lets you call again without charging the customer twice. Sending email, rendering PDFs and uploading to S3 belong outside the transaction for the same reason.

## Connections borrowed and never returned

This kind is harder to see. Some code borrows a connection by hand, opens a transaction, hits an exception and leaves without closing anything. The connection never returns to the pool, and its transaction stays open. MySQL waits for `wait_timeout`, 8 hours by default, before cutting it off.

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

Give each service its own name (`ApplicationName` for PostgreSQL, `connectionAttributes` for MySQL) and the result tells you who is holding on. To find the line of code, turn on HikariCP's `leakDetectionThreshold`, which prints the stack trace of the place that borrowed. The fix is try-with-resources, or letting Spring handle all of it. There is more in [how to catch a connection leak](https://steelreed.com/en/interview/sql-queries/hikaricp-connection-leak-detection/).

Don't rush to `KILL`. If the transaction has changed many rows, MySQL must roll all of them back, and the locks stay in place while it does.

## One UPDATE for the whole table

The first two kinds hold a transaction while doing nothing. This one does too much: a single `UPDATE` changing the status of millions of old orders. It locks all those rows until it finishes, and the replicas fall behind as well. Split it up:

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

When a transaction is slow because of a missing index or an N+1, fix the query. Batching won't save it.

## A timeout at every layer

Many people believe that `@Transactional(timeout = 5)` cuts a transaction off after 5 seconds. Spring only checks when you run the next SQL statement. While the code is stuck in an HTTP call it can do nothing, so the HTTP client needs a timeout of its own.

On PostgreSQL, `idle_in_transaction_session_timeout` cuts off transactions that sit still, `lock_timeout` deals with waiting for locks, and since version 17 `transaction_timeout` covers the whole transaction. MySQL has no setting that cuts an idle transaction, so there you depend on an alert for transaction age. It does have `innodb_lock_wait_timeout`, 50 seconds by default, which is far too long for a web page; I usually bring it down to a few seconds.

Set these per database user: tight for the web app's user, looser for the jobs' user. Put one low number on the whole server and sooner or later it will kill a job that was doing exactly what it should.

## Exercises

### Exercise 1: A database that slows down all day

On MySQL, queries get slower from morning to afternoon and the history list length climbs steadily. `innodb_trx` shows a 6-hour-old transaction with `trx_rows_locked = 1`. The processlist says its connection has been in `Sleep` for 6 hours and comes from the host of the `report` service. What happened, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 1]
The `report` service borrowed a connection and never returned it. With its transaction open, MySQL can't clean up old versions in any table, so the history list length keeps growing.

You can `KILL <conn_id>` right away: it has locked a single row, so the rollback is quick. Then watch the history list length fall back to its usual level.

Turn on `leakDetectionThreshold = 30000` for that service to get the stack trace of the borrower, and fix the code. Add an alert for when the oldest transaction passes 5 minutes. Lowering `wait_timeout` for this user is fine as a safety net, but on its own it only hides the bug.
::::

### Exercise 2: Archiving 20 million orders in one night

An AI suggests running `UPDATE orders SET status = 'ARCHIVED' WHERE created_at < '2024-01-01'` at midnight, "quick, and nobody is online". The table has 20 million rows and replicas serving reads. What do you tell the person about to press the button, and if you use the batching loop above, what do you watch?

::::deep[Solution to Exercise 2]
That statement is one enormous transaction. It locks every row it changes until it ends, and at REPEATABLE READ it locks the gaps too. The replicas have to apply it as a single lump and may fall tens of minutes behind. The worst case is a failure after two hours: the rollback takes about as long, and it's still going in the morning.

With batches, check replica lag after each one, and pause or use fewer rows when it grows. Log `lastId` so you know how far it has got. Try one batch in production at a quiet hour, time it and multiply, to see whether one night is enough. If not, spread it over several nights, since stopping midway does no harm.
::::

## Useful phrases for interviews

- "There are four kinds of harmful transaction: too large, long-running, stalled and abandoned, and each has a different fix."
- "The first question for a huge update is whether it really needs to be atomic; usually I batch it by primary key."
- "I keep external calls out of the transaction, so locks are held only while we talk to the database."
- "An idle-in-transaction session still holds its locks and its snapshot, even though it isn't running anything."
- "Leaked connections are invisible to the pool, so I rely on leak detection and a report of abandoned transactions."
- "I set timeouts per database user: tight for the web application, looser for batch jobs."
- "Killing a big transaction on MySQL triggers an equally big rollback, so prevention beats cure."
