---
title: "What is the dual write problem, and how do you publish an event after a DB write without divergence (transactional outbox, CDC)?"
level: mid
access: free
order: 520
subtopic: reliable-processing
tags: [outbox, dual-write, cdc]
posts: [kafka-dual-write-exactly-once-va-thu-tu, message-broker-va-cach-chon, distributed-transaction-saga-2pc-outbox]
related: [idempotent-kafka-consumer, kafka-transactions-exactly-once, kafka-ordering-guarantees]
---

## Short answer

A **dual write** writes to **two systems** (DB and Kafka) **without a shared transaction**, so one can succeed while the other fails: the order is saved but the event never goes out, or the event goes out and the DB rolls back. The standard fix is the **transactional outbox**: write the business data and **an event row into an `outbox` table in the same transaction**, then a separate process (a poller or CDC such as Debezium) reads the outbox and publishes to Kafka, accepting **at-least-once**.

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

## Summary

- Dual writes have no shared transaction, so they can diverge.
- Outbox: the event commits with the data.
- A poller is simple; CDC is near realtime and in commit order.
- Event key = aggregate id.
- At-least-once: idempotent consumers.

## Follow-up questions

- **Why not CDC the business tables directly?** Easy, but it turns your internal schema into a public contract; an outbox lets you design events deliberately.
- **Event sourcing or listen-to-yourself?** Event sourcing stores events as the source of truth, so there's no dual write, but it changes the whole data model. Listen-to-yourself (only publish, and the service consumes its own event to write the DB) costs delayed read-after-write.
- **Trap:** "Publishing after commit is safe enough." A crash between the two steps loses the event silently.
