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

Partitioning splits a table into pieces on one server: faster filtering and cheap deletion of old data, with the same write capacity. Sharding spreads data over many servers, so it can take more writes, but you lose shared transactions and JOINs.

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

## 1. Why replicas and partitions don't reduce write load

Every `INSERT` still goes to the one primary, and then each replica replays all of them. You have more machines to read from, while the primary carries exactly as many writes as before.

Partitioning the table doesn't reduce writes either. The pieces share one instance's CPU, disk and write log. It suits tables that grow with time: you clear an old month by dropping its partition, and transactions and JOINs work as they always did.

Only sharding moves writes to other machines, because each shard has its own primary. From then on a transaction that touches two shards is very costly, and so is a JOIN between them.

## 2. What to do before sharding

1. Fix queries and indexes.
2. Cache repeated reads.
3. Add replicas for reads and move heavy reports to an analytics store.
4. Partition big time-based tables.
5. Reduce writes: batch them, push non-urgent work to a queue.
6. Shard when writes or data size exceed one machine.

## 3. Splitting by hash or by time range

For shards, start with hash, because it spreads writes evenly over the machines. A time range sends every new order to the newest piece while the other machines sit idle. Keep ranges for partitions, where the goal is getting rid of old data quickly.

## Follow-up questions

- **PostgreSQL partitioning limits?** Primary and unique keys must include the partition column; queries without it have to check every partition.
- **How do you justify sharding?** Give concrete thresholds: how many TB, how many writes per second, how long a restore takes.
- **Trap:** Proposing partitions to cure a write bottleneck. After a big migration, the primary still takes just as many writes.
