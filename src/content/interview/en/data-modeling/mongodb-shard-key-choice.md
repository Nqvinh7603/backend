---
title: "Which shard key for an orders collection: an ever-increasing key, a hashed key, and what about queries without the key?"
level: senior
access: pro
order: 890
subtopic: mongodb
tags: [mongodb, nosql, sharding, scalability]
posts: [chon-database-sql-nosql-newsql]
related: [shard-key-selection-cross-shard-queries, db-sharding-consistent-hashing-resharding, partition-vs-sharding]
quiz:
  question: "`orders` uses the shard key `{ createdAt: 1 }`. The cluster has 4 shards, but one shard takes every insert. Why?"
  options:
    - "Queries without the shard key are sent to every shard"
    - "A hashed index cannot be unique, so inserts are slow"
    - "The key always increases, so every insert lands on the same shard"
    - "Four shards are too few to spread writes"
  answer: 2
  why: "`createdAt` is always higher than the last value, so every new insert goes to the same shard. A hashed key spreads inserts."
  wrong:
    - "That is about reads (scatter-gather). It does not explain inserts piling up in one place."
    - "This key is not hashed, and uniqueness has nothing to do with inserts piling up."
    - "More shards do not help: an increasing key still sends every insert to one shard."
---

## Short answer

A good shard key spreads writes evenly and appears in the most frequent query. An ever-increasing key sends every insert to one shard. A hashed key spreads them, but range queries on it are likely to ask every shard.

| Shard key | Inserts | Queries |
|---|---|---|
| `createdAt` (increasing) | All on one shard | Must include `createdAt` |
| Hashed `_id` | Spread evenly | Ranges: likely every shard |
| Hashed `customerId` | Spread evenly | One customer's orders: has the key |

**3 points to say:**

1. An increasing key makes a hot shard.
2. Hashed spreads writes, weak for range queries.
3. A query without the shard key hits every shard.

## 1. An increasing shard key creates a hot shard

Four shards use the key `{ createdAt: 1 }`, and each holds a range of time. A new order always has the latest timestamp, so it always lands on the shard holding the last range. A fifth shard wouldn't help. ObjectIds and increasing counters behave the same way.

## 2. A hashed shard key on `customerId`

```js
sh.shardCollection("shop.orders", { customerId: "hashed" })
// Has the shard key: no need to ask every shard
db.orders.find({ customerId: 42 })
// No shard key: asks every shard, then merges (scatter-gather)
db.orders.find({ status: "PENDING" })
```

Two customers with neighbouring ids hash to very different places, so inserts spread out. The most frequent query on `orders` is usually "this customer's orders", and it already carries the shard key.

The weak spot is a range query on `customerId`, which is likely to visit every shard. Also, all orders of one customer live on the same shard, so a customer who buys far more than most still makes that shard heavier.

## 3. Unique index limits with sharding

A hashed index cannot be unique. On a ranged-sharded collection, a unique index must start with the shard key, except for `_id`. So with the key above, you can't have a unique index on the order code alone. Settle these rules before choosing the shard key.

## Follow-up questions

- **Can you fix a wrong choice?** Since 5.0, `reshardCollection` changes the shard key. `refineCollectionShardKey` adds fields to the end of the existing key.
- **What about an admin page that filters by `status`?** That query goes to every shard. Fine if it is rare; if it is frequent, move it to a search system or a separate summary table.
- **Trap:** Picking hashed `_id` to be safe. Inserts do spread evenly, but a query by `customerId` asks every shard each time.
