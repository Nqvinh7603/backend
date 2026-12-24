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

A good shard key **spreads writes evenly** and **appears in the most frequent query**. An ever-increasing key sends inserts to one shard. A hashed key spreads them, but range queries on it go to many shards.

| Shard key | Inserts | Queries |
|---|---|---|
| `createdAt` (increasing) | All on one shard | Must include `createdAt` |
| Hashed `_id` | Spread evenly | Ranges: likely every shard |
| Hashed `customerId` | Spread evenly | One customer's orders: has the key |

**3 points to say:**

1. An increasing key makes a hot shard.
2. Hashed spreads writes, weak for range queries.
3. A query without the shard key hits every shard.

## 1. Why does an increasing key make a hot shard?

A timestamp, an ObjectId or a counter is always higher than the last value. Every insert goes to one shard. Adding shards does nothing for writes.

## 2. What does a hashed key give and take?

```js
sh.shardCollection("shop.orders", { customerId: "hashed" })
// Has the shard key: no need to ask every shard
db.orders.find({ customerId: 42 })
// No shard key: asks every shard, then merges (scatter-gather)
db.orders.find({ status: "PENDING" })
```

Inserts are spread evenly. In return, a range query on that same key is likely to go to every shard. So pick the key from the most frequent query: for `orders` that is usually "this customer's orders".

## 3. What limits apply to unique indexes?

On a ranged-sharded collection, a unique index must start with the shard key (or be `_id`). A hashed index cannot be unique. So settle the unique rules, such as the order code, before choosing the shard key.

## Follow-up questions

- **Can you fix a wrong choice?** Since 5.0, `reshardCollection` changes the shard key. `refineCollectionShardKey` adds fields to the end of the existing key.
- **What about an admin page that filters by `status`?** That query goes to every shard. Fine if it is rare; if it is frequent, move it to a search system or a separate summary table.
- **Trap:** "Hashed `_id` is the safest." Inserts are even, but a query by `customerId` has no shard key, so it becomes scatter-gather.
