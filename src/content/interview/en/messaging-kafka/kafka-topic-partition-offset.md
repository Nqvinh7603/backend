---
title: "What are topics, partitions and offsets in Kafka, and how long does Kafka keep messages?"
level: junior
access: free
order: 210
subtopic: kafka-core
tags: [kafka, partition, offset, retention]
posts: [kafka-vi-sao-nhanh-va-ben]
related: [kafka-message-key-partitioning, kafka-consumer-group-basics, why-kafka-is-fast]
---

## Short answer

A **topic** is a named stream of events. Each topic is split into **partitions**; each partition is an **append-only, ordered log** replicated across brokers. An **offset** is a record's position **within one partition**, and consumers track how far they've read. Kafka **doesn't delete messages when they're read**: it keeps them by **retention** (time or size) or **compaction** by key.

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

## Summary

- Topic = a named stream; partition = an ordered append-only log.
- Offset = a position within one partition.
- Partitions are the unit of parallelism and of ordering.
- Reading doesn't delete; retention or compaction does.
- Segments make deleting old data cheap.

## Follow-up questions

- **How do you replay data?** Reset the group's offsets: `kafka-consumer-groups --reset-offsets --to-datetime`.
- **How long should retention be?** Long enough to cover the longest plausible consumer outage (say, a weekend). Tiered storage (early access in Kafka 3.6, production-ready since 3.9) keeps data long-term on object storage.
- **Trap:** "Kafka deletes messages once consumed, like a queue." Reading doesn't change the log.
