---
title: "How do you choose the partition count for a new topic, and should you just create lots of partitions to be safe?"
level: senior
access: pro
order: 220
tags: [kafka, partitions, capacity-planning]
posts: [cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-message-key-partitioning, kafka-consumer-lag-scaling, kafka-isr-high-watermark-durability]
---

## Short answer

Work from target throughput: partitions ≥ max(throughput / per-partition producer throughput, throughput / what one consumer can process), then multiply by a growth factor for 2–3 years, because adding partitions later breaks per-key ordering. Do not create huge numbers: every partition costs file handles, memory and failover time, and makes rebalances and end-to-end latency worse. In practice 6–60 partitions covers most business topics.

## Deep dive

### Example: a new payments topic

- Current peak 3,000 msg/s, expected ×3 within 2 years: 9,000 msg/s.
- One consumer (DB call, ~5 ms/record, sequential) handles about 200 msg/s → 45 parallel consumers needed.
- A partition easily takes several MB/s of writes, so it is not the bottleneck here.
- Pick 48 or 60 (divisible by many numbers, so it spreads evenly over 6, 12 or 24 consumers).
- Key = `paymentId` or `accountId` depending on the ordering unit; check that the key distribution is not skewed.
- RF=3, `min.insync.replicas=2`.

If you want fewer partitions, add parallelism inside the consumer by key (parallel consumer) rather than adding partitions.

### The cost of too many partitions

- Each partition × RF is replicas with segments, indexes and file handles on brokers.
- A broker failover must elect leaders for all its partitions; KRaft (the only mode since Kafka 4.0) is far faster than the old ZooKeeper mode but still proportional.
- Producers batch per partition: more partitions mean smaller batches, worse compression and more buffer memory.
- Bigger rebalances and assignments; consumers hold more fetch sessions.
- Rule of thumb: a few thousand partitions (replicas included) per broker is comfortable; KRaft lets a cluster reach hundreds of thousands or millions of partitions, but that is a limit, not a target.

## Tips & follow-ups

- Show the arithmetic, not a gut number.
- Follow-up: more consumers than partitions? The extras sit idle.
- Senior point: measure real per-consumer throughput with a load test before committing.
- **Common misconception:** more partitions are always faster. Past a point, latency and operating cost grow faster than throughput.
