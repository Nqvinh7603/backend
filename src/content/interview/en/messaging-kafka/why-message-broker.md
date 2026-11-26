---
title: "What is a message broker, what problems does it solve, and what does adding one cost you?"
level: junior
access: free
order: 10
tags: [message-broker, async, architecture]
posts: [message-broker-va-cach-chon]
related: [queue-vs-pubsub-push-pull, kafka-vs-rabbitmq-choosing-broker, messaging-delivery-semantics]
---

## Short answer

A message broker is a middle component that accepts messages from producers, stores them briefly or for a long time, and delivers them to consumers. It decouples services (they need not know each other or be up at the same time), absorbs traffic spikes, enables async processing and fans one event out to many parties. The price is another distributed system to operate, eventual consistency, duplicate/out-of-order messages and harder debugging.

## Deep dive

### Main benefits

- Temporal decoupling: order-service still accepts orders while email-service is down; emails go out when it recovers.
- Load levelling: 10K orders/s during a flash sale are queued and consumers process a steady 2K/s instead of collapsing.
- Fan-out: an `OrderPlaced` event reaches inventory, payment and analytics without the producer knowing how many listeners exist.
- Lower user-facing latency: reply immediately, do the slow part in the background.

### The cost

| Cost | Real-world effect |
|---|---|
| Operations | A broker cluster to monitor, upgrade, size disks for, secure |
| Eventual consistency | Users may see stale state for seconds |
| At-least-once | Consumers must be idempotent |
| Ordering | Only guaranteed within a partition/queue |
| Dual write | DB write and publish are not atomic; needs an outbox |
| Observability | Tracing across async hops, lag monitoring, DLQs |

If you only need a few low-volume background jobs, a job table in the DB (`SELECT ... FOR UPDATE SKIP LOCKED`) may be enough, and it shares a transaction with your business data.

## Tips & follow-ups

- Always give a concrete business example (placing an order, sending notifications) rather than a bare definition.
- Follow-up: when not to use a broker? When the caller needs the result right away to answer the user, call synchronously.
- Senior point: naming the costs before the benefits shows you have actually run one.
- **Common misconception:** adding a broker makes the system "fault tolerant" by itself. It just turns failures into other shapes (duplicates, delays, divergence).
