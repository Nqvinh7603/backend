---
title: "How do you choose the partition count for a new topic, and should you just create lots of partitions to be safe?"
level: senior
access: pro
order: 250
subtopic: kafka-core
tags: [kafka, partitions, capacity-planning]
posts: [cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-message-key-partitioning, kafka-consumer-lag-scaling, kafka-isr-high-watermark-durability]
---

## Short answer

**Work from target throughput**: partitions ≥ max(throughput / one partition's producer capacity, throughput / one consumer's processing capacity), then **multiply by 2–3 years of growth**, because adding partitions later **breaks per-key order**. **Don't create huge numbers**: each partition costs file handles, memory and failover time, and makes rebalances and latency worse. In practice **6–60 partitions** suit most business topics.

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

## Summary

- Partitions ≥ throughput / one consumer's (and one partition's) capacity.
- Multiply for growth; adding later breaks key order.
- Pick a number divisible by many numbers.
- Too many partitions: small batches, slow failover, heavy rebalances.
- Measure one consumer's capacity with a load test first.

## Follow-up questions

- **More consumers than partitions?** The extras sit idle.
- **How do you make the answer convincing?** Show the calculation, not a gut number.
- **Trap:** "More partitions are always faster." Past a point, latency and operational cost grow faster than throughput.
