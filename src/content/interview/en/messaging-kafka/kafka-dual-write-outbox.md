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

A **dual write** writes to both the DB and Kafka **without a shared transaction**, so one can succeed while the other fails. The standard fix: a **transactional outbox**, writing the event to a table in the same transaction and publishing afterwards.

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

## 1. Why not call `send()` inside `@Transactional`?

Like writing in the ledger while phoning the customer: if the ledger entry then fails, you can't take back the call.

- `kafkaTemplate.send()` then the DB commit fails: **the event went out but the order rolled back**.
- Commit the DB then `send()`, crash in between: **the order is saved but the event is lost**, silently.

`@Transactional` doesn't cover Kafka; the DB and Kafka share no transaction.

## 2. How do you write an outbox?

```sql
BEGIN;
INSERT INTO orders(...) VALUES (...);
INSERT INTO outbox(id, aggregate_id, type, payload) VALUES (...);
COMMIT;
```

A separate process reads `outbox` and publishes to Kafka, keyed by the **aggregate id** (e.g. `orderId`) to keep order.

## 3. Poller or CDC?

| | Poller | CDC (Debezium) |
|---|---|---|
| How | query the outbox periodically | read the DB's log |
| Pros | simple | near real time, commit order |
| Cons | delay per cycle, DB load | more infrastructure |

## Follow-up questions

- **Can the outbox send duplicates?** Yes: published but not yet marked sent means a resend, so consumers must be idempotent.
- **Why not CDC the business table directly?** It turns your internal schema into a public contract; the outbox lets you design events on purpose.
- **Trap:** "Publishing after commit is safe enough." A crash between the two steps loses the event silently.
