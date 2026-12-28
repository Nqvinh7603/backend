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

Consumers with the same `group.id` divide the partitions, and each partition goes to one consumer in the group. Consumers beyond the partition count sit idle. A rebalance divides them again when the members or the partition count change.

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

## 1. Useful consumers are capped at the partition count

Take a topic with 6 partitions. With 3 consumers, each holds 2 partitions. Go to 6 and each holds 1, which can double throughput if the DB behind them keeps up. Start 2 more and they are given nothing.

A partition can't be cut in half, because its message order depends on a single consumer in the group reading it. Kafka won't create more partitions either; adding them is a command you run yourself.

## 2. Each application needs its own `group.id`

If billing and analytics share a `group.id` by mistake, Kafka treats the two services as one group and splits the messages between them. Any order that lands in a partition held by analytics is never seen by billing, and nothing logs an error.

Give each application its own `group.id`. Every group keeps its own offsets, so both receive every message.

## 3. When Kafka rebalances a consumer group

A rebalance happens when:

- A consumer joins or leaves the group, for example during a deploy.
- A consumer stops sending heartbeats.
- Two `poll()` calls are further apart than `max.poll.interval.ms`, 5 minutes by default.
- The topic gains partitions.

The older eager style makes the whole group give up its partitions before dividing again, so every consumer stops. The cooperative style and the newer KIP-848 protocol move only the partitions that change owner.

## Follow-up questions

- **Fewer rebalances on deploy?** Give each instance a fixed `group.instance.id`. If it comes back before the session timeout, it gets its old partitions.
- **What do constant rebalances signal?** Usually one `poll()` batch takes too long, so the consumer is removed, rejoins and is removed again.
- **Trap:** Adding consumers whenever things are slow. Once they match the partition count, a new one only costs you a machine and triggers another rebalance.
