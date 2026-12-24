---
title: "What are topics, partitions and offsets in Kafka, and how long does Kafka keep messages?"
level: junior
access: pro
order: 210
subtopic: kafka-core
tags: [kafka, partition, offset, retention]
posts: [kafka-vi-sao-nhanh-va-ben]
related: [kafka-message-key-partitioning, kafka-consumer-group-basics, why-kafka-is-fast]
quiz:
  question: "Group `billing` has read and committed all of topic `orders`. A new group `analytics` subscribes with `auto.offset.reset=earliest`. What can it read?"
  options:
    - "Nothing, since messages were deleted after `billing` read them"
    - "Only messages arriving after `analytics` joins"
    - "Every message still within retention, from the start"
    - "Only messages `billing` has not committed"
  answer: 2
  why: "Kafka does not delete on read; each group has its own offsets, so a new group can reread from the start whatever is still within retention. Only retention or compaction removes data."
  wrong:
    - "Kafka does not delete messages once a group has read them. Data only goes by retention or compaction."
    - "That is what `latest` does. With `earliest`, a group with no offset starts at the beginning of the log."
    - "The offsets of `billing` belong to `billing` alone. `analytics` has its own and does not look at them."
---

## Short answer

A **topic** is a named stream of events, split into **partitions**; each partition is an **append-only log**, and the **offset** is a record's position in it. Kafka **doesn't delete on read**: it deletes only by **retention** or **compaction**.

```mermaid
flowchart TB
  PR["Producer"] -->|"key order-7"| P1
  subgraph T["Topic orders"]
    P0["P0: offsets 0 1 2 ... 41"]
    P1["P1: offsets 0 1 2 ... 37"]
    P2["P2: offsets 0 1 2 ... 55"]
  end
  P0 -->|"committed offset 41"| G1["Group billing"]
  P0 -->|"committed offset 12"| G2["Group analytics"]
```

**3 points to say:**

1. A partition is the unit of parallelism and order.
2. Reading doesn't delete; groups read independently.
3. Deletion is by retention or compaction.

## 1. How do topic, partition and offset fit?

Like a diary: you only write at the end, and every line is numbered. Each reader keeps their own bookmark; no pages get torn out.

- An offset only means something **within one partition**.
- Each group stores its own offsets, so a new group (`auto.offset.reset=earliest`) can re-read everything still in retention.

## 2. How is it stored on disk?

Each partition is a directory of **segments** (log file + index). Deleting old data just removes whole segment files, which is cheap.

## 3. How do retention and compaction differ?

| | Retention | Compaction |
|---|---|---|
| Keeps | data for N days or N GB | the latest record per key |
| Fits | event logs | current state (config, profiles) |

## Follow-up questions

- **How do you replay?** Reset offsets: `kafka-consumer-groups --reset-offsets --to-datetime`.
- **How long should retention be?** Long enough to cover the longest consumer outage, e.g. a holiday weekend.
- **Trap:** "Kafka deletes messages once consumed, like a queue." Reading doesn't change the log.
