---
title: "How do point-to-point queues differ from pub/sub, push from pull, and events from commands?"
level: junior
access: free
order: 120
subtopic: messaging-basics
tags: [queue, pub-sub, messaging-patterns]
posts: [message-broker-va-cach-chon]
related: [why-message-broker, kafka-consumer-group-basics, kafka-vs-rabbitmq-choosing-broker]
quiz:
  question: "An `OrderPlaced` event must reach the email, inventory and analytics services, and each must process every event. How do you set this up in Kafka?"
  options:
    - "All three services share one `group.id`"
    - "Create three partitions, one per service"
    - "Each service uses its own `group.id`"
    - "Send the event three times, each with a different key"
  answer: 2
  why: "Kafka is a queue within a group and pub/sub across groups: each group gets every event. With one shared group the three services split the partitions, so each event reaches only one service."
---

## Short answer

**Queue**: each message is handled by **exactly one consumer**, to **share work**; **pub/sub**: **every subscriber gets a copy**, to **broadcast events**. **Push** means the broker sends (RabbitMQ), **pull** means the consumer fetches (Kafka); a **command** is "do X", an **event** is "X happened".

```mermaid
flowchart TD
  E["Event OrderPlaced"] --> T["Topic orders"]
  T -->|"pub/sub across groups"| G1["Group inventory"]
  T --> G2["Group email"]
  G1 -->|"queue within group"| C1["Only one consumer gets it"]
```

**3 points to say:**

1. **Queues share work**, **pub/sub broadcasts**; Kafka is **a queue within a group, pub/sub across groups**.
2. **Push** has low latency but needs prefetch limits; **pull** has **natural backpressure**: slow consumers simply fetch slower.
3. A **command** (one receiver, may be rejected) differs from an **event** (a fact that happened, many receivers): it decides topic/queue and who owns the schema.

## 1. Is Kafka a queue or pub/sub?

**Both.**

- **Within one consumer group**: each partition is read by one consumer, like a **queue**.
- **Across groups**: each group reads the whole topic independently, like **pub/sub**.
- Messages aren't deleted on read, so **a new group doesn't affect existing ones**.

## 2. How do push and pull differ?

| Aspect | Push | Pull |
|---|---|---|
| Latency | Low, immediate | Depends on the poll interval (long polling helps) |
| Backpressure | Needs prefetch/QoS so consumers aren't flooded | Natural: slow consumers pull slowly |
| Batching | Harder | Easy, fetch many records at once |
| Example | RabbitMQ (`basic.qos` prefetch) | Kafka `poll()`, SQS |

## 3. How do commands, events and responses differ?

| Type | Example | Traits |
|---|---|---|
| Command | `ChargePayment` | One receiver, the sender wants it done, can be refused; imperative name |
| Event | `PaymentCharged` | A fact that happened, can't be refused, many receivers; past-tense name |
| Response | The result of a command | Usually via a reply queue with a correlation id |

Events reduce coupling; but if a service emits an event and really **waits for the other side to act**, it's **a disguised command**.

## Follow-up questions

- **What should an event contain?** Enough data that consumers don't call back (event-carried state), or just an id (notification)? A trade-off between size and coupling.
- **What does long polling buy?** Fewer empty requests and lower latency for pull.
- **Trap:** "Kafka is just pub/sub." Consumer groups make it a work queue within each group.
