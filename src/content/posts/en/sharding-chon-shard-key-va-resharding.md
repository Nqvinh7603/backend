---
title: "Sharding in system design: choosing a shard key and resharding"
description: "The orders table is split over 4 databases. The customer page is fast, but the shop page has to ask all four. When to split at all, which query decides the key, and how to split so that adding a machine doesn't move everything."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: concept
series: system-design
tags: [sharding, shard-key, consistent-hashing, resharding, snowflake-id]
---

> **Data in system design** series: [1. Choosing a database](/en/posts/chon-database-sql-nosql-newsql) · **2. Sharding: shard keys and resharding**

:::summary
Shard only when one database, with indexes, caches, replicas and partitions in place, still can't take the writes or hold the data. Pick a key that your most frequent query always has. Split into many fixed slots, say 1,024, and place slots on machines, so that adding a machine later moves only a few of them.
:::

::::sheet
### When you need to shard
Shard when one node (with good indexes, cache, replicas, partitions) can't handle the **write load** or the **data size**. For read-heavy load, replicas and caches usually suffice.

- Rule of thumb: ≥ 50M rows, partition first
- ≥ 200M rows or ≥ 3,000 write TPS, consider sharding
- Don't shard early "just in case"

### Range, hash or directory
No strategy both spreads data evenly and keeps range queries cheap. **Hash** is the default choice.

| Strategy | Pro | Con |
| --- | --- | --- |
| Range | Cheap range queries | Hotspot on the newest shard |
| Hash | Even spread | Ranges hit every shard |
| Directory | Move single keys | Lookup table is a bottleneck |

### Logical shards avoid rehashing
`hash % N` moves almost every key when N changes. With **logical shards**, `hash % 1024` never changes; only the logical-to-physical map does.

```mermaid
flowchart TD
  K["order user_id=42"] --> H["hash(42) % 1024 = 517"]
  H --> M{"Logical → physical map"}
  M -->|"0–255"| D0["DB 0"]
  M -->|"256–511"| D1["DB 1"]
  M -->|"512–767"| D2["DB 2"]
  M -->|"768–1023"| D3["DB 3"]
```

### Choosing the shard key
List the most common queries first, then pick a key those queries **always carry**. E.g. orders by `HASH(user_id)`, Discord messages by `HASH(channel_id)`.

- **Root entity**: related data lands on one shard
- **Small**: a `bigint` beats a long string
- **High cardinality**: `country_code` with ~200 values is bad
- Doesn't change over time

### Cross-shard queries
A query without the shard key becomes **scatter-gather**: ask every shard, latency equals the slowest one. Cross-shard joins and transactions barely exist.

| Need | Approach |
| --- | --- |
| Orders by `shop_id` | `order_by_shop` table via outbox/CDC |
| Globally unique email | Lookup table `email → user_id` |
| Join a small table | Replicate it to every shard |

### Resharding without downtime
Do it once for several years, e.g. 1,024 logical shards on 16 DBs. Later you only move **whole** logical shards to new machines.

```mermaid
flowchart TD
  A["Bulk copy: snapshot + CDC"] --> B["Compare row counts, checksums"]
  B --> C["Block writes seconds, lag to 0"]
  C --> D["Switch the map, reopen writes"]
  D --> E["Keep old data, then delete"]
```

### Remember
- Hash spreads keys evenly, not load.
- Consistent hashing: a new server moves only about 1/N keys.
- Embed the shard in the ID: `order_id` tells you the shard.
- Every shard still needs a primary + replica.
### Interview points
- Partition vs shard? → Partition stays on one server; shards span servers.
- On `hash % 8`, need 12? → Move to logical shards, migrate via CDC.
- How to shard a payments transaction table? → Don't, until you must.
### Common mistakes
- Range-sharding by time, sending 98% of traffic to one shard.
- Assuming unique constraints still hold across all shards.
- Double-writing without a reconciliation job, missing write paths.
::::

::::lab
**Task:** Split MiniWallet's `account` across two PostgreSQL shards (Phase 5, module `sharding`) by `hash(accountId) % 2`, count the keys that must move when a third shard is added.

**Write yourself:** `ShardRouter`, `ConsistentHashRouter`, the cross-shard transfer, `ShardingTest` · **Agent may help with:** `pom.xml`, Testcontainers, the schema, sample data.

1. Write `ShardRouter.modulo(n)`: mix the id bits (SplitMix64), `floorMod`; open 10,000 accounts and count rows per shard.
2. Move 10 from An (shard 1) to Binh (shard 0) with two separate transactions, "crash" after the debit; print the total.
3. Fix it: on the sender's shard, debit and write `pending_credit` in one transaction; a relay applies the credit, deduplicated by `applied_credit`.
4. Run the relay twice, the first run dying before marking `sent`; the total must be 2000.
5. Write `ConsistentHashRouter` (200 virtual nodes/shard); with 100,000 keys, count the keys that change shard going 2→3.

### What you should see
```text
key = hash(accountId) % 2 -> shard0=4996 shard1=5004
naive, crash after debit : An=990.00 Binh=1000.00 total=1990.00
outbox, before relay     : An=990.00 Binh=1000.00 (10 in flight)
outbox, relay ran twice  : applied=1 then 0, An=990.00 Binh=1010.00 total=2000.00
2 -> 3 shards, 100000 keys: modulo moved 66803 (66.8%), ring moved 34070 (34.1%), ring load [31794, 34136, 34070]
```

### Break it
Make `city` the shard key (HCM 45%, HN 30%): `shard0=9250 shard1=750`. Shard 0 carries 92.5% of the writes, and adding shards can't split HCM.

### Questions the agent asks you
- Why does `% n` move ~2/3 of the keys while the ring moves ~1/3? How do logical shards help?
- The relay credits Binh, then dies before marking `sent`: what stops a double credit?
- How do you query "every transfer today" after sharding?
::::

The `order` table is split over 4 databases by `hash(user_id) % 4`. The "my orders" page works well, because `user_id` tells you which database to ask. The "shop's orders" page only has a `shop_id`, so it asks all four, merges the results, and is as slow as the slowest one.

A few weeks later two accounts sign up with the same email and both succeed. The `UNIQUE` constraint is still there, but each database only checks its own part. Then the disks fill up, a fifth database is needed, and changing `% 4` to `% 5` means about 80% of the rows have to move.

All three problems come from decisions made on day one, so they deserve some thought before you split.

## Hold off while there's another way

If reads are heavy, add caches and replicas. If the table is big but nobody touches the old data, move it out or [partition](https://steelreed.com/en/interview/data-modeling/partition-vs-sharding/) within one machine. Sharding is worth it only when writes or data size have outgrown one machine, and replicas can't help there because each of them has to write everything again.

Some markers to think with: at around 50 million rows consider partitions, and at 200 million rows or 3,000 writes per second start talking about shards. These are rules of thumb. Measurements on your own machine decide.

## The key must appear in the query you run most

Write down the few queries that run most and find the column they all have. For an online shop that's `user_id`, for chat it's `channel_id`. A good key also has many different values and never changes. Split by country code and the whole world gives you about 200 values, with one large country enough to fill a machine.

Hashing the key is my default. Splitting by date range makes it easy to read one month, but new orders always land on the last machine, so one works while the others watch.

Hashing only spreads the number of keys, though. An account with 100 million followers still lands on one machine and has to be split into sub-keys such as `celeb:42#0` to `celeb:42#15`.

For some tables every key is a bad one. A money transfer belongs to two accounts, and whichever side you choose, the other one lives elsewhere and the transaction is gone. I would keep that table on one database for as long as possible.

## Split into 1,024 slots first, place them on machines later

To add machines without moving everything, don't take the remainder by the number of machines. Take it by a fixed number, large enough for many years, and keep a small table saying which slot lives where.

```mermaid
flowchart LR
  K["order user_id=42"] --> H["hash(42) % 1024 = 517"]
  H --> M{"Logical → physical map"}
  M -->|"0–255"| D0[("DB 0")]
  M -->|"256–511"| D1[("DB 1")]
  M -->|"512–767"| D2[("DB 2")]
  M -->|"768–1023"| D3[("DB 3")]
```

`% 1024` never changes. When DB 2 is full, move half of its slots to a new machine and the rest stay where they are. The system can stay up while you do it: copy the data in the background and follow changes with CDC, compare row counts and checksums, block writes to those slots for a few seconds while the remainder drains, update the map, open again. Keep the old copy for a few days before deleting it.

If you run Vitess or Citus, use the tools they come with. Having the application write to both places sounds easier, but miss a single write path and the two sides drift apart.

## Answering queries that don't have the key

For the shop page, add a table `order_by_shop` split by `shop_id` and updated through an outbox or CDC. It runs slightly behind the main table, which an order management page can live with. For unique emails, keep a table `email → user_id` split by the email itself, and make sign-up write there first. Asking every machine and merging should be left to admin pages that few people open.

Looking up an order by `order_id` has no `user_id` either. You can put the slot number inside the order id:

```java
// 41 bits of milliseconds | 10 bits logical shard | 12 bits sequence
// each logical shard may have only one place issuing IDs
synchronized long nextId(long logicalShard) {   // 0..1023
  long now = System.currentTimeMillis() - EPOCH;        // read the clock inside the lock
  if (now < lastMs) throw new IllegalStateException("clock moved backwards");
  if (now == lastMs) {
    seq = (seq + 1) & 0xFFF;
    if (seq == 0) now = waitNextMs(lastMs);             // 4,096 IDs used up in this ms
  } else {
    seq = 0;
  }
  lastMs = now;
  return (now << 22) | (logicalShard << 12) | seq;
}
long shardOf(long orderId) { return (orderId >> 12) & 0x3FF; }
```

The order id now tells you which machine to ask. There is a trap: the id doesn't say which instance issued it. Two instances issuing for the same slot in the same millisecond produce identical ids. Either let the database that owns the slot issue ids from its own sequence, or give up a few sequence bits to hold an instance number.

## Exercises

### Exercise 1: The trips table of a ride-hailing app

`trip` has 2 billion rows and 4,000 new trips per second at rush hour. You need: (a) drivers see their current trip and history, (b) riders see their history, (c) operations sees every active trip in a city, (d) lookup by `trip_id`. The AI suggests `HASH(city_id)`. What do you choose?

::::deep[Solution to Exercise 1]
Reject `city_id`: it has few values and a big city lands on one machine.

Split the main table by `HASH(rider_id)`, because there are many riders and their history is the most frequent query. `trip_id` carries the rider's slot number, so (d) goes straight to the right machine. For (a), add a table `trip_by_driver` split by `driver_id` and updated through an outbox, and keep the active trip in Redis. (c) is hot but small data, so keep it in Redis by `city_id`.

Start with 1,024 slots on 8 databases. Each takes about 500 writes per second, which leaves room to grow two or three times.
::::

### Exercise 2: "Split now, to be safe"

A startup has 50,000 users, its largest table has 3 million rows, and it does 40 writes per second. The AI suggests splitting over 8 PostgreSQL servers by `user_id % 8` right now to avoid pain later. What do you answer?

::::deep[Solution to Exercise 2]
One small PostgreSQL can handle that. Splitting now gives up transactions, joins and global uniqueness from today, with nothing gained. `user_id % 8` is also the hardest kind of split to extend: going to 9 machines moves almost all the data.

Keep one database, get the indexes right, add replicas when reads grow, and partition when a table reaches tens of millions of rows. The cheap and useful preparation is to have `user_id` in every table that belongs to a user, and ids that don't depend on one database's auto-increment. When you're forced to split, do it once, with logical shards.
::::

## Useful phrases for interviews

- "The shard key must appear in every hot query."
- "Range sharding by date creates a hot spot on the newest shard."
- "Without the shard key, the query becomes a scatter-gather."
- "Consistent hashing moves only about one N-th of the keys."
- "We pre-split into 1,024 logical shards and move them as a whole."
- "Resharding is a cutover, not a rehash of every row."
- "Country code has too low cardinality to be a shard key."
- "Orders and order items are co-located by user id."
- "The cutover blocks writes for a few seconds."
- "Double-entry rows let us shard the ledger by account."
