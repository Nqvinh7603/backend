---
title: "What are topics, partitions and offsets in Kafka, and how long does Kafka keep messages?"
level: junior
access: free
order: 50
tags: [kafka, partition, offset, retention]
posts: [kafka-vi-sao-nhanh-va-ben]
related: [kafka-message-key-partitioning, kafka-consumer-group-basics, why-kafka-is-fast]
---

## Short answer

A topic is a named stream of events. Each topic is split into partitions; each partition is an append-only, ordered log replicated across brokers. An offset is a record's position within a partition, and consumers track which offset they have read up to. Kafka does not delete messages when they are read; it keeps them according to retention (time or size) or compacts them by key.

## Deep dive

```text
topic orders
  partition 0: [0][1][2][3][4] ...   leader broker 1, replicas 2,3
  partition 1: [0][1][2] ...         leader broker 2, replicas 1,3
  partition 2: [0][1][2][3] ...      leader broker 3, replicas 1,2
```

- A partition is the unit of parallelism (each consumer in a group reads some partitions) and the unit of ordering (order is only guaranteed within a partition).
- An offset only means something within one partition: offset 5 in partitions 0 and 1 are unrelated. Consumer groups commit offsets to the internal `__consumer_offsets` topic.
- On disk a partition is a series of segments (1 GB by default) with offset and timestamp index files. Retention deletes whole old segments, which is very cheap.

### Retention

| Setting | Meaning |
|---|---|
| `retention.ms` (default 7 days) | Delete segments older than this |
| `retention.bytes` | Size cap per partition |
| `cleanup.policy=compact` | Keep the latest record per key; a tombstone (null value) deletes |

If a consumer has not read a message before it ages out, it is gone; `auto.offset.reset` then decides whether to start from the earliest remaining or the latest offset. Compaction suits state topics (user profiles, config) so new consumers can rebuild state.

## Tips & follow-ups

- Follow-up: how do you replay data? Reset the group's offsets (`kafka-consumer-groups --reset-offsets --to-datetime`).
- Senior point: retention should cover your longest plausible consumer outage (e.g. a long weekend).
- Tiered storage (early access in Kafka 3.6, production-ready since 3.9) keeps long retention on object storage.
- **Common misconception:** Kafka deletes messages once consumed, like a queue. Reading never changes the log.
