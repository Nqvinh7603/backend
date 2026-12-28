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

A record with a key goes to partition `murmur2(key) % N`, so the same key always lands in the same partition and stays in order. Records without a key are grouped by batch and have no order. Adding partitions moves many keys.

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

## 1. `send()` works out the partition in the producer

```java
producer.send(new ProducerRecord<>("orders", "order-7", event));
```

The producer hashes `order-7` with murmur2, takes the remainder by the partition count and sends the record straight there. Kafka keeps no table of which key lives where; it is recomputed every time. Leave the key out and the producer fills a batch for one partition before switching to another.

## 2. Adding partitions changes the key mapping

Say a key hashes to 19. With 6 partitions it goes to P1, with 12 it goes to P7. On average about half the keys move like this.

The old records stay in P1. If P1's consumer is behind, the `paid` event in P7 can be processed before the `created` event.

Avoid it if you can by creating the topic with spare partitions. If you have to change and still need order, go step by step:

1. Create a new topic with the partition count you want.
2. Stop the producers and let consumers finish the old topic.
3. Move both to the new topic.

Reducing the partition count takes the same route.

## 3. A hot key overloads one partition

With `country` as the key, nearly all domestic orders land in one partition, and more consumers won't help. Key by whatever needs ordering, such as `orderId`. If a hot key doesn't need order, add a suffix (a salt) to spread it out.

## Follow-up questions

- **Does a `null` key keep order?** No. The sticky partitioner only cares about full batches.
- **Can you write your own partitioner?** Yes, but every producer writing to the topic must compute it the same way.
- **Trap:** Adding partitions to a keyed topic and calling it done. The command succeeds with no error, while ordering breaks for orders still in progress.
