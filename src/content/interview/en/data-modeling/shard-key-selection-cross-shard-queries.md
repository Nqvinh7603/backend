---
title: "How do you choose a shard key, and handle queries that don't follow it?"
level: senior
access: pro
order: 1260
tags: [sharding, shard-key, data-modeling]
posts: [sharding-chon-shard-key-va-resharding]
related: [partition-vs-sharding, db-sharding-consistent-hashing-resharding, multi-tenant-database-isolation-models]
---

## Short answer

A good shard key is the root entity of the main queries, high-cardinality, evenly distributed, small and immutable — e.g. `user_id` for orders: a user's entire order history lives on one shard. Queries along another dimension (orders by `shop_id`) should not scatter-gather from the API; maintain a copy keyed by that dimension (a secondary table sharded by `shop_id`, or an Elasticsearch index), updated asynchronously via outbox/CDC.

## Deep dive

### Criteria

- **High, even cardinality**: avoid `country` (few values, one country holding 90%).
- **Matches hot queries**: every main request touches exactly one shard.
- **Immutable**: changing the shard key means moving data.
- **Not monotonic** with range sharding: `created_at` funnels every write into the newest shard.

### Real-world examples

- **Chat messages (Discord)**: partition by `channel_id`, order within the partition by `message_id` (time-based Snowflake), so channel history is one sequential read on one node. Huge channels make partitions too big, so a time bucket is added: `(channel_id, bucket)` with a fixed window (e.g. 10 days).
- **Payments**: a transaction touches two accounts, so sharding by transaction or by account both create cross-shard queries. Postpone sharding as long as possible; when forced, switch to double-entry: each transaction creates two `ledger_entry` rows (debit, credit), each living on the shard of its own `account_id`. Two writes on two shards means saga/outbox + idempotency keys + reconciliation.

### Secondary-dimension queries

The source of truth stays the table sharded by `user_id`. The `shop_id` copy is updated via outbox/CDC → Kafka, accepting a few seconds of lag, with a reconciliation job. Very large shops need an extra bucket `(shop_id, month)`.

## Tips & follow-ups

- Scatter-gather is acceptable for internal jobs, not for low-p99 APIs (tail latency = the slowest shard).
- Global IDs: Snowflake/UUIDv7 instead of per-shard auto-increment.
- Senior point: write down the query list and mark which ones hit a single shard before committing to a key.
- **Common misconception:** picking a column every table has (`created_at`) without considering hotspots.
