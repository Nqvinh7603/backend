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

In a queue, each message is handled by one consumer, which is how you share work. In pub/sub, every subscriber gets a copy, which is how you tell many parties something. Kafka does both: it shares work inside a group and gives each group everything.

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

## 1. Each service needs its own `group.id`

Stock went down for an order but the customer got no email. The config shows the email, inventory and analytics services all using the same `group.id`. Kafka treats them as one group and splits the partitions among them, so each `OrderPlaced` event reaches only one service. If an order lands in inventory's partition, the email service never sees it.

Give each service its own `group.id` and every group reads every event. To speed up the email service, add instances with the same `group.id`; they split the partitions between them.

## 2. Push, pull and backpressure

RabbitMQ usually pushes messages as soon as they arrive, so latency is low. With a slow consumer they pile up on its side, and you have to set a prefetch limit.

A Kafka consumer pulls. When processing is slow it calls `poll()` less often and the rest stays on the broker, so backpressure is built in.

## 3. Commands versus events

`ChargePayment` is a command: it asks exactly one party to do something, and that party may refuse. It fits a queue, and the receiver owns the schema.

`OrderPlaced` is an event: it already happened, and anyone interested can listen. It fits pub/sub, and the publisher owns the schema.

## Follow-up questions

- **What should an event contain?** Enough data that consumers needn't call back, or just an id, which is smaller but ties them more to the publisher.
- **Do you send the event three times for three services?** No, each group reads everything itself. Sending three times only creates duplicates.
- **Trap:** Calling Kafka "just pub/sub" is half an answer. The next question will be why adding instances to one group spreads the load.
