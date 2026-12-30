---
title: "Kafka in practice (2): dual writes, exactly-once and message ordering"
description: "The money is taken but the bill still shows as unpaid, because a pod died between writing the database and sending to Kafka. Swapping the order or adding @Transactional doesn't save you. How to write so both sides match, and how far Kafka's exactly-once really goes."
date: 2026-11-18
area: messaging
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [kafka, dual-write, transactional-outbox, exactly-once, message-ordering, debezium]
---

> **Kafka problems and patterns** series: [1. Partition count, large messages, lag and long-running tasks](/en/posts/kafka-so-partition-lag-va-tac-vu-dai) · **2. Dual writes, exactly-once and message ordering**

:::summary
No transaction covers both a database and Kafka, so writing to one and then the other will drift apart sooner or later. Write the event to an outbox table in the same transaction as your data, then let Debezium read the database's log and send it to Kafka. An event may arrive twice, so any consumer that writes to a database or sends email has to handle duplicates itself, even with Kafka's exactly-once turned on.
:::

::::sheet
### Dual writes to a database and Kafka
A **dual write** is one operation that must write to two places and needs both to succeed. A database and Kafka share no transaction, so the two can end up different.

- Write the DB first and the event is lost if the send fails
- Send first and the event is out even if the DB write fails
- With `send()` inside `@Transactional`, a failed commit still sends the event

### Transactional outbox
With a **transactional outbox**, you write the data and the event to one database in one transaction. Debezium reads the WAL and sends the event to Kafka, a little later and sometimes twice.

```mermaid
flowchart TD
  S["Service"] -->|"one transaction"| DB["balance table + outbox table"]
  DB -->|"CDC reads the WAL"| K["Kafka topic"]
  K --> C["Idempotent consumer"]
```

### What Kafka's exactly-once covers
Kafka's **exactly-once** only applies when you read from Kafka and write back to Kafka. A consumer that writes to a database or sends email can get duplicates and must handle them.

| Flow | Approach |
| --- | --- |
| Kafka → Kafka | Kafka transaction |
| Kafka → DB, email | At-least-once + idempotent |

### Kafka settings that prevent message loss
A producer loses messages without retries, or when the leader dies before followers have copied them. A consumer loses them when it commits the offset before processing.

- The producer uses `acks=all`, idempotence and retries
- The topic has 3 replicas and `min.insync.replicas=2`
- The consumer has a fixed `group.id` and commits after processing
- A unique constraint in the database blocks duplicates

### Keeping messages in order with a key
Kafka only keeps order within one partition. Usually you only need the events of each customer order in sequence, so use the order id as the **key**.

```java
// key = orderId: all events of an order, one partition
kafkaTemplate.send("orders", order.id(), event);
// consumer: process sequentially per partition,
// check a version to drop stale late events
```

### Remember
- A database and Kafka share no transaction.
- To write to both, use a transactional outbox.
- Exactly-once only applies from Kafka to Kafka.
- Ordering needs the same key, an idempotent producer and sequential processing.
### Interview points
- Can you wrap `send()` in a DB transaction? → No, Kafka doesn't join DB transactions.
- Why handle duplicates if Kafka has exactly-once? → The DB write is outside Kafka's transaction.
- What are the outbox's downsides? → Events arrive later, may repeat, and the table needs cleaning.
### Common mistakes
- Believing "Kafka exactly-once" means emails or transfers happen only once.
- Committing the offset before processing, so a crash loses the message.
- Sending without a key when one order's events must stay in sequence.
::::

A payment service takes 500,000 dong from an account in the database, then sends a `BillPaid` event to Kafka so the billing service can mark the bill as paid. A pod is killed right between the two steps: the customer has lost the money and the bill still says unpaid. The team swaps the order, event first and money second, and the next week a bill is marked paid while the money is untouched. One operation writing to two places like this is a dual write, and three common fixes still fall short:

| Fix | What is still open |
| --- | --- |
| Both in one `@Transactional` | `send()` doesn't wait for the commit. If `COMMIT` fails, the database rolls back and the event is already in Kafka |
| `@TransactionalEventListener(phase = AFTER_COMMIT)` | If the pod dies after the commit and before sending, the event is lost |
| Kafka transactions | They only cover what is written to Kafka |

## Write the event to an outbox table in the same transaction

**Write the event to a database table in the same transaction as the payment, and move it to Kafka later. This is a transactional outbox.**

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

Moving it to Kafka with Debezium:

```mermaid
flowchart TB
  H["Handler"] -->|"1. BEGIN: UPDATE balance + INSERT outbox, COMMIT"| DB[("PostgreSQL")]
  DB -->|"2. WAL stream"| CDC["Debezium"]
  CDC -->|"3. publish event"| T[("topic bill-events")]
```

| How it moves | Gain | Cost |
| --- | --- | --- |
| Debezium reads the WAL, the log PostgreSQL writes before changing tables | You can `INSERT` then `DELETE` the outbox row in one transaction, so the table doesn't grow | Events arrive a few tens to a few hundred milliseconds later |
| A job reads the table every second, sends and marks rows | Quick to set up, good while a system is small | More database queries, and parallel jobs can change the order |

Either way an event will sometimes be sent twice, for instance when the sender dies before recording that it was sent. So the consumer has to handle duplicates itself.

## Kafka's exactly-once doesn't cover database writes

**Kafka's exactly-once only holds when you read one topic and write another. A consumer that writes to a database must handle duplicates itself.**

A Kafka transaction ties the output to the offset commit, and `read_committed` readers never see a duplicate. But a billing service that marks the bill and dies before committing its offset receives the event again. The fix is to store the event id in the transaction that marks the bill:

```java
// Idempotent consumer: same transaction as the side effect
int fresh = jdbc.update("INSERT INTO processed_event (event_id) VALUES (?) ON CONFLICT DO NOTHING", e.id());
if (fresh == 1) bills.markPaid(e.billId());   // retries or connector replays: skipped
```

- Commit the offset after this transaction. Committing before it turns "may be duplicated" into "may be lost", which is much worse.
- Emails and outside API calls can't be part of the transaction. Accept that one occasionally goes out twice, or send an idempotency key if the other side supports it.

## Keep messages in order with the account id as the key

**Kafka only keeps order within a partition, so use the account id as the key to put all of an account's events in one place.**

That is usually enough, since the order between accounts A and B doesn't matter. It is why the outbox table has a `key` column.

- With idempotence on, the default since Kafka 3.0, producer retries don't change the order.
- The consumer should process each partition sequentially. If you hand records to a thread pool, one account's events can run out of order again.

## Exercises

### Exercise 1: Calling send() inside a @Transactional method

An AI wrote this and added "It's transactional, so they always match". Find what is wrong, think of a test that proves it, then fix it.

```java
@Transactional
public void pay(Bill bill) {
    balances.debit(bill.accountId(), bill.amount());
    kafkaTemplate.send("bill-events", bill.accountId(), new BillPaid(bill.id()));
    bills.markPaid(bill.id());
}
```

::::deep[Solution to Exercise 1]
`send()` sends the event while the transaction is still open. If `markPaid` throws, or the commit fails, the database rolls back but `BillPaid` is already in Kafka, and another service marks an unpaid bill as paid. In the other direction, if Kafka fails after the database has committed, the event is lost.

The test: run PostgreSQL and Kafka with Testcontainers, make `markPaid` throw, and check that the topic contains no `BillPaid`. It fails with the code above.

The fix: replace `send()` with an `INSERT INTO outbox` in the same transaction as `debit` and `markPaid`. The consumer of `bill-events` removes duplicates by `bill.id()`.
::::

### Exercise 2: A frozen account shows ACTIVE after out-of-order events

A consumer reports account A as `ACTIVE` although its last event was `FROZEN`. The producer log shows the two events sent 3 ms apart with key `null`, and the topic has 12 partitions. What happened, and how do you fix it?

::::deep[Solution to Exercise 2]
Without a key, the two events can land in different partitions. The consumer holding the partition with `ACTIVE` was slower, processed it later and overwrote `FROZEN`.

Fix it by using `account_id` as the key and processing each partition sequentially. To be safer, give every event a `version` and let the update run only when the version is newer (`UPDATE ... WHERE version < :v`), so an old event that arrives late is ignored.
::::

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
