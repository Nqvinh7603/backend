---
title: "Sharding in system design: choosing a shard key, four case studies and resharding"
description: "When you really need to shard, range vs hash vs consistent hashing, the three properties of a good shard key, four case studies (orders, payment transactions, device metrics, Discord messages), global IDs, cross-shard queries, and resharding without downtime using logical shards."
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
```mermaid
flowchart LR
  K["order user_id=42"] --> H["hash(42) % 1024 = 517"]
  H --> M{"Logical → physical map"}
  M -->|"0–255"| D0[("DB 0")]
  M -->|"256–511"| D1[("DB 1")]
  M -->|"512–767"| D2[("DB 2")]
  M -->|"768–1023"| D3[("DB 3")]
```

- With no bottleneck, don't shard: partition at ≥ 50M rows; only consider sharding at ≥ 200M rows or ≥ 3,000 write TPS.
- A good shard key is the root entity of your queries, small, and high-cardinality.
- Range is intuitive but creates hot spots; hash spreads evenly but loses cheap range queries. Hash is the usual pick.
- `hash % N` moves almost every key when N changes; use logical shards or consistent hashing.
- Queries without the shard key become scatter-gather; cross-shard transactions and joins barely exist.

**Read on if:** a table has outgrown one machine, or someone proposes sharding "just to be safe".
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

## 1. The problem

The `order` table is sharded by `hash(user_id) % 4`. Adding a fifth DB: `% 5` moves about 80% of keys. The "shop's orders" page has no `user_id`, so it queries all 5 shards; and two shards accept the same `email` because uniqueness is only checked per shard.

## 2. Key idea

Sharding is like splitting a library across buildings; shelve books by the wrong key and readers run through every building for one book. Shard when indexes, caches, replicas and partitions still can't handle the **write load** or the **data size**. The price: global unique constraints, foreign keys, transactions and joins are gone. Once you shard, use **logical shards** (a fixed `hash % 1024`, changing only the logical → physical map).

| Strategy | Use when | Don't use when |
| --- | --- | --- |
| **Hash** (default) | spreading keys evenly | you need cheap range queries |
| Range (`created_at`, id) | range queries, dropping old data by range | new data takes most of the load: **hot spots** |
| Directory (a `key → shard` table) | moving individual keys, isolating big tenants | the lookup table can't be cached and becomes a bottleneck |

### 2.1 How do you choose a shard key?

Pick a key your most common queries always carry. A good key is the **root entity** (orders by `user_id`), **small**, **high-cardinality** (`country_code` with ~200 values is bad) and **stable**. Hash spreads **keys** evenly, not **load**: an account with 100 million followers still lands on one shard; split it into sub-keys (`celeb:42#0..#15`).

| System / table | Key | Notes |
| --- | --- | --- |
| E-commerce `order` | `HASH(user_id)` | embed the logical shard in `order_id` so detail lookups go straight there |
| Payments `transaction` | **don't shard** until forced | a transaction belongs to two accounts; when forced, double-entry rows each sharded by `account_id` |
| Chat `message` | `HASH(channel_id)` | key `(channel_id, message_id)`, ordered by Snowflake ID |

## 3. In Java

```java
// Snowflake ID with an embedded logical shard: 41 bits ms | 10 bits logical shard | 12 bits sequence
synchronized long nextId(long logicalShard) {   // 0..1023
  long now = System.currentTimeMillis() - EPOCH;        // read the clock inside the lock
  if (now < lastMs) throw new IllegalStateException("clock moved backwards");   // clock went backwards: refuse
  if (now == lastMs) {
    seq = (seq + 1) & 0xFFF;
    if (seq == 0) now = waitNextMs(lastMs);             // 4,096 IDs used up in this ms
  } else {
    seq = 0;
  }
  lastMs = now;
  return (now << 22) | (logicalShard << 12) | seq;
}
long shardOf(long orderId) { return (orderId >> 12) & 0x3FF; }   // detail lookups need no lookup table
```

IDs grow with time, so an index on `(channel_id, message_id)` both locates and paginates. A clock moving backwards (NTP correction) can create duplicates: wait or refuse when you detect it.

::::deep[Cross-shard queries and zero-downtime resharding]
- **Missing shard key**: for orders by `shop_id`, add an `order_by_shop` table sharded by `shop_id` and fed by outbox/CDC; replicate small, rarely changing tables (catalogues) to every shard; for a global top 20, merge each shard's top 20 or use an analytics store. Scatter-gather is only for rare admin tasks.
- **Global uniqueness**: a lookup table `email → user_id` sharded by `email`, written first, with a unique constraint.
- **Resharding**: 1,024 logical shards on 16 DBs (64 each). When one DB is overloaded, move half its logical shards to a new DB: bulk copy via snapshot + CDC → compare row counts and checksums → block writes for a few seconds, lag to 0, switch the map → keep the old data for rollback, then delete it.
- **Double-writes** from the app are easy to understand but not atomic and easy to miss a write path; **CDC** (Debezium, VReplication) misses nothing. If you have tooling (Vitess `Reshard`, Citus `rebalance_table_shards`), use it.
- **Consistent hashing** (Cassandra, DynamoDB): a hash ring where adding a server moves only ~1/N of keys, with many virtual nodes per server.
- Each physical shard still has a primary + replicas, with the same replication-lag issues.
::::

## 4. Working with AI

**Delegate to AI:** estimating shard counts from TPS and data size, a router choosing the `DataSource`, scripts checking key distribution across shards.

**Check yourself:**

- [ ] There's a measured write or size bottleneck; replicas, caches and partitions were tried.
- [ ] The most common queries always carry the shard key.
- [ ] Logical shards (or consistent hashing), not `hash % number_of_DBs`.
- [ ] Global uniqueness has its own lookup table; no cross-shard joins.

## 5. Exercises

### Exercise 1: Shard a ride-hailing trips table

`trip` has 2 billion rows and 4,000 new trips/s at peak. Queries: (a) drivers view their current trip and history, (b) riders view their history, (c) operations view every active trip in a city, (d) look up a trip by `trip_id`. AI proposes `HASH(city_id)`. What do you choose?

::::deep[Solution to Exercise 1]
- `city_id` has few values and big cities become hot spots: reject it.
- The main table uses **`HASH(rider_id)`**: many riders, an even spread, and rider history is the most common query. Primary key `(rider_id, trip_id)`.
- `trip_id` is a Snowflake with the rider's logical shard embedded → (d) goes straight to the shard.
- (a) A side table `trip_by_driver` sharded by `driver_id`, fed by an outbox; the **current** trip lives in Redis.
- (c) Hot, small data: Redis/streams by `city_id`, no DB scatter-gather.
- 1,024 logical shards on 8 DBs to start: 500 write TPS per DB, 2–3x headroom for growth.
::::

### Exercise 2: Review a "shard from day one, just in case" proposal

A startup with 50,000 users, the largest table at 3 million rows, 40 write TPS. AI proposes "shard across 8 PostgreSQL instances by `user_id % 8` now, so it won't hurt later". Assess it.

::::deep[Solution to Exercise 2]
- There's no bottleneck: 3 million rows and 40 TPS is a job for one small PostgreSQL. Sharding early pays the full price (no transactions, joins or global uniqueness; every query carries the key) for no benefit.
- `user_id % 8` is also the most painful scheme to reshard: going to 9 DBs moves almost everything.
- Proposal: one DB, the right indexes, replicas when reads grow, partitions at tens of millions of rows. Cheap preparation: every user table carries `user_id`, IDs don't depend on one DB's auto-increment. When forced to shard, do it once with logical shards.
::::

## Summary

- Shard for write load or data size; for read-heavy load, replicas and caches come first.
- Hash is the default; range creates hot spots; hash still has hot keys.
- Shard keys: root entity, small, high-cardinality, stable.
- `hash % N` makes resharding painful; use logical shards.
- Queries without the key need side tables via CDC; global uniqueness needs a lookup table.

Further reading: [Primary-replica replication and read/write splitting](/en/posts/replication-primary-replica-va-tach-doc-ghi).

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
