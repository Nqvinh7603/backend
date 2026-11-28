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
```mermaid
flowchart LR
  A["Harmful transaction"] --> B["Too large: batch it"]
  A --> C["Long-running: index, timeout"]
  A --> D["Stalled: move HTTP out"]
  A --> E["Abandoned: fix the leak"]
```

- Four kinds: **too large**, **long-running**, **stalled**, **abandoned** (the client is gone, the transaction stays open).
- Too large: **batch** by primary key, each batch short and safe to rerun.
- No HTTP calls inside `@Transactional`: locks and the connection are held for the whole call.
- Finding them: MySQL `innodb_trx` + processlist `Sleep`; PostgreSQL `state = 'idle in transaction'`.
- A **connection leak** keeps a transaction open up to 8 hours (MySQL's `wait_timeout`), invisible to the pool.

**Read on if:** your connection pool is exhausted while the DB is nearly idle, or you're about to run a whole-table `UPDATE`.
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

## 1. The problem

`checkout()` is `@Transactional`: it locks the order row with `FOR UPDATE`, calls the payment gateway, then writes the result. The gateway hangs for 30 seconds. Each request holds a connection for 30 seconds, a 20-connection pool **drains after 20 requests**, and the whole service stops; the DB only sees a few "idle" transactions.

## 2. Key idea

A transaction is like holding the meeting-room key: a long meeting, stepping out for a phone call, or forgetting to return it all keep others waiting. Each kind has its own cause and cure.

| Kind | Trait | Common cause | Cure |
| --- | --- | --- | --- |
| **Too large** | modifies millions of rows | one `UPDATE`/`DELETE` over the whole table | batch by primary key |
| **Long-running** | too long from `BEGIN` to `COMMIT` | missing index, N+1, lock waits | fix the cause, then add timeouts |
| **Stalled** | idle between statements | HTTP calls or PDF rendering inside the transaction | call out before or after the transaction |
| **Abandoned** | client gone, transaction still open | connection leak | try-with-resources, leak detection |

### 2.1 Timeouts at which layer?

| Layer | Catches | Limit |
| --- | --- | --- |
| App: `@Transactional(timeout = 5)` | overdue transactions | can't catch leaks |
| Pool: `leakDetectionThreshold` (HikariCP) | connections borrowed too long, with a stack trace | log only |
| DB: `lock_timeout`, `statement_timeout`, `idle_in_transaction_session_timeout` | lock waits, slow statements, idleness | too low kills batch jobs: set per user |
| Monitoring: oldest transaction age | every kind | alerts, doesn't stop anything |

`innodb_lock_wait_timeout` defaults to 50 seconds, too long for web traffic. MySQL has no setting that cuts idle transactions; `wait_timeout` (8 hours) only closes idle connections.

### 2.2 Commonly confused details

- Batching gives up atomicity for the whole operation: each batch must be **rerunnable** (`WHERE status <> 'ARCHIVED'`).
- Autocommit is on by default in JDBC; DDL like `ALTER TABLE` causes an **implicit commit** in MySQL.
- `SET TRANSACTION ISOLATION LEVEL` without `SESSION` applies only to the next transaction; session-level changes in a pool "leak" into later requests.

## 3. In Java

```java
public void checkout(long orderId, String idemKey) {
    tx.executeWithoutResult(s -> orders.markPaying(orderId));          // short transaction 1
    PaymentResult r = paymentClient.charge(orderId, idemKey);          // HTTP outside any transaction
    tx.executeWithoutResult(s -> orders.applyResult(orderId, r));      // short transaction 2
}

// Batching: one short transaction per batch, walking the primary key
long lastId = 0;
while (true) {
    List<Long> ids = jdbc.queryForList("""
        SELECT id FROM orders WHERE id > ? AND created_at < '2024-01-01' AND status <> 'ARCHIVED'
        ORDER BY id LIMIT 5000""", Long.class, lastId);
    if (ids.isEmpty()) break;
    tx.executeWithoutResult(s -> jdbc.update(
        "UPDATE orders SET status = 'ARCHIVED' WHERE id BETWEEN ? AND ? AND status <> 'ARCHIVED'",
        ids.getFirst(), ids.getLast()));
    lastId = ids.getLast();                                            // pause briefly if replicas lag
}
```

Other languages: Go's `database/sql` needs `defer tx.Rollback()` right after `BeginTx` so errors don't abandon the transaction.

::::deep[Queries to find abandoned transactions]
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

Give each service its own `ApplicationName` (PostgreSQL) or `connectionAttributes` (MySQL) and the report points straight at the leaking service. `KILL` is the last resort: InnoDB must roll everything back.
::::

## 4. Working with AI

**Give the AI:** splitting a `@Transactional` method with HTTP calls into two short transactions, batching jobs, a report query for long-open transactions.

**Check in AI-written code:**

- [ ] No HTTP clients, email sending or file rendering inside `@Transactional`.
- [ ] Bulk `UPDATE`/`DELETE` is batched and rerunnable.
- [ ] Manually borrowed connections sit in try-with-resources.
- [ ] HikariCP has `leakDetectionThreshold` in test environments.
- [ ] DB timeouts are set per user: low for the web app, higher for jobs.

## 5. Exercises

### Exercise 1: HLL climbing all day

MySQL: history list length climbs steadily from morning to afternoon and queries slow down. `innodb_trx` shows a 6-hour-old transaction with `trx_rows_locked = 1`; processlist shows it `Sleep`ing for 6 hours from the `report` service's host. Diagnose, the 15-minute action, the root fix.

::::deep[Solution to Exercise 1]
- **Diagnosis**: an abandoned transaction from a connection leak in `report`. Its read view blocks purge across all tables, so HLL grows and reads slow down.
- **15 minutes**: `KILL <conn_id>` (rolling back 1 row is fast); watch HLL fall back to baseline.
- **Root fix**: enable `leakDetectionThreshold = 30000` to get the stack trace of the unreturned borrow, then fix the code with try-with-resources or Spring-managed transactions. Alert when the oldest transaction exceeds 5 minutes; lowering `wait_timeout` for the app user is just a safety net.
::::

### Exercise 2: Archiving 20 million rows

The AI proposes `UPDATE orders SET status = 'ARCHIVED' WHERE created_at < '2024-01-01'` run overnight "to be quick". The table has 20 million rows and read replicas. Why is that a problem, and what do you do?

::::deep[Solution to Exercise 2]
One transaction locks a huge number of rows (plus gap locks under RR), generates lots of undo and redo, and replicas apply it in one go, lagging by tens of minutes; if it fails midway, the rollback takes about as long as the run.

Use the batching loop from section 3: 5,000-row batches by primary key, the condition repeated in the `UPDATE`, watching replica lag and shrinking the batch when lag grows.
::::

## Summary

- Four kinds: too large, long-running, stalled, abandoned.
- Batch by primary key; every batch is rerunnable.
- Move HTTP out of transactions: two short transactions and an idempotency key.
- Connection leaks hold transactions for hours; catch them with leak detection.
- Timeouts at four layers, set per user.

Read more: [Locks in InnoDB](/en/posts/innodb-lock-va-data-locks).

## Useful phrases for interviews

- "There are four kinds of harmful transaction: too large, long-running, stalled and abandoned, and each has a different fix."
- "The first question for a huge update is whether it really needs to be atomic; usually I batch it by primary key."
- "I keep external calls out of the transaction, so locks are held only while we talk to the database."
- "An idle-in-transaction session still holds its locks and its snapshot, even though it isn't running anything."
- "Leaked connections are invisible to the pool, so I rely on leak detection and a report of abandoned transactions."
- "I set timeouts per database user: tight for the web application, looser for batch jobs."
- "Killing a big transaction on MySQL triggers an equally big rollback, so prevention beats cure."
