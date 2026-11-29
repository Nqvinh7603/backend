---
title: "How does partitioning differ from sharding, and when are replicas not enough so you must shard?"
level: mid
access: free
order: 620
subtopic: partition-sharding
tags: [sharding, partitioning, scaling]
posts: [sharding-chon-shard-key-va-resharding, replication-primary-replica-va-tach-doc-ghi]
related: [shard-key-selection-cross-shard-queries, db-sharding-consistent-hashing-resharding, primary-replica-replication-lag]
---

## Short answer

**Partitioning** splits one table into pieces **on the same server**: fewer reads thanks to **partition pruning** (skipping irrelevant pieces), cheap removal of old data with `DROP PARTITION`, but **no write capacity beyond one machine**. **Sharding** spreads data over **many servers**: more write capacity and storage, at the cost of **global transactions, JOINs and uniqueness**. Shard only when everything else is exhausted.

## 1. How do they differ?

| Aspect | Partition | Shard |
|---|---|---|
| Lives on | One server | Many servers |
| More write capacity | No | Yes |
| Global transactions, JOINs | Unchanged | Lost or very expensive |
| Removing old data | Cheap `DROP PARTITION` | Per shard |
| Operational complexity | Low | High, long term |

## 2. What's a sensible scaling order?

1. **Fix queries/indexes**: one bad query on five replicas is still five bad queries.
2. **Cache** repeated reads.
3. **Replicas** for reads; an **analytics store** (columnar via CDC) for heavy reports.
4. **Partition** big time-based tables.
5. **Reduce writes**: batch, defer non-urgent work to queues, split off hot write tables.
6. **Sharding**: when writes or storage exceed one machine.

Replicas **only help reads**, since each replica replays every write.

## 3. Range or hash?

- **Hash**: spreads storage and load evenly; the default choice; loses range queries across keys.
- **Range**: good when range queries dominate; time ranges are **almost always hot at the newest range**.
- **Combined**: hash by entity (user, channel), ordered by time within a shard.

```sql
CREATE TABLE event (id bigint, created_at timestamptz, ...) PARTITION BY RANGE (created_at);
CREATE TABLE event_2026_11 PARTITION OF event
  FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');
```

## Summary

- Partitioning: one machine, pruning, cheap drops; doesn't scale writes.
- Sharding: many machines, scales writes; loses global transactions and JOINs.
- Scale in order: queries, cache, replicas, partitions, fewer writes, then shards.
- Hash by default; time ranges tend to be hot.

## Follow-up questions

- **What are PostgreSQL partitioning's limits?** Unique/PK must include the partition key; queries without it scan every partition.
- **How do you justify sharding?** Concrete thresholds: TB of data, write TPS, backup/restore time. Tools: Vitess, Citus, or NewSQL.
- **What is vertical partitioning?** Splitting **by columns**: move large, rarely read columns (`bio`, `avatar`, detailed JSON) to a separate table with the same primary key, so the main table stays small and fits in memory. Partitioning/sharding above is **by rows** (horizontal).
- **Trap:** "Partitioning scales writes." All partitions are still on one machine.

::::deep[Three ways to decide which shard a row lives on]
| Approach | Example | Gain | Loss |
|---|---|---|---|
| Range | `user_id` 1–1M on shard 1, 1M–2M on shard 2 | Easy range queries | Skewed load; the newest shard runs hot |
| Hash | `hash(user_id) % N` | Even spread | Changing N with `% N` moves almost all data; use consistent hashing or a fixed slot count |
| Directory (lookup table) | A `tenant → shard` table | Flexible, can move tenants one by one | The lookup must be fast and highly available, one more step per request |

Sharding's three hardest problems remain whichever you choose: **cross-shard JOINs**, **cross-shard transactions**, and **resharding** when a shard fills up.
::::
