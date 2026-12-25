---
title: "Reading a consumer lag chart: rising evenly, piling on one partition, or a sawtooth. What does each shape point to?"
level: senior
access: pro
order: 460
subtopic: consumer
tier: extended
tags: [kafka, consumer-lag, monitoring, troubleshooting]
posts: [kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-consumer-lag-scaling, kafka-consumer-liveness-max-poll, kafka-poison-pill-retry-dlq]
quiz:
  question: "Group lag climbs, drops to near 0, and repeats about every 5 minutes. The log shows `consumer poll timeout has expired` and `member ... leaving group`. What is the cause?"
  options:
    - "The producer sends in batches every 5 minutes"
    - "A batch takes longer than `max.poll.interval.ms`, the consumer is kicked out and rebalances repeat"
    - "Retention deletes old messages, so lag drops by itself"
    - "Auto commit runs every 5 seconds, so lag oscillates"
  answer: 1
  why: "The log shows the consumer being removed for polling too slowly, which triggers a rebalance; nobody processes during the rebalance, so lag piles up. Lower `max.poll.records` or process faster."
  wrong:
    - "Batched sends also draw a sawtooth, but they do not make a consumer hit the poll timeout and leave the group as the log shows."
    - "Retention trims the head of the log, not the log end offset, and it does not explain the leave-group log lines."
    - "A 5-second auto commit cannot produce a 5-minute cycle, and regular commits log no poll timeout."
---

## Short answer

Read lag **per partition and over time**, then compare the **incoming rate** with the **processing rate**. Each chart shape points to a group of causes, so diagnose before you scale.

```mermaid
flowchart TD
  L["Lag rising"] --> P{"Per partition?"}
  P -->|"even across partitions"| U["Input faster than processing:<br/>slow downstream, too few consumers"]
  P -->|"one partition"| H{"Committed offset moving?"}
  H -->|"yes, slowly"| K["Hot key"]
  H -->|"stuck"| S["Stuck: poison message, hung thread"]
  P -->|"sawtooth"| R["Repeated rebalances"]
```

**3 points to say:**

1. Look at lag per partition, not just the total.
2. A stuck offset is different from a slow one.
3. A sawtooth is usually rebalancing.

## 1. The first command

```bash
kafka-consumer-groups.sh --bootstrap-server kafka:9092 --describe --group order-sync
# PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG    CONSUMER-ID
# 3          120400          188900          68500  consumer-2-...
```

Run it twice a minute apart: does `CURRENT-OFFSET` move, and by how much?

## 2. Four common shapes

Like queues at four checkouts: all four long, one long, one not moving at all, or the whole shop closing and reopening.

| Shape | Usually | Look at |
|---|---|---|
| Rising evenly on all partitions | slow DB/API behind, more traffic | time per record, `records-consumed-rate` |
| One partition, still moving | hot key | key distribution |
| One partition, not moving | a bad message retried forever, a hung thread | error log, thread dump |
| Sawtooth | repeated rebalances | join/leave group logs |

## 3. What to alert on

Turn lag into **seconds** (an exporter estimates the wait time) and alert when it **keeps rising for several minutes**, not on a fixed offset count.

## Follow-up questions

- **Lag rising, add consumers right away?** See [consumer lag and scaling](https://steelreed.com/en/interview/messaging-kafka/kafka-consumer-lag-scaling/).
- **A poison message blocks a partition?** Send it to a DLQ after a few tries; see [poison pills and DLQs](https://steelreed.com/en/interview/messaging-kafka/kafka-poison-pill-retry-dlq/).
- **Trap:** watching the group's total lag. One stuck partition hides behind the others at 0.
