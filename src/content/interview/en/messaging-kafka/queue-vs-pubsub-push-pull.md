---
title: "How do point-to-point queues differ from pub/sub, push from pull, and events from commands?"
level: junior
access: free
order: 120
subtopic: messaging-basics
tags: [queue, pub-sub, messaging-patterns, rabbitmq]
posts: [message-broker-va-cach-chon, rabbitmq-exchange-queue-routing]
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
  wrong:
    - "In one shared group the three services split the partitions, so each event reaches only one of them."
    - "Each partition holds a different part of the events. A service reading one partition sees only about a third."
    - "The key only decides which partition a record lands in, not who reads it. Sending three times just makes three duplicates."
---

## Short answer

**Queue**: each message is processed by **only one consumer**, to **share work**. **Pub/sub**: **every subscriber gets a copy**, to **broadcast events**. Kafka is a queue within a group and pub/sub across groups.

```mermaid
flowchart LR
  subgraph Q["Queue: one message, one consumer"]
    J["Queue jobs"] -->|"push m1"| W1["Worker 1"]
    J -->|"push m2"| W2["Worker 2"]
  end
  subgraph S["Pub/sub: one copy per group"]
    T["Topic OrderPlaced: P0, P1"] -->|"pull P0"| E1["Group email: consumer 1"]
    T -->|"pull P1"| E2["Group email: consumer 2"]
    T -->|"pull P0, P1"| K["Group warehouse"]
  end
```

**3 points to say:**

1. Queues share work, pub/sub broadcasts.
2. Pull has built-in backpressure.
3. Commands differ from events.

## 1. Is Kafka a queue or pub/sub?

Like a building's PA system: every room (group) hears every announcement; within a room, people split the assigned tasks.

- Email, warehouse and analytics each need every event: **one `group.id` per service**.
- Sharing one group, the three services split partitions and each event reaches only one.

## 2. How do push and pull differ?

| | Push (RabbitMQ) | Pull (Kafka) |
|---|---|---|
| Who acts | broker pushes | consumer pulls |
| Latency | low | depends on poll cycle |
| Slow consumer | needs a prefetch limit | just pulls slower |

Pull has **natural backpressure**: slow consumers fetch less. Long polling cuts empty requests.

## 3. How do commands and events differ?

- **Command**: "do X", sent to **one** party, may be rejected.
- **Event**: "X happened", a done fact, heard by **many**.

The difference decides queue versus topic, and who owns the schema.

## Follow-up questions

- **What should an event contain?** Enough data so consumers needn't call back, or just an id; a trade-off of size versus coupling.
- **Send the event three times with different keys?** No need: each group reads everything itself.
- **Trap:** "Kafka is just pub/sub." Consumer groups make it a work queue within each group.
