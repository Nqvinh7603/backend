---
title: "How do you choose a shard key, and handle queries that don't follow it?"
level: senior
access: pro
order: 630
subtopic: partition-sharding
tags: [sharding, shard-key, data-modeling]
posts: [sharding-chon-shard-key-va-resharding]
related: [partition-vs-sharding, db-sharding-consistent-hashing-resharding, multi-tenant-database-isolation-models]
---

## Short answer

A good shard key is **the root entity of the main queries**: many distinct values, **evenly distributed**, small and **never changing**. For example `user_id` for orders: a user's whole order history sits on one shard. Queries along **another dimension** (orders by `shop_id`) shouldn't scatter-gather in an API: maintain **a copy keyed by that dimension**, updated asynchronously via outbox/CDC.

## 1. What are the criteria?

- **High, even cardinality**: avoid `country` (few values, one country with 90%).
- **Matches the hot queries**: each main request touches **exactly one shard**.
- **Immutable**: changing the shard key means moving data.
- **Not monotonic** when range-based: `created_at` sends every write to the newest shard.

## 2. How do you split chat messages?

By **`channel_id`**, ordered within the partition by `message_id` (Snowflake, time-based): a channel's history is **one sequential read** on one node. Huge channels make partitions too big, so add **a time bucket**: `(channel_id, bucket)`, the bucket being a fixed window (e.g. 10 days).

## 3. What's hard about payments?

A transaction touches **two accounts**, so sharding by transaction or by account both lead to cross-shard queries.

- **Postpone sharding as long as possible.**
- When forced: **double-entry**, each transaction produces two `ledger_entry` rows (debit, credit), each on the shard of its own `account_id`.
- Two writes on two shards: **saga/outbox + idempotency key + reconciliation**.

## 4. How do you serve secondary-dimension queries?

| Approach | Suits |
|---|---|
| Scatter-gather every shard | Internal jobs, not low-p99 APIs (tail latency = slowest shard) |
| A copy by `shop_id` (side table or Elasticsearch), updated via outbox/CDC → Kafka | APIs; accept a few seconds of lag, plus reconciliation |

Very large shops need a bucket too, `(shop_id, month)`. The source of truth remains the table sharded by `user_id`.

## Summary

- Shard key = root entity of hot queries, even, immutable.
- Avoid low-cardinality or monotonic keys.
- Partitions too big: add a time bucket.
- Other query dimensions: an async copy, not scatter-gather.
- Payments: double-entry per account, saga + reconciliation.

## Follow-up questions

- **How do you generate global IDs?** Snowflake/UUIDv7 instead of per-shard auto-increment.
- **How do you validate a key before committing?** List the queries and mark which ones hit a single shard.
- **Trap:** Picking a column every table has (`created_at`) without considering hotspots.
