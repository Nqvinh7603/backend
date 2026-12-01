---
title: "How do you choose the partition count for a new topic, and should you just create lots of partitions to be safe?"
level: senior
access: pro
order: 250
subtopic: kafka-core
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
---

## Short answer

**Start from target throughput**: take the larger of throughput / one partition's capacity and throughput / one consumer's capacity, then **multiply by a 2–3 year growth factor**. **Don't create a huge number**: **6–60 partitions** is usually enough for a business topic.

```mermaid
flowchart TD
  T["Target throughput"] --> A["Divide by partition capacity"]
  T --> B["Divide by consumer capacity"]
  A --> M["Take the larger"]
  B --> M
  M --> G["Multiply by growth factor"]
  G --> N["Pick an easily divisible number"]
```

**3 points to say:**

1. Partitions ≥ **throughput / one consumer's capacity** (and one partition's); measure consumer capacity with a **load test** before deciding.
2. **Multiply by growth**, because adding partitions later **breaks per-key ordering**; pick a number **divisible by many numbers**.
3. Too many partitions: **small batches, slow failover, heavy rebalances**, more file handles and memory.

## 1. How do you size a new payments topic?

```text
Current peak 3,000 msg/s, ×3 in 2 years      = 9,000 msg/s
One consumer (DB call ~5 ms/record, serial)   ≈ 200 msg/s
Parallelism needed                            = 45 consumers
One partition writes several MB/s             → not the bottleneck
Choose                                        = 48 or 60
```

- **48 or 60** divide by many numbers, spreading evenly over 6, 12 or 24 consumers.
- **Key** = `paymentId` or `accountId`, depending on what needs ordering; check the key distribution isn't skewed.
- **RF=3**, `min.insync.replicas=2`.

For fewer partitions, **parallelize inside the consumer by key** (parallel consumer) instead of adding partitions.

## 2. What do too many partitions cost?

| Cost | Detail |
|---|---|
| Brokers | Each partition × RF is replicas with segments, indexes, file handles |
| Failover | Leaders must be elected for every partition of a dead broker; KRaft is much faster than old ZooKeeper mode but still proportional |
| Producers | Batches are per partition: more partitions, smaller batches, worse compression, more buffer |
| Consumers | Bigger rebalances and assignments, more fetch sessions |

Rule of thumb: **a few thousand partitions (replicas included) per broker** is comfortable. KRaft (the only mode since Kafka 4.0) lets clusters reach hundreds of thousands or millions of partitions, but that's **a limit, not a target**.

## Follow-up questions

- **More consumers than partitions?** The extras sit idle.
- **How do you make the answer convincing?** Show the calculation, not a gut number.
- **Trap:** "More partitions are always faster." Past a point, latency and operational cost grow faster than throughput.
