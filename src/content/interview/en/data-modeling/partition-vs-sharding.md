---
title: "How does partitioning differ from sharding, and when are replicas not enough so you must shard?"
level: mid
access: pro
order: 610
subtopic: partition-sharding
tags: [sharding, partitioning, scaling]
posts: [sharding-chon-shard-key-va-resharding, replication-primary-replica-va-tach-doc-ghi]
related: [shard-key-selection-cross-shard-queries, db-sharding-consistent-hashing-resharding, primary-replica-replication-lag]
quiz:
  question: "The primary is saturated by writes. Will adding replicas or partitioning the table fix it?"
  options:
    - "No: replicas only help reads, partitions stay on one machine; reduce writes or shard"
    - "Yes: each replica takes a share of the app's writes"
    - "Yes: partitioning spreads pieces across servers, scaling writes"
    - "Yes: after partitioning, each partition gets its own primary"
  answer: 0
  why: "All writes still go through one primary no matter how many replicas, and partitioning splits a table on the same server. Scaling writes means reducing writes or sharding across machines."
  wrong:
    - "Replicas only replay the primary's log and serve reads; every write still goes through the one primary."
    - "Partitioning splits a table on the same server. Spreading data across servers is sharding."
    - "All partitions still belong to one instance, sharing its CPU, disk and write log; no partition gets its own primary."
---

## Short answer

**Partitioning** splits a table **on one server**: faster filtering, cheap deletion of old data, but **no extra write capacity**. **Sharding** splits across **many servers**: more write capacity, at the cost of shared transactions and JOINs.

```mermaid
flowchart TD
  B{"Where's the bottleneck?"} -->|"slow queries"| Q["Fix query, index"]
  B -->|"read-heavy"| R["Cache, replicas"]
  B -->|"huge time-based table"| P["Partition"]
  B -->|"writes exceed one box"| S["Shard"]
```

**3 points to say:**

1. Partition: one machine; shard: many.
2. Replicas only help reads.
3. Sharding is the last step.

## 1. How do they differ?

Like filing records: partitioning splits them into drawers in one cabinet; sharding spreads them across cabinets in several rooms, each with its own clerk.

| Criterion | Partition | Shard |
|---|---|---|
| Lives on | one server | many servers |
| More write capacity | no | yes |
| Shared transactions, JOINs | unchanged | lost or very costly |
| Deleting old data | cheap `DROP PARTITION` | per shard |

## 2. What's a sensible scaling order?

1. Fix queries and indexes.
2. Cache repeated reads.
3. Replicas for reads; an analytics store for heavy reports.
4. Partition big time-based tables.
5. Reduce writes: batch, push non-urgent work to a queue.
6. Shard when writes or data size exceed one machine.

Replicas **don't help writes**, because every replica still replays every write.

## 3. Split by range or by hash?

- **Hash**: spreads load evenly; the default choice.
- **Time range**: handy for deleting old data, but all writes pile onto the newest piece.

## Follow-up questions

- **PostgreSQL partitioning limits?** Primary and unique keys must include the partition column; queries without it scan every partition.
- **How do you justify sharding?** Give concrete thresholds: TB of data, writes per second, restore time.
- **Trap:** "Partitioning scales writes." All partitions still live on one machine.
