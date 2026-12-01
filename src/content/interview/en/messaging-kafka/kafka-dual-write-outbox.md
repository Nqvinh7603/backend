---
title: "What is the dual write problem, and how do you publish an event after a DB write without divergence (transactional outbox, CDC)?"
level: mid
access: free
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
---

## Short answer

A **dual write** writes to the DB and Kafka **with no shared transaction**, so one can succeed while the other fails. The standard fix is the **transactional outbox**: write the data and **an event row into an `outbox` table in the same transaction**, then a poller or **CDC** (Debezium) publishes it to Kafka.

```mermaid
flowchart TD
  S["Service saves order"] --> TX["One DB transaction"]
  TX --> O["orders table"]
  TX --> X["outbox table"]
  X -->|"poller or CDC"| K["Kafka topic"]
  K --> C["Idempotent consumer"]
```

**3 points to say:**

1. A dual write can diverge: **order saved but event lost**, or **event sent but the DB rolled back**.
2. **Outbox**: the event shares the transaction with the data; a **poller** is simple, **CDC** is near real time and follows commit order.
3. Event key = **aggregate id**; the outbox is **at-least-once**, so consumers must be **idempotent**.

## 1. Why not wrap `send()` in `@Transactional`?

Kafka **doesn't take part in the DB transaction**.

- Send inside the transaction, then the DB commit fails: **the event is already out**.
- Send after commit, then the app crashes: **the event is lost**.
- `ChainedTransactionManager` is only best-effort 1PC, still with a failure window; Kafka doesn't support XA/2PC.

## 2. What does an outbox look like?

```java
@Transactional
public void placeOrder(Order o) {
    orderRepo.save(o);
    outboxRepo.save(new OutboxEvent("Order", o.getId(), "OrderPlaced", toJson(o)));
}
// Debezium reads the outbox table's binlog -> topic orders (key = aggregate id)
```

The event key = **the aggregate id**, to keep per-entity order. Debezium ships an **Outbox Event Router SMT**.

## 3. Poller or CDC?

| Aspect | Polling publisher | CDC (Debezium) |
|---|---|---|
| Setup | Simple, a `SELECT ... FOR UPDATE SKIP LOCKED` job | Needs Kafka Connect, binlog/WAL read access |
| Latency | The poll interval | Near realtime |
| DB load | Periodic queries | Reads the log, light |
| Ordering | Must sort by id carefully | Commit order |

## 4. What are the outbox's downsides?

- **Publishing can duplicate** (crash after sending, before marking): consumers must be idempotent.
- **The outbox table grows** and needs cleanup.
- **More infrastructure**, slightly more latency.

## Follow-up questions

- **Why not CDC the business tables directly?** Easy, but it turns your internal schema into a public contract; an outbox lets you design events deliberately.
- **Event sourcing or listen-to-yourself?** Event sourcing stores events as the source of truth, so there's no dual write, but it changes the whole data model. Listen-to-yourself (only publish, and the service consumes its own event to write the DB) costs delayed read-after-write.
- **Trap:** "Publishing after commit is safe enough." A crash between the two steps loses the event silently.
