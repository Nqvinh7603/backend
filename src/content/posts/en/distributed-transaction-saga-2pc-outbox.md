---
title: "Distributed transactions: 2PC, TCC, saga, pivot transactions and the transactional outbox"
description: "Why cross-service transactions never give true strong consistency, the consistency ladder from 2PC, AT, TCC and 2-phase messages down to saga, orchestration vs choreography, pivot transactions, countermeasures for a saga's missing isolation, and two myths: distributed transactions raise TPS, and the outbox solves distributed transactions."
date: 2026-11-18
area: messaging
level: senior
access: pro_only
kind: concept
series: system-design
tags: [distributed-transaction, saga, two-phase-commit, tcc, transactional-outbox]
---

> **Microservices in system design** series: [1. Service boundaries](/en/posts/microservices-ranh-gioi-service) · **2. Distributed transactions: 2PC, saga, outbox**

:::summary
```mermaid
flowchart LR
  subgraph Tx["Local transaction"]
    W1["Debit account A"] --> W2["INSERT outbox"]
    W2 --> W3["Commit"]
  end
  W3 --> RL["Relay reads the outbox"]
  RL --> MQ[["Message queue"]]
  MQ --> CB["Service B: credit, record processed_id"]
```

- A transaction's main goal is **atomicity**; concurrent distributed transactions almost always lose **isolation**.
- 2PC gives strong consistency on the happy path, but holds locks through both phases and blocks when the coordinator dies.
- A saga is a chain of local transactions with compensations on failure; it needs idempotency and countermeasures for missing isolation.
- The **pivot** is the step after which success is certain: before it everything must be compensable, after it everything retries until done.
- An outbox doesn't "solve distributed transactions"; it solves **dual writes** (writing the DB and sending a message together).

**Read on if:** one of your operations touches two databases, or a database and a broker.
:::

::::sheet
### What ACID keeps across services
Inside one database you get full ACID. Across services we try to keep **atomicity** (all or nothing); **isolation** is mostly lost because each step commits locally at once.

- Atomicity: the main goal of a distributed transaction
- Consistency, durability: each local transaction handles its part
- Isolation: other sagas see half-done state
- ACID-C isn't CAP-C (reads see the latest write)

### Two-phase commit
A **coordinator** asks every party "can you prepare"; only when all say yes does it say "commit". Consistent on the happy path, but locks are held for both phases.

```mermaid
sequenceDiagram
  participant TM as Coordinator
  participant A as Service A
  participant B as Service B
  TM->>A: prepare
  TM->>B: prepare
  A-->>TM: yes (holds locks)
  B-->>TM: yes (holds locks)
  TM->>B: commit
  TM->>A: commit
```

### The consistency ladder
Further down the ladder means fewer global locks and more concurrency, but the app does more work and lives with **eventual consistency** for longer.

| Model | How | Fits |
| --- | --- | --- |
| 2PC / XA | Prepare, then commit | Few parties, low load |
| TCC | Try, Confirm, Cancel | Reserving money, stock, seats |
| Saga | Local transactions + compensation | Many steps, many services |

### Sagas and the pivot transaction
A saga is a chain of local transactions; on failure it runs **compensations** backwards. The **pivot** is the step after which the saga will surely finish, such as `authorizeCreditCard()`.

```mermaid
flowchart TD
  A["createOrder: compensatable"] --> B["createTicket: compensatable"]
  B --> C{"authorizeCreditCard: pivot"}
  C -->|fails| D["Compensate: rejectTicket, rejectOrder"]
  C -->|succeeds| E["approveTicket, approveOrder"]
  E --> F["Retry until done"]
```

### Making up for missing isolation
Other sagas read or overwrite half-done state. Counter it with design-level **countermeasures**; orchestration suits many steps, choreography suits 2–3.

- Semantic lock: `APPROVAL_PENDING`, other sagas fail and retry
- Version: `UPDATE ... WHERE version = ?`
- Reorder: put risk-increasing steps after the pivot
- Re-read before writing; if changed, start over

### What the outbox solves
The **transactional outbox** solves **dual write**: writing the DB and sending a message. The message goes into an `outbox` table in the same transaction, a relay sends it later; the receiver must be idempotent.

```sql
BEGIN;
UPDATE account SET balance = balance - 30
 WHERE id = 'A';
INSERT INTO outbox (id, topic, payload)
VALUES (:msgId, 'transfer', :json);
COMMIT;
-- a relay reads outbox, sends to the queue
```

### Remember
- The goal is correctness (atomicity), not more TPS.
- 2PC > AT > TCC > 2-phase message > saga.
- Before the pivot: compensatable; after it: retriable.
- Every step and every compensation must be idempotent.
### Interview points
- Downsides of 2PC? → Long-held locks, stuck if the coordinator dies.
- What's a pivot transaction? → Once it passes, the saga surely runs to the end.
- Is the outbox a distributed transaction? → No, it only solves dual write.
### Common mistakes
- Treating compensation as rollback: it's a new business transaction that can fail.
- Putting hard-to-undo steps (sending email) before the pivot.
- Thinking event sourcing or the outbox "solves distributed transactions".
::::

::::lab
**Task:** Add a transactional outbox to MiniWallet's `POST /transfers` (Phase 2): exactly one event per transfer, and two parallel relays never send one twice.

**Write yourself:** the outbox write, `OutboxRelay`, the test · **Agent may help with:** `V3__outbox_event.sql`, an in-memory `EventPublisher` (Kafka in Phase 3).

1. Create table `outbox_event(id, aggregate_id, event_type, payload, published_at)`, with a partial index on `published_at IS NULL`.
2. In `TransferService.transfer`, `INSERT` a `TransferCompleted` row in the same transaction.
3. Write `OutboxRelay.relayBatch(size)` `@Transactional`: select unsent rows `FOR UPDATE SKIP LOCKED`, publish, set `published_at`.
4. Run 100 transfers, compare the `transfer` and `outbox_event` row counts.
5. Two threads call `relayBatch(10)` at once until empty: count published events and duplicates.
6. Remove `FOR UPDATE SKIP LOCKED` and rerun step 5.

### What you should see
```text
after 100 transfers : transfer rows = 100, outbox rows = 100, published = 0
2 relays, SKIP LOCKED    : relay A sent 50, relay B sent 50 | published = 100, distinct = 100, duplicates = 0, unpublished left = 0
BREAK 2 relays, no FOR UPDATE : relay A sent 100, relay B sent 80 | published = 180, distinct = 100, duplicates = 80, unpublished left = 0
```

### Break it
Turn the outbox off, publish right inside `@Transactional`, then throw before commit: `transfer rows = 0`, A still has 1000.00, yet 1 event went out (a ghost event). Commit first, publish second, "crash" in between: A has 900.00, 0 events. With the outbox the row waits, and the relay sends exactly 1 event when it runs again.

### Questions the agent asks you
- The relay published, then crashed before commit: what must the consumer do?
- Only `FOR UPDATE`, no `SKIP LOCKED`: duplicates? What do you lose?
- Do two relays keep the order of one account's events?
::::

## 1. The problem

Placing an order must decrement stock in Inventory, charge in Payment and create the order in Order: three databases, no shared `BEGIN ... COMMIT`. The first version saves the order and then calls `kafka.send`: the broker fails 2 seconds after commit, and 340 saved orders never reach inventory to reserve stock.

## 2. Key idea

Across services we only try to keep **atomicity** (all or nothing). Each step commits locally right away, so other sagas see half-done state: **isolation** is gone. Fewer global locks mean better scaling, but the application does more work.

| Model | How | Use when | Don't use when |
| --- | --- | --- | --- |
| 2PC / XA | a coordinator, prepare then commit, locks held throughout | few participants, all XA-capable, low load | Kafka, Redis, partner APIs (no XA) |
| TCC | **Try** reserves, **Confirm** uses, **Cancel** releases | money, stock, seats | resources that can't be reserved |
| Saga | local transactions, compensating backwards on failure | many steps and services, eventual consistency is fine | you need immediate cross-service consistency |
| Outbox | the message goes into an `outbox` table in the same transaction, a relay publishes it | writing the DB and emitting events | treating it as a way to commit several services together |

### 2.1 How should saga steps be ordered?

- **Pivot**: make the step most likely to fail (payment) the pivot, or put it early.
- Hard-to-undo steps (emails, irreversible partner calls) go **after** the pivot and retry until done.
- **Compensation isn't rollback**: a refund is a new transaction that can fail and must be idempotent.
- Countermeasures for missing isolation: semantic locks (`APPROVAL_PENDING`), versioned updates, value-adding steps (loyalty points) after the pivot.
- 2–3 linear steps: **choreography** (each service listens to events). From 4–5 steps, with branches, timeouts or money to audit: **orchestration** (Temporal, Camunda). Put a `saga_id` on every event.

## 3. In Java

```java
@Transactional
public Order place(PlaceOrder cmd) {
    Order order = orders.save(Order.pending(cmd));                      // semantic lock: PENDING
    outbox.save(new OutboxEvent(order.id(), "OrderPlaced", toJson(order)));  // same transaction
    return order;                                                       // no kafka.send here
}

@Scheduled(fixedDelay = 500)
@Transactional                                                           // row locks are held until commit
void relay() {
    for (OutboxEvent e : outbox.findUnsent(100)) {                       // FOR UPDATE SKIP LOCKED
        kafka.send("orders", e.aggregateId(), e.payload()).join();       // at least once
        outbox.markSent(e.id());
    }
}

@KafkaListener(topics = "orders")
@Transactional
void onOrderPlaced(OrderPlaced evt) {
    if (!processed.insertIfAbsent(evt.eventId())) return;                // idempotent consumer
    inventory.reserve(evt.items());
}
```

The relay can send duplicates if it dies after `send` and before `markSent`, so consumers must be idempotent. Debezium reading the WAL/binlog replaces a hand-written relay. Other languages: the same pattern applies in Go and Node.js; Temporal has SDKs for Go, TypeScript and Java.

::::deep[Where 2PC blocks, and the three TCC traps]
- **2PC**: participants answer "yes" in prepare and then hold locks waiting for commit. If the coordinator dies now, they wait forever (blocking). Phase 2 doesn't happen at the same instant everywhere, so clients can still read inconsistent state between commits.
- **TCC trap 1, empty rollback**: Cancel arrives before Try ran (Try timed out in transit). Cancel must notice and do nothing.
- **TCC trap 2, hanging**: Try arrives **after** Cancel; it must be refused, or the resource stays reserved forever.
- **TCC trap 3, idempotency**: Confirm and Cancel may be called repeatedly.
- Distributed transactions don't make systems faster: the goal is correctness; TPS only rises when data is already split **and** contention is low.
::::

## 4. Working with AI

**Hand to AI:** a table of saga steps with compensations, outbox setup with Debezium, tests for failures at each step.

**Check yourself in AI-written code:**

- [ ] No `save()` followed by `kafka.send()` in one method without an outbox.
- [ ] Every step before the pivot has a compensation; every step after it has retries.
- [ ] All consumers and compensations are idempotent (a `processed_event` table).
- [ ] Irreversible partner calls come after the pivot and carry an idempotency key.
- [ ] Every event carries a `saga_id` and a trace id.

## 5. Exercises

### Exercise 1: Review the AI's order placement

The AI says "consistency is guaranteed because of `@Transactional`". List the ways data can diverge and fix it.

```java
@Transactional
public Order place(PlaceOrder cmd) {
    Order order = orders.save(Order.create(cmd));
    kafka.send("orders", order.id(), toJson(order));
    paymentClient.charge(order.id(), order.total());   // HTTP
    return order;
}
```

::::deep[Solution 1]
- `kafka.send` runs **before** commit: if commit fails the event is already out and inventory reserves stock for a nonexistent order. If commit succeeds and the broker fails, it's the reverse.
- `paymentClient.charge` inside the transaction: payment succeeds and then commit fails means money taken with no order; slow HTTP holds the connection and locks.
- Fix: save a `PENDING` order and an outbox row in one transaction; payment becomes a saga step (the pivot) run by an orchestrator or consumer with an idempotency key; the result comes back as an event that moves the order to `CONFIRMED` or triggers compensation.
::::

### Exercise 2: Design an order saga

Steps: create the order, reserve stock, charge, add loyalty points, create a shipment with a delivery partner (irreversible). Order them, mark the pivot and compensations, choose choreography or orchestration.

::::deep[Solution 2]
| # | Step | Compensation | Kind |
| --- | --- | --- | --- |
| 1 | Order: `PENDING` order (semantic lock) | `REJECTED` | compensable |
| 2 | Inventory: `reserved += qty` | release the reservation | compensable |
| 3 | Payment: charge | | **pivot** |
| 4 | Inventory: `reserved → sold` | | retry |
| 5 | Loyalty: add points (after the pivot, so they're never clawed back) | | retry |
| 6 | Shipping: create the shipment with an idempotency key | | retry |
| 7 | Order: `CONFIRMED` | | retry |

Seven steps with money and an external partner: choose **orchestration**. A user cancelling before the pivot makes the orchestrator compensate 2 then 1; after the pivot it's a separate refund flow.
::::

## Summary

- Across services only atomicity survives; isolation is lost.
- 2PC holds locks through two phases and blocks when the coordinator dies.
- Saga: local transactions + compensations; the pivot splits "compensable" from "retry until done".
- Compensation is a new transaction and must be idempotent.
- An outbox solves dual writes, not distributed transactions.

Further reading: [Service boundaries](/en/posts/microservices-ranh-gioi-service).

## Useful phrases for interviews

- "Across services we can aim for atomicity, but isolation is basically gone."
- "Two-phase commit holds locks across both phases, and it blocks if the coordinator dies after prepare."
- "Even with 2PC, a reader can see one side committed and the other not yet."
- "We modeled checkout as a saga with four local transactions."
- "A refund is the compensating transaction for a charge, not a rollback."
- "Payment is our pivot transaction, so every later step must be retriable."
- "APPROVAL_PENDING acts as a semantic lock on the order."
- "Orchestration keeps the saga state in one place; with choreography, each service just reacts to events."
- "The outbox pattern removes the dual-write problem; it doesn't make services commit together."
- "Distributed transactions are about correctness, not throughput."
