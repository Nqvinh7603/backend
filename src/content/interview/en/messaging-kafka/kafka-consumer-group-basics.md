---
title: "How do Kafka consumer groups work, and when does a rebalance happen?"
level: junior
access: pro
order: 230
subtopic: kafka-core
tags: [kafka, consumer-group, rebalance]
posts: [kafka-consumer-group-rebalance-va-liveness, kafka-vi-sao-nhanh-va-ben, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-rebalance-protocols, kafka-consumer-liveness-max-poll, queue-vs-pubsub-push-pull]
quiz:
  question: "A topic has 6 partitions and a group runs 8 consumers with the same `group.id`. What happens?"
  options:
    - "The 8 consumers split evenly, each getting 3/4 of a partition"
    - "6 consumers get one partition each, 2 consumers sit idle"
    - "Each consumer reads all 6 partitions, so each message goes to 8 places"
    - "Kafka creates 2 extra partitions to match the consumer count"
  answer: 1
  why: "Within a group each partition goes to only one consumer, so useful consumers max out at the partition count. One message reaching many places is what happens across different groups."
  wrong:
    - "A partition cannot be split. Each one is assigned whole to exactly one consumer in the group."
    - "That is what 8 different groups would do. With the same `group.id`, each message reaches one consumer."
    - "Kafka never changes the partition count to match consumers. Adding partitions is a manual step."
---

## Short answer

Consumers with the **same `group.id`** split partitions: **each partition goes to one consumer** in the group. So useful consumers **never exceed the partition count**; extras **sit idle**.

```mermaid
flowchart LR
  subgraph T["Topic orders"]
    P0["P0"]
    P1["P1"]
    P2["P2"]
  end
  subgraph G["Group billing"]
    C1["Consumer 1"]
    C2["Consumer 2"]
    C3["Consumer 3"]
    C4["Consumer 4: idle"]
  end
  P0 --> C1
  P1 --> C2
  P2 --> C3
  T -.->|"reads independently"| A["Group analytics: 1 consumer"]
```

**3 points to say:**

1. One consumer per partition in a group.
2. Different groups read independently.
3. Rebalance when membership changes.

## 1. What does assignment look like?

Like checkout counters: each counter has one cashier. With 6 counters and 8 staff, 2 stand around.

- 6 partitions, 3 consumers: 2 partitions each.
- 6 partitions, 8 consumers: 6 work, 2 idle. Kafka never adds partitions by itself.

## 2. Two services share a `group.id`?

They **split** the messages: each message reaches only one of them. Each application needs **its own `group.id`**; each group keeps its own offsets, so each gets every message.

## 3. What is a rebalance, and what does it cost?

A **rebalance** reassigns partitions when a consumer joins or leaves, misses heartbeats, exceeds `max.poll.interval.ms`, or the topic gains partitions.

- The **eager** protocol stops the whole group while reassigning.
- **Cooperative** and **KIP-848** move only what must move.

## Follow-up questions

- **Fewer rebalances on deploy?** `group.instance.id` (static membership) plus the cooperative assignor.
- **What do constant rebalances signal?** Usually consumers too slow and considered dead.
- **Trap:** "More consumers always means faster." It's capped by the partition count.
