---
title: "What is the dual write problem, and how do you publish an event after a DB write without divergence (transactional outbox, CDC)?"
level: mid
access: free
order: 170
tags: [outbox, dual-write, cdc]
posts: [kafka-dual-write-exactly-once-va-thu-tu, message-broker-va-cach-chon, distributed-transaction-saga-2pc-outbox]
related: [idempotent-kafka-consumer, kafka-transactions-exactly-once, kafka-ordering-guarantees]
---

## Short answer

Dual write means writing to two systems (DB and Kafka) without a shared transaction, so one can succeed while the other fails: the order is saved but the event never goes out, or the event goes out but the DB rolls back. The standard fix is the transactional outbox: write the business data and an event row into an `outbox` table in the same DB transaction, then a separate process (a poller or CDC such as Debezium) reads the outbox and publishes to Kafka, accepting at-least-once.

## Deep dive

### Why not wrap `send()` in `@Transactional`

Kafka does not join the DB transaction. If you send inside the transaction and the DB commit fails, the event is already out. If you send after commit and the app crashes, the event is lost. `ChainedTransactionManager` is only best-effort 1PC with a failure window; Kafka does not support XA/2PC.

```java
@Transactional
public void placeOrder(Order o) {
    orderRepo.save(o);
    outboxRepo.save(new OutboxEvent("Order", o.getId(), "OrderPlaced", toJson(o)));
}
// Debezium reads the outbox table's binlog -> topic orders (key = aggregate id)
```

### Poller or CDC

| | Polling publisher | CDC (Debezium) |
|---|---|---|
| Setup | Simple, a `SELECT ... FOR UPDATE SKIP LOCKED` job | Needs Kafka Connect, binlog/WAL access |
| Latency | Poll interval | Near realtime |
| DB load | Periodic queries | Reads the log, light |
| Ordering | Must sort by id carefully | Commit order |

### Outbox downsides

Publishing can duplicate (crash after sending, before marking sent), so consumers must be idempotent; the outbox table grows and needs cleanup; more infrastructure; slightly more latency.

### Compared with event sourcing or CDC directly on business tables

CDC on business tables is easy but turns your internal schema into a public contract; an outbox lets you design events deliberately. Event sourcing stores events as the source of truth, so there is no dual write, but it changes your whole data and query model; it only pays off when the business needs full audit/history.

## Tips & follow-ups

- Senior point: event key = aggregate id to keep per-entity order; Debezium ships an Outbox Event Router SMT.
- Follow-up: listen-to-yourself (publish only, then the same service consumes to write the DB) is another option, at the cost of delayed read-your-writes.
- **Common misconception:** publishing after commit is safe enough. A crash between the two steps silently loses the event.
