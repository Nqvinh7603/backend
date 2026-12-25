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

**Start from the target throughput**: take the larger of throughput divided by one partition's capacity and throughput divided by one consumer's capacity, then **multiply by a growth factor**. Don't create huge numbers: **6–60** is usually enough.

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

## 1. How do you size a new topic?

Like opening checkout counters: count customers per hour, divide by one counter's capacity, then add room for peak season.

- 60 MB/s, a partition writes 10 MB/s: need 6. A consumer handles 5 MB/s: need 12.
- Each partition has one consumer per group, so take **12**.
- Multiply by 2–3 years of growth, because adding partitions later **breaks per-key ordering**.
- Measure consumer capacity with a **load test**, don't guess.

## 2. What do too many partitions cost?

- Smaller batches, worse compression.
- When a broker dies, many leaders must be re-elected: **slower failover**.
- Heavier rebalances, more file handles and memory.

Pick a number **divisible by many numbers** (12, 24, 48) so it splits evenly as consumer counts change.

## Follow-up questions

- **More consumers than partitions?** The extras sit idle.
- **How do you answer convincingly?** Show the calculation, not a gut-feel number.
- **Trap:** "More partitions are always faster." Past a point, latency and operational cost grow faster than throughput.
