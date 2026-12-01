---
title: "What are topics, partitions and offsets in Kafka, and how long does Kafka keep messages?"
level: junior
access: free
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
---

## Short answer

A **topic** is a named stream of events split into **partitions**; each partition is an ordered **append-only log**, and the **offset** is a record's position in that partition. Kafka **doesn't delete on read**: it keeps data by **retention** or **compaction**.

```mermaid
flowchart TD
  T["Topic orders"] --> P0["Partition 0: offsets 0–5"]
  T --> P1["Partition 1: offsets 0–3"]
  P0 -->|"group A read to 4"| A["Consumer A"]
  P0 -->|"group B read to 1"| B["Consumer B"]
```

**3 points to say:**

1. A **partition** is an append-only log: **the unit of parallelism and the unit of ordering**; an offset only means something within one partition.
2. **Reading doesn't delete**: consumers track their own offsets, so many groups read independently and **can replay**.
3. Data goes away by **retention** (time/size) or **compaction** (latest value per key); **segments** make deleting old data cheap.

## 1. How do topics, partitions and offsets fit together?

```text
topic orders
  partition 0: [0][1][2][3][4] ...   leader broker 1, replicas 2,3
  partition 1: [0][1][2] ...         leader broker 2, replicas 1,3
  partition 2: [0][1][2][3] ...      leader broker 3, replicas 1,2
```

- **A partition is the unit of parallelism** (each consumer in a group reads some partitions) and **the unit of ordering** (order exists only within a partition).
- **Offsets only mean something within one partition**: offset 5 in partitions 0 and 1 are unrelated.
- Consumer groups commit offsets to the internal **`__consumer_offsets`** topic.

## 2. How is it stored on disk?

A partition consists of **segments** (1 GB by default) with offset and timestamp index files. Retention **deletes whole old segments**, which is very cheap.

## 3. How do retention and compaction differ?

| Setting | Meaning |
|---|---|
| `retention.ms` (7 days by default) | Delete segments older than the threshold |
| `retention.bytes` | A size limit per partition |
| `cleanup.policy=compact` | Keep the latest record per key; a tombstone (null value) deletes |

- If a consumer hasn't read a message before retention removes it, it's **gone**; `auto.offset.reset` then decides whether to start from the beginning or the end of what's left.
- **Compaction** suits state topics (user profiles, config) so new consumers can rebuild state.

## Follow-up questions

- **How do you replay data?** Reset the group's offsets: `kafka-consumer-groups --reset-offsets --to-datetime`.
- **How long should retention be?** Long enough to cover the longest plausible consumer outage (say, a weekend). Tiered storage (early access in Kafka 3.6, production-ready since 3.9) keeps data long-term on object storage.
- **Trap:** "Kafka deletes messages once consumed, like a queue." Reading doesn't change the log.
