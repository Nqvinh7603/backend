---
title: "What is consumer lag, how do you measure it, and should you add consumers as soon as lag grows?"
level: mid
access: pro
order: 440
subtopic: consumer
tags: [kafka, consumer-lag, monitoring]
posts: [kafka-so-partition-lag-va-tac-vu-dai, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-partition-count-sizing, kafka-consumer-liveness-max-poll, kafka-message-key-partitioning]
quiz:
  question: "Lag keeps growing. The topic has 12 partitions, 12 consumers are running, and almost all lag sits on one partition. What should you do first?"
  options:
    - "Add 12 consumers to double processing speed"
    - "Grow to 24 partitions, then add consumers"
    - "Treat it as a hot partition: check key spread, change the key or salt it"
    - "Raise `max.poll.records` so each poll pulls more"
  answer: 2
  why: "Consumers already equal partitions and lag is concentrated in one place, so more consumers or partitions cannot split one hot key's load. Diagnose the distribution first, then fix the key."
---

## Short answer

**Lag** = **log end offset − committed offset**, summed over partitions, and it should be **expressed as time**. When lag grows, **diagnose before scaling**: more consumers help only while there are fewer consumers than partitions and the load is even.

```mermaid
flowchart TD
  L["Lag grows"] --> D{"Piled on few partitions?"}
  D -->|"Yes"| H["Hot key: change key, salt"]
  D -->|"No"| S{"Slow processing, rebalances?"}
  S -->|"Yes"| F["Fix that cause first"]
  S -->|"No, real traffic growth"| G["Add consumers ≤ partitions"]
```

**3 points to say:**

1. **Lag = log end offset − committed offset**; measure with `kafka-consumer-groups`, Burrow, `records-lag-max`, and **convert it to seconds**.
2. **Diagnose before scaling**: lag distribution, rebalances, slow downstream, real traffic growth, poison pill.
3. Useful consumers **max out at the partition count**; for a **hot partition**, change the key, salt it, or split the topic.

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

## Follow-up questions

- **How do you alert on lag?** On a sustained upward trend, not a fixed threshold. Autoscale on lag (KEDA), capped by partitions and downstream capacity.
- **Is zero lag good?** Not necessarily: consumers may commit without really processing (auto-commit with async processing).
- **Trap:** "Rising lag means too few consumers." Very often it's a slow downstream or skewed distribution.
