---
title: "How does Kafka choose a record's partition, and what goes wrong when you change a live topic's partition count?"
level: junior
access: pro
order: 60
tags: [kafka, partitioning, message-key]
posts: [kafka-producer-ben-trong, kafka-vi-sao-nhanh-va-ben, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-topic-partition-offset, kafka-ordering-guarantees, kafka-partition-count-sizing]
---

## Short answer

For a keyed record, partition = `murmur2(key) % partitionCount`, so the same key always lands in the same partition and keeps its order. For records without a key, Kafka 2.4+ uses the sticky partitioner (improved to uniform sticky in 3.3+): it fills one partition until the batch is full and then switches, producing bigger batches. You can increase partitions but never decrease them, and increasing remaps keys to different partitions, breaking per-key ordering during the transition.

## Deep dive

### Increasing partitions

Going from 6 to 8 partitions: `hash % 6` differs from `hash % 8`, so new events for `order-42` may go to a different partition than old ones. Different consumers can then process old and new events for the same order in parallel, out of order. On a compacted topic, old and new records for a key sit in two partitions, so compaction no longer keeps a true "latest".

Safer approaches: stop producers, let consumers drain, then increase; or create a new topic with more partitions and migrate gradually (dual write or mirroring), with consumers finishing the old topic first.

### Decreasing partitions

Not supported, because it would mean merging logs and breaking offsets. To shrink, create a new topic and migrate.

### Custom partitioners

When one key is too hot (a merchant with 40% of traffic) you can add a suffix (`merchant-7#0..3`) to spread it across partitions, at the cost of that key's global order; only do it when the business can accept ordering at a finer grain (per order rather than per merchant).

## Tips & follow-ups

- Choose the key as the unit that needs ordering (orderId, accountId), not something low-cardinality (country) that skews load.
- Follow-up: do null keys keep order? No.
- Senior point: over-provision partitions up front so you never need to add them later.
- **Common misconception:** adding partitions is a harmless operation. It changes the key → partition mapping.
