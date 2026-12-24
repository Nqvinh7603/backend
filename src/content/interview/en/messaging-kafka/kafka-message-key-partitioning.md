---
title: "How does Kafka choose a record's partition, and what goes wrong when you change a live topic's partition count?"
level: junior
access: pro
order: 220
subtopic: kafka-core
tags: [kafka, partitioning, message-key]
posts: [kafka-producer-ben-trong, kafka-vi-sao-nhanh-va-ben, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-topic-partition-offset, kafka-ordering-guarantees, kafka-partition-count-sizing]
quiz:
  question: "A topic has 6 partitions keyed by `orderId`, and per-order ordering works. The team grows it to 12 partitions. What is the effect?"
  options:
    - "None, Kafka moves old data to match the new mapping"
    - "Keys keep their old partition since Kafka remembers each key's mapping"
    - "Many keys move to another partition, so ordering can break during the switch"
    - "It cannot be done, the partition count is fixed at creation"
  answer: 2
  why: "Partition = `murmur2(key) % N`, so changing N changes the mapping, and old data is not moved. The partition count can grow but never shrink."
  wrong:
    - "Kafka does not move records already written. Old data stays in its old partition."
    - "Kafka stores no mapping. The partition is recomputed from the key hash and the new partition count."
    - "The partition count can be raised on a live topic. Only lowering it is impossible."
---

## Short answer

A record **with a key** goes to partition **`murmur2(key) % N`**: same key, same partition, so **order is kept**. Without a key records are batched together and **order isn't kept**. Adding partitions **moves keys**.

```mermaid
flowchart LR
  A["order-7: created"] -->|"murmur2 mod 3 = 1"| P1
  B["order-7: paid"] -->|"same key"| P1
  C["order-6: created"] -->|"mod 3 = 0"| P0
  N["Record without key"] -->|"sticky, fills a batch"| P2
  subgraph T["Topic orders, 3 partitions"]
    P0["P0"]
    P1["P1: created, paid in order"]
    P2["P2"]
  end
```

**3 points to say:**

1. Same key keeps order.
2. More partitions remap keys.
3. Partition count can't shrink.

## 1. What does adding partitions do?

Like sorting mail by `house number % 6` into 6 slots. Switch to 12 slots and many houses move to new slots, while old mail stays where it was.

- 6 to 12 partitions: many keys move to new partitions, and old data is **not moved**.
- During the switch, a new event for an order can be processed before an older one still in its old partition: **order breaks**.

## 2. How do you grow more safely?

- Choose **extra partitions from the start** so you never need to grow.
- If you must change: create a **new topic**, stop producers, let consumers drain the old topic, then switch.
- Reducing partitions also needs a new topic.

## 3. What if one key is very hot?

All its messages go to one partition. Key by the **unit that needs ordering** (`orderId`), not low-cardinality fields like `country`; salt a hot key if ordering isn't required.

## Follow-up questions

- **Does a null key keep order?** No; the sticky partitioner only optimizes batches.
- **Can you write your own partitioner?** Yes, but every producer must use the same one.
- **Trap:** "Adding partitions is safe and changes nothing." It changes the key-to-partition mapping.
