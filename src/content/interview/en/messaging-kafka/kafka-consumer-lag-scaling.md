---
title: "What is consumer lag, how do you measure it, and should you add consumers as soon as lag grows?"
level: mid
access: pro
order: 440
subtopic: consumer
tags: [kafka, consumer-lag, monitoring]
posts: [kafka-so-partition-lag-va-tac-vu-dai, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-partition-count-sizing, kafka-consumer-liveness-max-poll, kafka-message-key-partitioning]
---

## Short answer

A partition's **lag** = **log end offset − the group's committed offset**; total lag sums the partitions. Measure it with `kafka-consumer-groups --describe`, Burrow, or the `records-lag-max` metric; **express it as time**, because 10K messages could be 1 second or 1 hour. When lag grows, **don't add consumers right away**: find the cause first, since more consumers only help while there are fewer consumers than partitions and load is even.

## 1. How do you diagnose before scaling?

1. **Even lag or concentrated on a few partitions?** One hot partition means a hot key or one bad consumer: more consumers won't help.
2. **Are consumers rebalancing constantly** (exceeding `max.poll.interval.ms`)?
3. **Is per-record processing time rising?** Usually a slow downstream (DB, external API): more consumers just hammer it harder.
4. **Has inbound traffic really grown** (a flash sale)? Only then scale, within the partition count.
5. **Is a poison pill** stalling a partition?

## 2. What if one merchant is 40% of the traffic?

That merchant's partition lags forever because **only one consumer can read it**.

| Option | Trade-off |
|---|---|
| A finer key (`orderId` instead of `merchantId`) | Lose per-merchant order |
| Salt the key (`merchantId#0..7`) | Order only within each salt |
| Move big merchants to their own topic with more partitions | Another topic to operate |
| Parallelize inside the consumer by sub-key (parallel consumer) | A more complex consumer |

## 3. What do you monitor on the cluster?

- **Lag per group**, also as time.
- **Under-replicated / offline partitions**, ISR shrink/expand.
- **p99 latency** for produce/fetch, disk, network.
- **Active controller count**, **rebalance count**.

## Summary

- Lag = log end offset − committed offset; express it in seconds.
- Diagnose first: distribution, rebalances, downstream, traffic, poison pills.
- Hot partitions: change the key, salt, split topics, parallelize by sub-key.
- Max useful consumers = partitions.

## Follow-up questions

- **How do you alert on lag?** On a sustained upward trend, not a fixed threshold. Autoscale on lag (KEDA), capped by partitions and downstream capacity.
- **Is zero lag good?** Not necessarily: consumers may commit without really processing (auto-commit with async processing).
- **Trap:** "Rising lag means too few consumers." Very often it's a slow downstream or skewed distribution.
