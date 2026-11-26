---
title: "How does partitioning differ from sharding, and when are replicas not enough so you must shard?"
level: mid
access: free
order: 1170
tags: [sharding, partitioning, scaling]
posts: [sharding-chon-shard-key-va-resharding, replication-primary-replica-va-tach-doc-ghi]
related: [shard-key-selection-cross-shard-queries, db-sharding-consistent-hashing-resharding, primary-replica-replication-lag]
---

## Short answer

Partitioning splits one table into pieces on the same server: fewer reads via partition pruning and cheap removal of old data with `DROP PARTITION`, but no more write capacity than one machine. Sharding spreads data over multiple servers: more write capacity and storage, at the cost of global transactions, JOINs and uniqueness. Shard only after other options are exhausted: replicas only help reads, since each replica still replays every write.

## Deep dive

### A sensible scaling order

1. Query/index: one bad query copied onto five replicas is still five bad queries.
2. Cache for heavily repeated reads.
3. Replicas for reads; an analytics store (columnar via CDC) for heavy reporting.
4. Partitioning for large time-based tables (logs, events, old orders).
5. Reduce writes: batching, queuing non-urgent work, moving hot write tables to a better-suited store.
6. Sharding — when writes or storage exceed one machine.

### Range or hash

- **Hash**: even spread of storage and load, the default choice; loses range queries across keys.
- **Range**: good when range queries dominate and load is even across ranges; time-based ranges almost always create a hotspot on the newest range.
- Common combination: hash by entity (user, channel), sort by time within the shard.

```sql
CREATE TABLE event (id bigint, created_at timestamptz, ...)
  PARTITION BY RANGE (created_at);
CREATE TABLE event_2026_11 PARTITION OF event
  FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');
```

## Tips & follow-ups

- PostgreSQL partitioning: unique/PK constraints must include the partition key; queries without it scan every partition.
- Senior point: sharding is a one-way door with long-term operational cost; give concrete thresholds (TB of data, write TPS, backup/restore time) to justify it.
- Tooling: Vitess (MySQL), Citus (PostgreSQL), or moving to NewSQL.
- **Common misconception:** partitioning scales writes — all partitions still live on one machine.
