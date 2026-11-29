---
title: "How do point-to-point queues differ from pub/sub, push from pull, and events from commands?"
level: junior
access: free
order: 120
subtopic: messaging-basics
tags: [queue, pub-sub, messaging-patterns]
posts: [message-broker-va-cach-chon]
related: [why-message-broker, kafka-consumer-group-basics, kafka-vs-rabbitmq-choosing-broker]
---

## Short answer

**Queue**: each message is handled by **exactly one consumer** in a group, used to **share work**. **Pub/sub**: **every subscriber gets a copy** of every message, used to **broadcast events**. **Push**: the broker actively delivers to consumers (RabbitMQ). **Pull**: consumers fetch at their own pace (Kafka). A **command** is "please do X" sent to one party; an **event** is "X happened" for whoever cares.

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

## Summary

- Queues share work; pub/sub broadcasts.
- Kafka: a queue within a group, pub/sub across groups.
- Push has low latency; pull has natural backpressure.
- Command: "please do"; event: "it happened".
- The distinction guides topic/queue choice and schema ownership.

## Follow-up questions

- **What should an event contain?** Enough data that consumers don't call back (event-carried state), or just an id (notification)? A trade-off between size and coupling.
- **What does long polling buy?** Fewer empty requests and lower latency for pull.
- **Trap:** "Kafka is just pub/sub." Consumer groups make it a work queue within each group.
