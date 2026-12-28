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

Pick a column that the main queries always carry, with evenly spread values that never change, such as `user_id` for orders. Queries by another column read from a copy keyed by that column.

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

## 1. Comparing shard keys for `orders`

The "My orders" screen runs `WHERE user_id = 42`. Sharded by `user_id`, that query goes to exactly one shard, and millions of users spread out fairly evenly.

`country` fails: it has few values, and if one country makes 90% of the orders, one shard takes 90% of the load. `created_at` fails too, because new orders always carry the latest time, so with range sharding every write goes to the last shard.

Rule out columns whose value can change as well. Changing the key means moving the row to another machine.

## 2. Querying by `seller_id` when sharded by `user_id`

The seller screen filters by `seller_id`, and one seller's orders are scattered over all the shards. Asking every shard and merging (scatter-gather) works, but the request is as slow as the slowest shard and every shard does work. That's fine for internal jobs.

For a busy API, keep a second table, `orders_by_seller`, sharded by `seller_id` and updated through an outbox or CDC. Sellers see orders a few seconds late, and you need a reconciliation job. The original table by `user_id` stays the source of truth.

## 3. Adding a time bucket to the shard key

Messages are sharded by `channel_id` and ordered by time within the channel, so opening a channel touches one shard. For a huge channel, add a time bucket to the key, giving `(channel_id, bucket)`, so its messages sit on several shards.

## Follow-up questions

- **How do you generate global IDs?** Snowflake or UUIDv7, since auto-increment on each shard would produce duplicates.
- **A payment touching two accounts on two shards?** Put off sharding as long as you can. If you must, use a saga, an idempotency key and reconciliation.
- **Trap:** Picking `created_at` because every table already has it. However many machines you add, today's writes still land on one.
