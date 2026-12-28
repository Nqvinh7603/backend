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

A topic is a named stream of events, split into partitions. Each partition is an append-only log, and the offset is a record's position in it. Messages stay after they are read; Kafka only deletes by retention or compaction.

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

## 1. Each consumer group has its own offset

The last record of P0 in the diagram has offset 41, and the next one will be written at 42. The number only means something inside P0, since P1 has an offset 12 of its own.

A committed offset is the record the group reads next. `billing` is at 41, so it has exactly one record left; `analytics` is at 12, so it has 30.

## 2. Which offset a new group starts from

When a group has never committed, Kafka looks at `auto.offset.reset`. With `earliest` it reads from the oldest record still kept, even if other groups finished long ago. The default is `latest`, which only takes records that arrive afterwards.

## 3. Partitions are stored on disk as segment files

Each partition is a directory holding several segments, each with a log file and index files. When data expires Kafka deletes whole old segment files, far cheaper than removing records one by one.

## 4. Choosing retention or log compaction

Retention keeps data for N days or N GB, 7 days by default, and suits event logs such as `OrderPlaced`. Compaction keeps the latest record per key and suits current state such as config or profiles. If you need history, choose retention, because compaction gradually drops older versions.

## Follow-up questions

- **How do you reread from a point in time?** Stop the group and run `kafka-consumer-groups --reset-offsets --to-datetime`, adding `--execute` to apply it for real.
- **How long should retention be?** Longer than the worst consumer outage you plan for, such as a holiday weekend.
- **Trap:** Thinking Kafka deletes messages once someone reads them, then setting a very short retention. A consumer that is down longer than that loses whatever it hadn't read.
