---
title: "How do you choose the partition count for a new topic, and should you just create lots of partitions to be safe?"
level: senior
access: max
order: 250
subtopic: kafka-core
tier: extended
tags: [kafka, partitions, capacity-planning]
posts: [cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-message-key-partitioning, kafka-consumer-lag-scaling, kafka-isr-high-watermark-durability]
quiz:
  question: "Target is 60 MB/s; one consumer handles 5 MB/s and one partition takes 10 MB/s of writes. What is the minimum partition count, before the growth factor?"
  options:
    - "6, based on one partition's capacity"
    - "12, based on one consumer's capacity"
    - "60, one partition per MB/s"
    - "18, adding the two numbers 6 and 12"
  answer: 1
  why: "Take the larger of throughput / partition capacity (6) and throughput / consumer capacity (12), since each partition has only one consumer in a group. Then apply the growth factor."
  wrong:
    - "Six partitions allow at most 6 consumers, which handle 30 MB/s, half the target."
    - "One partition takes 10 MB/s and one consumer handles 5 MB/s, so 60 partitions is five times too many."
    - "The two limits do not add up. The same partitions must satisfy both, so take the larger number."
---

## Short answer

Divide the target throughput by what one partition can take, then by what one consumer can handle. Keep the larger number and multiply it by a growth factor. Most topics need only 6–60 partitions.

```mermaid
flowchart TD
  T["Target 60 MB/s"] --> A["Divide by partition 10 MB/s = 6"]
  T --> B["Divide by consumer 5 MB/s = 12"]
  A --> M["Take the larger: 12"]
  B --> M
  M --> G["Multiply by growth factor"]
```

**3 points to say:**

1. Size by consumer and partition capacity.
2. Apply the growth factor up front.
3. Too many partitions cost too.

## 1. A 60 MB/s topic needs at least 12 partitions

A load test gives two numbers: one partition takes 10 MB/s of writes, and one consumer handles 5 MB/s. Writing needs 60 / 10 = 6 partitions. Reading needs 60 / 5 = 12 consumers.

Within a group, a partition is assigned to only one consumer. With 6 partitions the seventh consumer has nothing to do and the group tops out at 30 MB/s. So the answer is 12.

## 2. Apply the growth factor before creating the topic

If you expect traffic to double over the next 2–3 years, create 24 partitions now. Going from 12 to 24 later remaps keys: order `A-17` on partition 5 may move to partition 17, and the order of its events is no longer guaranteed. Kafka also won't let you reduce the partition count of an existing topic.

Pick a number with many divisors, such as 12, 24 or 48. With 24 partitions, 6, 8 or 12 consumers all get equal shares.

## 3. What a topic with too many partitions costs

Spread the same messages over more partitions and each batch gets smaller and compresses worse. When a broker dies, more partitions have to elect a new leader, so recovery takes longer. Rebalances get heavier too, and brokers use more file handles and memory.

## Follow-up questions

- **What if there are more consumers than partitions?** The extra ones get no partition and only wait to replace a consumer that dies.
- **What do you answer without measurements?** State your throughput assumptions, calculate from them, and say you would load test to correct the number.
- **Trap:** Creating a few hundred partitions to be safe doesn't make a small topic faster. Batches get smaller, and both latency and operating work go up.
