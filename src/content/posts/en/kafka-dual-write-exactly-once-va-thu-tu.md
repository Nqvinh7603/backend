---
title: "Kafka in practice (2): dual writes, exactly-once and message ordering"
description: "The dual write between a database and Kafka (why emitting first or wrapping in a DB transaction both fail, the transactional outbox with Debezium), exactly-once for Kafka-to-Kafka flows and for flows that write to a database, and keeping message order from producer to consumer."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [kafka, dual-write, transactional-outbox, exactly-once, message-ordering, debezium]
---

> **Kafka problems and patterns** series: [1. Partition count, large messages, lag and long-running tasks](/en/posts/kafka-so-partition-lag-va-tac-vu-dai) · **2. Dual writes, exactly-once and message ordering**

:::summary
```mermaid
flowchart TB
  H["Handler"] -->|"1. BEGIN: UPDATE balance + INSERT outbox, COMMIT"| DB[("PostgreSQL")]
  DB -->|"2. WAL stream"| CDC["Debezium"]
  CDC -->|"3. publish event"| T[("topic bill-events")]
```

- No transaction spans both a DB and Kafka; writing the DB then sending an event will sometimes diverge.
- Two writes into Kafka: a **Kafka transaction**. DB + Kafka: a **transactional outbox** with CDC.
- Kafka's exactly-once covers only Kafka → Kafka; with side effects, use at-least-once + an idempotent consumer.
- At-least-once: producer `acks=all` + retries + idempotence; the consumer commits **after** processing.
- Kafka orders only **within a partition**: same key + idempotent producer + sequential processing.

**Read on if:** your service writes to a DB and sends an event, or someone says "Kafka has exactly-once, so we don't need dedup".
:::

::::sheet
### What a dual write is
A **dual write** is one operation that must write to two places, where both must succeed or neither. Two writes into Kafka are handled by a **Kafka transaction**; DB plus Kafka have no shared transaction.

- Write DB, then send: the send fails, the DB already changed
- Send, then write DB: the DB fails, the event is out
- `@Transactional` around `send()`: commit fails, event still sent

### Transactional outbox
Write the state and a row into an **`outbox`** table in the **same** DB transaction; **CDC** (Debezium reading the WAL) pushes that row to Kafka. The price: latency and at-least-once.

```mermaid
flowchart TD
  S["Service"] -->|"one transaction"| DB["balance table + outbox table"]
  DB -->|"CDC reads the WAL"| K["Kafka topic"]
  K --> C["Idempotent consumer"]
```

### Exactly-once, stated correctly
Kafka's exactly-once only covers **Kafka → Kafka** flows (writing to Kafka plus committing offsets). Flows with side effects, like DB writes or emails, are **at-least-once + an idempotent consumer**.

| Flow | Approach |
| --- | --- |
| Kafka → Kafka | Kafka transaction |
| Kafka → DB, email | At-least-once + idempotent |

### Not losing messages
At-least-once takes both ends. The producer loses messages without retries or when the leader dies before followers copy; the consumer loses them by **committing before processing**.

- Producer: `acks=all`, idempotence on, retries
- Topic: RF 3, `min.insync.replicas=2`
- Consumer: commit after processing, fixed `group.id`
- Block duplicates: unique constraint or overwrite

### Message ordering
Kafka only keeps order **within one partition**. Most problems need order per order or per user only: give them the same **key** so they share a partition.

```java
// key = orderId: all events of an order, one partition
kafkaTemplate.send("orders", order.id(), event);
// consumer: process sequentially per partition,
// check a version to drop stale late events
```

### Remember
- No shared transaction spans the DB and Kafka.
- DB + Kafka: use a transactional outbox.
- Exactly-once only covers Kafka → Kafka.
- End-to-end order: same key, idempotent producer, sequential processing.
### Interview points
- Wrap `send()` in a DB transaction? → No; Kafka doesn't join DB transactions.
- Exactly-once exists, why idempotent? → The DB write is outside Kafka's transaction.
- Outbox downsides? → Extra latency, a growing table, only at-least-once.
### Common mistakes
- Believing "Kafka exactly-once" means emails or transfers happen only once.
- Committing the offset before processing; the consumer dies, the message is lost.
- Sending without a key and expecting one order's events in order.
::::

## 1. The problem

A payment service debits the balance in the DB, then sends `BillPaid` to Kafka. The pod is killed between the two steps: **the money is gone, the bill isn't marked paid**. The team swaps the order "to be safe", and the next week hits the opposite: the bill is marked paid but the money was never taken.

## 2. Key idea

A **dual write** is one process writing to two places that must succeed or fail together. If both are Kafka, there's a Kafka transaction; DB + Kafka share no transaction.

| Approach | Breaks when |
| --- | --- |
| Save to DB, then send | it dies in between: state changed, event lost |
| Send, then save | it dies in between: event out, state unchanged |
| `send()` inside `@Transactional` | send succeeds, `COMMIT` fails: DB rolls back, event already out |
| `@TransactionalEventListener(AFTER_COMMIT)` | it dies after commit, before sending: event lost |
| Transactional outbox | no divergence; the cost is tens to hundreds of ms of delay and at-least-once delivery |

**Outbox**: write the state and an `outbox` row in the **same** DB transaction; Debezium reads the WAL and publishes the event. The event is a business contract you name, without exposing table structure like direct CDC does.

### 2.1 How far does exactly-once reach?

| Flow | Example | How to get it |
| --- | --- | --- |
| Kafka → Kafka | topic A → stage → topic B | a Kafka transaction: write output and commit input offsets together; read with `read_committed` |
| Kafka → DB, email, API | topic B → stage → DB | **at-least-once + an idempotent consumer** |

`enable.idempotence` stops duplicates in the Kafka log; Kafka transactions stop them across topics. A consumer that dies after writing the DB but before committing its offset will get that record again.

Order exists only **within a partition**. To keep one account's events in order: same key (`account_id`), an idempotent producer (retries don't reorder), and a consumer processing each partition sequentially.

## 3. In SQL and Java

The outbox table stores pre-encoded bytes; the consumer blocks duplicates with a unique constraint.

```sql
CREATE TABLE outbox (
  id         uuid PRIMARY KEY,
  topic      varchar(255) NOT NULL,
  key        bytea,          -- account_id: decides partition and order
  value      bytea NOT NULL, -- serialised event
  created_at timestamptz NOT NULL DEFAULT now()
);

BEGIN;
UPDATE balance SET amount = amount - 500000 WHERE account_id = 'A' AND amount >= 500000;
INSERT INTO outbox (id, topic, key, value) VALUES (gen_random_uuid(), 'bill-events', 'A', :payload);
COMMIT;   -- both, or neither
```

```java
// Idempotent consumer: same transaction as the side effect
int fresh = jdbc.update("INSERT INTO processed_event (event_id) VALUES (?) ON CONFLICT DO NOTHING", e.id());
if (fresh == 1) bills.markPaid(e.billId());   // retries or connector replays: skipped
```

Producer: `acks=all`, `min.insync.replicas=2` with RF 3, idempotence (default since 3.0). Consumer: disable auto-commit if processing isn't synchronous within the poll loop.

::::deep[Running an outbox and Kafka transactions]
- **Ordering**: Debezium reads the WAL in commit order and uses the `key` column as the Kafka key. Two concurrent transactions for one account are ordered by commit; lock the account row if business order matters.
- **Cleanup**: Debezium reads the WAL, not the table, so you can `INSERT` then `DELETE` in the same transaction: the WAL still has the insert, and the table stays nearly empty. Or delete rows older than N hours in batches.
- **Polling relay** (no CDC): `SELECT ... WHERE published_at IS NULL ORDER BY id LIMIT 500 FOR UPDATE SKIP LOCKED`, send to Kafka, mark `published_at`. Easier to set up; more DB load, and parallel relays can reorder events.
- **Kafka transactions**: a fixed `transactional.id` per instance, `initTransactions()`, then `beginTransaction()`, `send()`, `sendOffsetsToTransaction()`, `commitTransaction()`. An older instance with the same `transactional.id` is fenced.
- When several services change data together you need a saga, not just an outbox.
::::

## 4. Working with AI

**Hand to AI:** the outbox migration, the Debezium Outbox Event Router config, tests that kill the service between the two writes.

**Check in AI-written code:**

- [ ] No `kafkaTemplate.send()` inside `@Transactional` as the consistency mechanism.
- [ ] State and the outbox row are written in the same transaction.
- [ ] Consumers with side effects block duplicates with a unique constraint, in the same transaction.
- [ ] The Kafka key is the business id that needs ordering (`account_id`).
- [ ] The producer uses `acks=all` with idempotence; the consumer commits after processing.

## 5. Exercises

### Exercise 1: Review "consistency via @Transactional"

The AI wrote this, saying "it's transactional, so the DB and Kafka always match". Find the bug, name a test that proves it, fix it.

```java
@Transactional
public void pay(Bill bill) {
    balances.debit(bill.accountId(), bill.amount());
    kafkaTemplate.send("bill-events", bill.accountId(), new BillPaid(bill.id()));
    bills.markPaid(bill.id());
}
```

::::deep[Solution to Exercise 1]
`send()` publishes **while** the transaction is still open. If `markPaid` throws (or the commit fails), the DB rolls back but `BillPaid` is already in Kafka: another service marks an unpaid bill as paid. Conversely, a Kafka failure after the DB commit loses the event.

Test: Testcontainers PostgreSQL + Kafka, make `markPaid` throw, assert the topic has **no** `BillPaid`: it fails.

Fix: a transactional outbox. `INSERT INTO outbox` in the same transaction as `debit` and `markPaid`, Debezium publishes; the `bill-events` consumer is idempotent on `bill.id()`.
::::

### Exercise 2: Read an out-of-order incident

A consumer shows account A as `ACTIVE` although the last event was `FROZEN`. The producer log shows two events sent 3 ms apart with key `null`. The topic has 12 partitions. Diagnose and fix.

::::deep[Solution to Exercise 2]
**Diagnosis:** a `null` key put the two events in different partitions (the sticky partitioner picks per batch). Kafka only orders within a partition; the consumer of the partition holding `ACTIVE` ran slower and overwrote later.

**Fix:** key by `account_id` so every event of A lands in one partition; an idempotent producer so retries don't reorder; sequential processing per partition. Add a safety net: store the event's `version` and only update when newer (`UPDATE ... WHERE version < :v`).
::::

## Summary

- DB + Kafka share no transaction; use a transactional outbox.
- `send()` inside `@Transactional` doesn't make two writes atomic.
- Kafka's exactly-once covers only Kafka → Kafka; sinks need idempotent consumers.
- No loss: `acks=all`, retries, idempotence; commit after processing.
- Order exists only within a partition: same key, sequential processing.

Read more: [Part 1: Partition count, large messages, lag and long-running tasks](/en/posts/kafka-so-partition-lag-va-tac-vu-dai).

## Useful phrases for interviews

- "Saving to the database and then publishing is a dual write."
- "There's no transaction that spans both a database and a message broker."
- "We write the event to an outbox table in the same transaction."
- "Debezium does change data capture from the PostgreSQL WAL."
- "Exactly-once in Kafka doesn't cover side effects like emails or DB writes."
- "For the sink flow, exactly-once means at-least-once delivery plus an idempotent consumer."
- "The transactional ID lets the broker fence zombie producers."
- "We only need a partial order per account, not a global one."
- "Don't order events across machines by wall-clock time."
- "We deduplicate with a unique constraint on the request ID."
