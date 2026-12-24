---
title: "What is a message broker, what problems does it solve, and what does adding one cost you?"
level: junior
access: free
order: 110
subtopic: messaging-basics
tags: [message-broker, async, architecture, rabbitmq]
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
  wrong:
    - "A broker does not make the service faster. It still handles 2,000 orders a second while the rest wait in the queue."
    - "A broker delivers each message as it is; it does not merge several orders into one."
    - "A broker stores the excess for later instead of rejecting it. Turning requests away is a rate limiter's job."
---

## Short answer

A **message broker** sits in the middle, **receiving, storing and delivering** messages: it **decouples services**, **absorbs traffic spikes**, enables **async** work and fan-out to many parties. The price: one more system to run, and data that **updates later**.

```mermaid
flowchart TB
  P["Order API: 10,000 orders/s"] -->|"publish, no waiting"| Q
  subgraph B["Broker"]
    Q["orders: buffers 50,000 messages"]
  end
  Q -->|"steady 2,000/s"| C1["Payment service"]
  Q -->|"own copy"| C2["Notification service"]
  C1 -.->|"ack after processing"| Q
```

**3 points to say:**

1. Decoupled in time and in receivers.
2. Absorb load instead of crashing.
3. The price: duplicates, delay, operations.

## 1. What does a broker give you?

Like a laundry's drop-off counter: customers leave clothes and go home, and the shop washes at its machines' pace. A rush means a queue of orders, not burnt-out machines.

- **Decoupled in time**: orders are accepted even if the processor is down.
- **Decoupled receivers**: add listeners without changing the producer.
- **Load leveling**: 10,000 orders/s are queued and the consumer handles a steady 2,000/s. The broker doesn't make the service faster or reject orders.

## 2. What is the price?

- Another distributed system to operate and monitor.
- Results arrive **later** (eventual consistency).
- Messages can be **duplicated** or **reordered**; DB writes and sends can diverge (needs an outbox).

## 3. When don't you need a broker?

- Low traffic: a **job table in the DB** is enough.
- The caller needs the result now: **call synchronously**.

## Follow-up questions

- **How do you answer convincingly?** Give a business example, and state the cost before the benefit.
- **Which broker?** Replay and high volume: Kafka; routing and task queues: RabbitMQ.
- **Trap:** "Adding a broker makes the system fault-tolerant." It just turns failures into other forms: duplicates, delay, reordering.
