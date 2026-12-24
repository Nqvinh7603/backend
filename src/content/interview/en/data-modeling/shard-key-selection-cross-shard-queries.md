---
title: "How do you choose a shard key, and handle queries that don't follow it?"
level: senior
access: max
order: 630
subtopic: partition-sharding
tags: [sharding, shard-key, data-modeling]
posts: [sharding-chon-shard-key-va-resharding]
related: [partition-vs-sharding, db-sharding-consistent-hashing-resharding, multi-tenant-database-isolation-models]
quiz:
  question: "Orders are sharded by `user_id`. The seller screen needs orders by `seller_id` at high traffic. What is the sensible approach?"
  options:
    - "Scatter-gather across all shards in every seller API request"
    - "Switch the shard key to `created_at` so both directions spread evenly"
    - "A copy of orders keyed by `seller_id`, updated asynchronously via outbox/CDC"
    - "JOIN across shards in a distributed transaction on every view"
  answer: 2
  why: "A second query dimension gets its own copy keyed by that dimension. Scatter-gather on a hot path hits every shard; `created_at` is monotonic and funnels writes into one shard."
  wrong:
    - "Asking every shard on each request multiplies load by the shard count, and latency equals the slowest shard."
    - "`created_at` only grows, so all new writes pile onto one shard, and neither screen filters by it."
    - "A cross-shard JOIN in a distributed transaction is slow and fragile; it cannot carry heavy traffic."
---

## Short answer

A good shard key **matches the main queries**, is **evenly spread**, and **never changes**: e.g. `user_id` for orders. Queries along **another dimension** use **a copy keyed by that dimension**.

```mermaid
flowchart TD
  O["orders<br/>sharded by user_id"] -->|"outbox / CDC"| S["orders_by_seller<br/>sharded by seller_id"]
  U["A user's orders"] --> O
  SH["A seller's orders"] --> S
```

**3 points to say:**

1. Even, immutable, matches hot queries.
2. Other dimensions use a copy.
3. Avoid keys that increase over time.

## 1. How do you pick a shard key?

Like sorting mail by recipient: each person collects from exactly one pigeonhole. Sort by sending date and all of today's mail lands in one pigeonhole.
- **Many, evenly spread values**: avoid `country` (few values, one country is 90%).
- **Matches hot queries**: each main request hits **exactly one shard**.
- **Immutable**: changing the key means moving data.
- **Not increasing**: `created_at` sends every write to the newest shard.

## 2. What about queries along another dimension?

Orders are sharded by `user_id`, but sellers need orders by `seller_id`.

| Approach | Fits |
|---|---|
| Ask every shard and merge (scatter-gather) | internal jobs; for an API it's as slow as the slowest shard |
| A copy keyed by `seller_id`, updated via outbox/CDC | APIs; accept a few seconds' lag, with a reconciliation job |

The source of truth stays the table sharded by `user_id`.

## 3. Example: chat messages?

Shard by `channel_id`, ordered by time within the channel. For huge channels add a **time bucket**: `(channel_id, bucket)`.

## Follow-up questions

- **Generating global IDs?** Snowflake or UUIDv7 instead of per-shard auto-increment.
- **A payment touching two accounts on two shards?** Delay sharding as long as possible; if forced, saga + idempotency key + reconciliation.
- **Trap:** choosing a key because every table has it (`created_at`) without considering hotspots.
