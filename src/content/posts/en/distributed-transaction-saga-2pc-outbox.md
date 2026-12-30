---
title: "Distributed transactions: 2PC, TCC, saga, pivot transactions and the transactional outbox"
description: "One order touches three databases, and there is no COMMIT that covers all of them. Going through 2PC, TCC and then sagas shows what each one costs, which step should come before which, and what part of the story an outbox takes care of."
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
Once an operation touches several services, there is no shared rollback any more. The usual answer is a saga: each service commits its own part, and when a step fails, compensating steps undo the ones before it. Put the step most likely to fail early and the ones you can't take back at the end. An outbox only makes sure that saving data and sending a message happen together, so it is one piece of a saga.
:::

::::sheet
### ACID in a distributed transaction
Inside one database, a transaction has full ACID. Across services we try to keep atomicity, but isolation is mostly lost because each step commits right away.

- Atomicity is the main goal of a distributed transaction.
- Each local transaction handles its own consistency and durability.
- Without isolation, other sagas can see half-done data.
- The C in CAP means reads see the latest write, unlike ACID's C.

### Two-phase commit (2PC)
A coordinator asks every party if it is ready and orders the commit only when all say yes. They must hold their locks while waiting.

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

### 2PC, TCC and saga compared
From 2PC to saga, the system holds fewer locks and handles more concurrency. In return the app does more work, and data stays out of sync for longer.

| Model | How | Fits |
| --- | --- | --- |
| 2PC / XA | Prepare, then commit | Few databases, low load |
| TCC | Try, Confirm, Cancel | Reserving money, stock, seats |
| Saga | Local transactions and compensations | Many steps, many services |

### Sagas and the pivot transaction
A **saga** is a chain of local transactions; if a step fails, **compensations** run for the earlier ones. The **pivot** is the step after which the saga must run to the end.

```mermaid
flowchart TD
  A["createOrder: compensatable"] --> B["createTicket: compensatable"]
  B --> C{"authorizeCreditCard: pivot"}
  C -->|fails| D["Compensate: rejectTicket, rejectOrder"]
  C -->|succeeds| E["approveTicket, approveOrder"]
  E --> F["Retry until done"]
```

### Handling missing isolation in a saga
Another saga can read or overwrite half-done data, so the design must prevent it.

- A semantic lock keeps the order `PENDING`, and other flows wait.
- A version column detects overwrites: `UPDATE ... WHERE version = ?`.
- Hard-to-undo steps like loyalty points go after the pivot.
- Re-read before writing; if the data changed, start over.

### The transactional outbox solves dual write
Saving to a database and sending a message are two writes, and one can fail. A **transactional outbox** stores the message in a table in the same transaction, and a relay sends it later.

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
- Distributed transactions keep data correct; they don't raise TPS.
- Consistency gets weaker from 2PC to TCC to saga.
- Steps before the pivot can be compensated; steps after it can be retried.
- Every step, compensation and consumer must be idempotent.
### Interview points
- What are the downsides of 2PC? → It holds locks for long and blocks if the coordinator dies.
- What is a pivot transaction? → The step after which the saga must run to the end.
- Is the outbox a distributed transaction? → No, it only solves dual write.
### Common mistakes
- Treating compensation as a rollback, when it is a new transaction that can fail.
- Putting steps you can't take back, like sending email, before the pivot.
- Thinking an outbox alone can replace a saga.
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

Placing an order takes three jobs in three services, each with its own database: Order creates the order, Inventory takes the stock, Payment takes the money. The first version saved the order and then called `kafka.send` to tell Inventory. One day the broker had trouble right after the commit, and 340 orders sat in the database while the warehouse never heard about them. Customers paid, and only at packing time did anyone find out the stock was gone.

## Two-phase commit (2PC) across several databases

**2PC builds one shared transaction across databases, but locks are held during the wait and can get stuck if the coordinator dies.**

1. A coordinator asks each database "are you ready".
2. A database that says "ready" holds its locks and waits. If the coordinator dies now, the locks aren't released.
3. Once everyone is ready, the coordinator gives the order to commit.

The more participants, the more locks wait for each other. Kafka, Redis and a bank's API can't take part. Only consider 2PC for two or three databases that all support XA, under a light load.

## TCC: Try reserves, then Confirm or Cancel

**TCC suits things you can reserve, such as wallet money, plane seats or stock. In return, every service has three functions to write.**

| Function | Job | When messages arrive out of order |
| --- | --- | --- |
| Try | Reserve | After its Cancel, it must be refused, or the reservation is held forever |
| Confirm | Use the reservation when everyone succeeded | |
| Cancel | Release it when someone didn't | If Try never ran, it must not give back what was never held |

The lock lives in a business column such as `reserved`, so no database transaction stays open.

## Saga: local transactions, compensations and the pivot

**In a saga, each service commits its own part right away, and a failure runs compensating steps in reverse. Most order flows use this.**

The pivot is the step after which the saga has to run to the end, usually the payment for an order. Arrange the steps around it:

| Position | What goes there |
| --- | --- |
| Before the pivot | Things you can release, such as reserved stock |
| After the pivot | Things certain to work if you retry enough, and things you can't take back, such as emails, shipments and loyalty points |

- A compensation is a new transaction: a refund leaves two lines on the statement, and it can fail and need retrying.
- Others can see a half-done order. Give it the status `PENDING` from the start, and make other flows wait until it leaves that status.

| How the next step starts | When to use it |
| --- | --- |
| Choreography: each service listens for events and acts | Two or three steps in a straight line |
| Orchestration: one place keeps the state and directs, written yourself or with Temporal or Camunda | More steps, branches or timeouts. There is one place to look for a stuck order |

## Transactional outbox: save the order and event together

**Write the event to a table in the same transaction as the order, and let another process send it. A saved order never loses its event.**

Every saga that runs on messages needs this at each step, because each step writes to two places, the database and the broker.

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

`relay` can die after sending and before marking the row, and then it sends again. So the consumer has to check whether it already handled that `eventId`. Calling a compensation twice must also give the same result as once.

An outbox only makes sure the event isn't lost. Cancelling the order when stock runs out and refunding money are still the saga's job.

## Exercises

### Exercise 1: Find the Kafka and HTTP bugs in @Transactional

An AI wrote this order function and said it was "consistent, because it has @Transactional". List the ways the data can drift apart, then fix it.

```java
@Transactional
public Order place(PlaceOrder cmd) {
    Order order = orders.save(Order.create(cmd));
    kafka.send("orders", order.id(), toJson(order));
    paymentClient.charge(order.id(), order.total());   // HTTP
    return order;
}
```

::::deep[Solution to Exercise 1]
`kafka.send` runs before the commit. If the commit fails, the event has already gone and the warehouse reserves stock for an order that doesn't exist. The other way round, if the commit succeeds and the broker fails, the warehouse never learns about the order.

`paymentClient.charge` sits inside the transaction. If the charge succeeds and the commit fails, the customer has paid and has no order. Slow HTTP also holds the connection and the transaction's locks the whole time.

The fix: inside the transaction, save only a `PENDING` order and an outbox row. Charging becomes a separate step of the saga and carries an idempotency key. The result comes back as an event, and the order moves to `CONFIRMED` or the compensations run.
::::

### Exercise 2: Order the steps and pick the pivot of an order saga

There are five jobs: create the order, reserve stock, charge, add loyalty points, and create a shipment with a delivery partner (which can't be cancelled once created). Put them in order, mark the pivot and each step's compensation, and choose choreography or orchestration.

::::deep[Solution to Exercise 2]
| # | Step | Compensation | Kind |
| --- | --- | --- | --- |
| 1 | Order: `PENDING` order | `REJECTED` | compensable |
| 2 | Inventory: `reserved += qty` | release the reservation | compensable |
| 3 | Payment: charge | | pivot |
| 4 | Inventory: `reserved → sold` | | retry until done |
| 5 | Loyalty: add points | | retry until done |
| 6 | Shipping: create the shipment with an idempotency key | | retry until done |
| 7 | Order: `CONFIRMED` | | retry until done |

Five jobs become seven steps because the stock and the order are each touched twice. There is money and an outside partner, so choose orchestration. If the customer cancels before step 3, compensate step 2 and then step 1. After step 3 it becomes a separate refund flow.
::::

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
