---
title: "What is consumer lag, how do you measure it, and should you add consumers as soon as lag grows?"
level: mid
access: pro
order: 150
tags: [kafka, consumer-lag, monitoring]
posts: [kafka-so-partition-lag-va-tac-vu-dai, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-partition-count-sizing, kafka-consumer-liveness-max-poll, kafka-message-key-partitioning]
---

## Short answer

A partition's lag = log end offset − the group's committed offset; total lag is the sum across partitions. Measure it with `kafka-consumer-groups --describe`, Burrow, or the consumer's `records-lag-max` metric; express it in time (lag in seconds), because 10K messages could be 1 second or 1 hour. When lag grows, do not add consumers straight away: find the cause first, because more consumers only help if you have fewer consumers than partitions and the load is evenly spread.

## Deep dive

### Diagnose before scaling

1. Is lag spread evenly or concentrated in a few partitions? A single hot partition means a hot key or one broken consumer; more consumers will not help.
2. Is the group rebalancing constantly (exceeding `max.poll.interval.ms`)?
3. Has per-record processing time grown? Usually a slow downstream (DB, external API). Adding consumers then just hammers the downstream harder.
4. Has inbound traffic really grown (flash sale)? Only then scale, within the partition limit.
5. Is a poison pill freezing one partition?

### Hot partition: one merchant with 40% of traffic

That merchant's partition lags forever because only one consumer can read it. Options: re-key to a smaller unit (orderId instead of merchantId) if per-merchant ordering is not needed; salt the key (`merchantId#0..7`); move big merchants to a dedicated topic with more partitions; or add parallelism inside the consumer by sub-key (parallel consumer).

### Cluster monitoring

Metrics worth having: lag per group (also in time), under-replicated partitions, offline partitions, ISR shrink/expand, produce/fetch p99 latency, disk usage, network, active controller count, rebalance count.

## Tips & follow-ups

- Alert on a sustained upward lag trend, not on a single absolute threshold.
- Senior point: autoscale consumers on lag (KEDA) but cap at the partition count and what the downstream can take.
- Follow-up: is zero lag always good? Consumers might be committing without really processing (auto-commit with async handling).
- **Common misconception:** growing lag means too few consumers. Very often it is a slow downstream or skewed distribution.
