---
title: "What is a message broker, what problems does it solve, and what does adding one cost you?"
level: junior
access: free
order: 110
subtopic: messaging-basics
tags: [message-broker, async, architecture]
posts: [message-broker-va-cach-chon]
related: [queue-vs-pubsub-push-pull, kafka-vs-rabbitmq-choosing-broker, messaging-delivery-semantics]
quiz:
  question: "A flash sale brings 10,000 orders/second, but the order service handles only 2,000/second. What does a message broker in between do?"
  options:
    - "Speeds the service up to 10,000 orders/second"
    - "Queues orders so consumers process a steady 2,000/second instead of crashing"
    - "Merges 5 orders into 1 to lighten the service"
    - "Rejects the 8,000 excess orders at the broker"
  answer: 1
  why: "A broker levels load: it holds the excess so consumers work at their own pace, at the cost of later results (eventual consistency). It does not make the service faster or reject orders itself."
---

## Short answer

A **message broker** sits in the middle, **receiving, storing, then delivering** messages from producers to consumers: it **decouples services**, **absorbs spikes**, enables **async** processing and **fan-out**. The cost: one more distributed system to run, **eventual consistency**, duplicate or out-of-order messages.

```mermaid
flowchart TD
  O["order-service"] -->|"OrderPlaced"| B["Broker stores message"]
  B --> I["inventory"]
  B --> P["payment"]
  B -->|"down? delivered later"| E["email-service"]
```

**3 points to say:**

1. Decoupling **in time** (orders still accepted while a receiver is down) and **in receivers** (fan-out without knowing who listens).
2. **Load leveling**: 10K orders/second in a flash sale get queued, consumers work through 2K/second instead of crashing.
3. The price: **operations, eventual consistency, duplicates, ordering, dual write**; for small volumes use **a job table in the DB**, when you need the result now **call synchronously**.

## 1. What does a broker give you?

- **Temporal decoupling**: the order service still takes orders while the email service is down; emails go out when it recovers.
- **Load leveling**: 10K orders/second in a flash sale are queued, and consumers process a steady 2K/second instead of collapsing.
- **Fan-out**: `OrderPlaced` reaches inventory, payment and analytics without the producer knowing how many listen.
- **Lower user-facing latency**: respond immediately, do the slow work in the background.

## 2. What do you pay for it?

| Cost | Real consequence |
|---|---|
| Operations | A broker cluster to monitor, upgrade, size disks for, secure |
| Eventual consistency | Users may see stale state for seconds |
| At-least-once | Consumers must be idempotent |
| Ordering | Only within a partition/queue |
| Dual writes | DB write and publish aren't atomic; you need an outbox |
| Observability | Tracing across async hops, lag monitoring, DLQs |

## 3. When don't you need a broker?

- **A few background jobs at low volume**: a DB job table (`SELECT ... FOR UPDATE SKIP LOCKED`) may suffice, sharing a transaction with the business data.
- **The caller needs the result now** to answer the user: call synchronously.

## Follow-up questions

- **How do you make the answer convincing?** Always give a business example (placing orders, sending notifications), and state the costs before the benefits: it shows you've actually run one.
- **Trap:** "Adding a broker makes the system fault-tolerant." It just turns failures into other forms: duplicates, delays, reordering.
