---
title: "What is the dual write problem, and how do you publish an event after a DB write without divergence (transactional outbox, CDC)?"
level: mid
access: pro
order: 520
subtopic: reliable-processing
tags: [outbox, dual-write, cdc]
posts: [kafka-dual-write-exactly-once-va-thu-tu, message-broker-va-cach-chon, distributed-transaction-saga-2pc-outbox]
related: [idempotent-kafka-consumer, kafka-transactions-exactly-once, kafka-ordering-guarantees]
quiz:
  question: "Inside a `@Transactional` method a service calls `orderRepo.save()` then `kafkaTemplate.send()`; the DB commit then fails. What can the result be?"
  options:
    - "The event is on Kafka while the order is rolled back"
    - "Kafka cancels the event because the DB transaction rolled back"
    - "Nothing, `@Transactional` covers Kafka by default"
    - "The event waits in the buffer until the DB commits"
  answer: 0
  why: "The DB and Kafka share no transaction, so a sent event is not recalled when the DB rolls back. An outbox writes the event to a table in the same transaction as the order and publishes later, so the two cannot diverge."
  wrong:
    - "Kafka knows nothing about the DB transaction. A record already sent cannot be recalled."
    - "By default `@Transactional` manages the DB transaction only. `kafkaTemplate.send()` runs outside it."
    - "The producer buffer is flushed by a background thread within milliseconds; it does not wait for the DB commit."
---

## Short answer

A dual write goes to the DB and Kafka with no shared transaction, so sometimes one succeeds and the other fails. The fix is a transactional outbox: write the event to a table in the same transaction as the data, then publish from that table.

```mermaid
flowchart TD
  A["Service"] -->|"one transaction"| DB["orders table + outbox table"]
  DB --> R["Poller or CDC Debezium"]
  R --> K["Kafka topic"]
  K --> C["Idempotent consumer"]
```

**3 points to say:**

1. Dual writes can diverge.
2. Events share the data's transaction.
3. The outbox delivers at least once.

## 1. Stock reserved for an order that doesn't exist

Inside a `@Transactional` method the service saves the order, calls `kafkaTemplate.send()`, and then the DB commit fails. The order rolls back, but `OrderCreated` is already on Kafka and the inventory service has acted on it. By default `@Transactional` manages only the DB and can't call the event back.

Turn it around, commit first and `send()` afterwards, and it breaks differently: the app dies in between, so the order is saved and the event never leaves.

## 2. Two `INSERT`s, one `COMMIT`

```sql
BEGIN;
INSERT INTO orders(...) VALUES (...);
INSERT INTO outbox(id, aggregate_id, type, payload) VALUES (...);
COMMIT;
```

The order and its event now succeed or fail together. A separate process reads the `outbox` table and sends to Kafka, using `aggregate_id` as the key so that all events of one order share a partition. If Kafka is down for a while, the events wait in the table.

## 3. Who reads the outbox table

The simple option is a poller: a scheduled job that queries unsent rows, sends them and marks them. It adds a little delay and a little DB load, and there is nothing new to set up.

CDC, usually Debezium, reads the DB's log directly. It is faster and follows commit order, but you now have another system to look after. Start with a poller and move to CDC once the delay or the query load is a real problem.

## Follow-up questions

- **Can the outbox send duplicates?** Yes. If the process dies after sending but before marking the row, it sends again, so consumers must be idempotent.
- **Why not CDC the business table directly?** Other services would depend on your column names, and a schema change would break them.
- **Trap:** Moving `send()` after the commit and calling it done. The failure gets rarer, but events are still lost, with no log line to tell you where to look.
