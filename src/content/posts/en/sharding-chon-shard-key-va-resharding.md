---
title: "Sharding in system design: choosing a shard key, four case studies and resharding"
description: "When you really need to shard, range vs hash vs consistent hashing, the three properties of a good shard key, four case studies (orders, payment transactions, device metrics, Discord messages), global IDs, cross-shard queries, and resharding without downtime using logical shards."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: system-design
tags: [sharding, shard-key, consistent-hashing, resharding, snowflake-id]
---

> **Data in system design** series: [1. Choosing a database](/en/posts/chon-database-sql-nosql-newsql) · **2. Sharding: shard keys and resharding**

Partitioning inside one server is covered in [JOINs and partitioning](/en/posts/join-algorithm-va-partition#7-partitioning-a-table). This post goes on to many servers: when to shard, how to pick a shard key through four real problems, and how to add shards without stopping the system.

:::summary
- Don't shard until you have a bottleneck. Rough thresholds: ≥ 50M rows → partition; ≥ 200M rows or ≥ 3,000 write TPS → think about sharding.
- A good shard key is the root entity of your queries (so they don't fan out to many shards), small, and has many distinct values (even spread).
- Range is easy to reason about but creates hot spots; hash spreads evenly but loses range queries. Hash is the usual choice.
- `hash % N` moves almost every key when N changes; use logical shards or consistent hashing.
- A query without the shard key becomes scatter-gather (ask every shard). Cross-shard transactions and joins are basically gone.
- Trap #1: sharding early "just in case". If you do it, do it once for several years: for example 16 databases × 64 logical shards.

**Picture it:** sharding is like splitting a library across several buildings. Pick the wrong shelving rule (shard key) and readers have to run through every building to find one book.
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

## 1. When you need to shard

**Key idea:** shard when one node (even with good indexes, cache, replicas and partitions) can't handle the **write load** or the **data size**. For read-heavy load, replicas and cache are usually enough.

Suggested thresholds, not rules:

| Signal | Reference threshold |
| --- | --- |
| Rows in one table | ≥ 50M: partition; ≥ 200M: consider sharding |
| Write load | ≥ 3,000 TPS sustained |
| Latency | p99 of common queries > 120 ms even after tuning |
| Maintenance | VACUUM, index builds, backups take hours |

Sharding costs you a lot: global unique and foreign keys, cross-shard transactions and joins, global secondary indexes, routing, rebalancing. The full list is in the "Partition or shard" table in [the partitioning post](/en/posts/join-algorithm-va-partition#7-partitioning-a-table).

:::tradeoff[Shard the RDBMS yourself, use middleware, or move to a self-sharding system]{level=senior}
- **Sharding in the application**: full control, no extra infrastructure; but every query must carry the shard key, and resharding is a big project.
- **Middleware** (Vitess, Citus, ShardingSphere): routing and resharding come with tools; it's one more layer to run and understand deeply.
- **Self-sharding systems** (Cassandra, MongoDB, TiDB, DynamoDB): sharding is built in; in exchange you accept that system's data model and limits.
:::

## 2. Range, hash and consistent hashing

**Key idea:** the sharding strategy decides two things: whether data spreads evenly, and whether range queries stay cheap. No strategy gives you both.

| Strategy | How it works | Pros | Cons |
| --- | --- | --- | --- |
| Range | `created_at` 2024 → shard 0, 2025 → shard 1… | Simple, matches the business, cheap range queries | Needs tuning to stay even; **hot spots** |
| Hash | `hash(key) % N` | Spreads both data and load evenly | Range queries hit every shard; unusually hot keys still happen |
| Directory | A lookup table `key → shard` | Flexible, can move single keys | The lookup table is a point of failure and a bottleneck, must be cached |

A range hot spot example: a news feed partitions the `post` table by `created_date`, and 98% of traffic hits the newest partition. Shard that way and one machine does all the work while the rest sit idle.

Hash is the default, but `hash % N` has a hole: add one shard (N → N+1) and about N/(N+1) of the keys move. Two fixes:

- **Logical shards**: pre-split into many logical shards (say 1,024). `hash % 1024` never changes; only the "logical shard → physical server" map changes when you add machines. Redis Cluster does exactly this with 16,384 slots.
- **Consistent hashing**: put servers and keys on a hash ring; a key belongs to the nearest server going clockwise. A new server only takes keys from one arc of the ring, so about 1/N of the keys move. Use many virtual nodes per server to keep it even. Cassandra and DynamoDB use this idea.

```mermaid
flowchart LR
  K[order user_id=42] --> H["hash(42) % 1024 = 517"]
  H --> M{Logical → physical map}
  M -->|0–255| D0[(DB 0)]
  M -->|256–511| D1[(DB 1)]
  M -->|512–767| D2[(DB 2)]
  M -->|768–1023| D3[(DB 3)]
```

:::pitfall[Hashing still leaves hot keys]{level=senior}
Hashing spreads **keys** evenly, not **load**. A celebrity with 100 million followers, a shop with 30% of the orders on a sale day: every request for that key still lands on one shard. To handle it: split the hot key into sub-keys (`celeb:42#0..#15`), cache in front, or give the hot key its own shard through a directory.
:::

## 3. Choosing a shard key: three properties

**Key idea:** list the most common queries first, then pick a key those queries always carry. A good key meets as many of these three properties as possible.

1. **It's the reference entity**: related data sits on one shard, so the main queries don't hit many shards. For example, orders and order items both go by `user_id`.
2. **It's small**: the key appears in every table, every index and every routing decision. A `bigint` beats a long string.
3. **It has many distinct values (high cardinality)**: so data spreads evenly. `country_code` has only ~200 values; if Vietnam has most of the users, one shard is overloaded.

One more practical condition: the key **doesn't change** over time. Shard by the user's `city_id` and you have to move data every time a user moves house.

## 4. Four case studies

**Key idea:** the same line of thinking (main query → key → primary key) gives four different answers, including "don't shard".

| System / table | Main queries | Strategy, key | Primary key |
| --- | --- | --- | --- |
| E-commerce / `order` | Create an order, a user's order history, order details | `HASH(user_id)` | `(order_id, user_id)` |
| Payments / `transaction` | Create a transaction, history for both debit and credit sides, details | **Don't shard** (until you must) | `transaction_id` |
| Monitoring / `metric_log` | Write device metrics by time, view one device's history, delete old data | `HASH(device_id)` then nested `RANGE(timestamp)`; better: a time-series DB | `(device_id, timestamp)` |
| Chat (Discord) / `message` | Send a message, view a channel's history | `HASH(channel_id)` | `(channel_id, message_id)`, sorted by `message_id` |

A few points that need explaining:

- **Order**: "order details" only has `order_id`. A neat trick is to **embed the shard key in the ID**: a few bits of `order_id` hold the user's logical shard, so reading the ID tells you the shard, no lookup needed.
- **Transaction**: one transaction belongs to **two** accounts. Shard by the debit side and the credit side's history has to ask every shard. When you really must shard, the double-entry model helps: each transaction produces two `ledger_entry` rows, each sharded by its own `account_id`, written with a saga/outbox instead of one transaction.
- **Metric**: nested partitioning works but is hard to operate; TimescaleDB does it for you (see [choosing a database](/en/posts/chon-database-sql-nosql-newsql#5-time-series-and-search)).
- **Discord**: sorted by `message_id`, not `created_at`, because `message_id` is a Snowflake ID: increasing over time, unique, and no collisions when two messages arrive in the same millisecond.

::::deep[Snowflake IDs and embedding the shard in the ID]
A Snowflake ID is a 64-bit number: 1 sign bit, 41 bits of milliseconds since an epoch (enough for ~69 years), 10 machine bits (1,024 machines), 12 sequence bits (4,096 IDs per ms per machine). Consequences:

- Sorting by ID ≈ sorting by time, so one index `(channel_id, message_id)` both locates the channel and paginates by time.
- No coordination between machines to hand out IDs.
- A clock that jumps backwards (NTP adjustment) can produce duplicates; a good implementation waits or refuses when it notices.

Embedding the shard: replace the 10 machine bits with 10 bits for the user's logical shard (Instagram did something like this with PostgreSQL schemas). Then `order_id` carries its own shard, and "order details by id" goes straight to the right shard.

Minimal Java code:

```java
long nextId(long logicalShard) {          // 0..1023
  long now = System.currentTimeMillis() - EPOCH;
  synchronized (this) {
    if (now == lastMs) {
      seq = (seq + 1) & 0xFFF;
      if (seq == 0) now = waitNextMs(lastMs);   // used up all 4,096 IDs in this ms
    } else {
      seq = 0;
    }
    lastMs = now;
    return (now << 22) | (logicalShard << 12) | seq;
  }
}
```
::::

## 5. Cross-shard queries and routing

**Key idea:** every query without the shard key is expensive. Design so common queries always carry the key, and replicate data for the rest.

- **Routing**: in the application (a `ShardRouter` that picks a `DataSource`, for example Spring's `AbstractRoutingDataSource`), or through a proxy (Vitess `vtgate`, ShardingSphere-Proxy).
- **Scatter-gather**: ask every shard and merge. Fine for rare admin tasks, not for user-facing APIs: latency equals the slowest shard and load is multiplied by N.
- **Global secondary index**: to find orders by `shop_id` when sharding by `user_id` → maintain an `order_by_shop` table sharded by `shop_id`, updated asynchronously through outbox/CDC. Or push it to Elasticsearch.
- **Joins**: only within one shard (same key). Small tables that rarely change (categories, config) are **replicated** to every shard.
- **Global pagination** (the 20 newest orders across the whole system): take the top 20 from each shard and merge; it's expensive, so it's usually read from an analytics store.

:::pitfall[The database no longer guarantees global uniqueness]{level=mid}
A unique `email` on a `user` table sharded by `user_id`: each shard checks only its own part, so two shards can accept the same email. You need a lookup table `email → user_id` sharded by `email` (written first, with a unique constraint), or make `email` the shard key of that lookup table.
:::

## 6. Resharding without downtime

**Key idea:** do it once for several years (many logical shards, few physical ones), so later resharding just moves whole logical shards to new machines instead of rehashing every row.

Example starting point: 1,024 logical shards on 16 physical databases (64 logical per DB). When one DB is overloaded, move half of its logical shards to a new DB:

1. **Background copy**: snapshot + change capture (binlog/WAL, for example Debezium or Vitess VReplication) so the new DB catches up.
2. **Verify**: compare row counts and checksums per logical shard.
3. **Cutover**: block writes to those logical shards for a few seconds, wait for lag to reach 0, switch the routing map, reopen writes.
4. **Clean up**: keep the old data for a while so you can roll back, then delete it.

:::tradeoff[Double-writes from the application or copying with CDC]{level=senior}
- **Double-write**: the application writes to both old and new places during the move. Easy to understand, but the two writes aren't atomic, you need a reconciliation job, and it's easy to miss a write path.
- **CDC** (reading the database's change log): no application changes, no missed write paths; in exchange you need CDC infrastructure and a moment of blocked writes at cutover.
- If the system ships tooling (Vitess `Reshard`, Citus `rebalance_table_shards`), use the tooling.
:::

Each physical shard should have a primary + replicas like any normal database. Reading from replicas means dealing with replication lag: a "write then read it back" flow (read-your-writes) should read from the primary, or pin the user to the primary for a few seconds after a write.

## Exercises

### Exercise 1: Sharding the trips table of a ride-hailing app

**Task:** a `trip` table with 2 billion rows and 4,000 new trips/s at peak. Queries: (a) a driver views their current trip and history, (b) a rider views their history, (c) operations view every active trip in a city, (d) customer support looks up a trip by `trip_id`. Pick a shard key, a primary key, and a way to serve all four queries.

::::deep[Solution to Exercise 1]
- There are two natural "owners", the rider and the driver, just like the payments problem. Pick **`HASH(rider_id)`** for the main table, because there are many riders, they spread evenly, and rider history is the most frequent query.
- `trip_id` is a Snowflake ID with the rider's logical shard embedded → (d) goes straight to the shard.
- (a) A side table `trip_by_driver(driver_id, trip_id, started_at, summary)` sharded by `driver_id`, updated through outbox → Kafka. A driver's **current** trip lives in Redis (`driver:{id}:current_trip`), no DB needed.
- (c) "Active trips per city" is hot, small data (tens of thousands of trips): keep it in Redis/a stream keyed by `city_id`, or in a service that tracks trip state; don't scatter-gather the DB.
- Primary key of the main table: `(rider_id, trip_id)`. 1,024 logical shards on 8 DBs to start: 4,000/8 = 500 write TPS per DB, leaving room for 2–3× growth.
::::

## Remember

- Name the signals that you need to shard, and why read-heavy load usually doesn't need it yet.
- Explain why `hash % N` makes resharding painful, and how logical shards / consistent hashing fix it.
- Pick a shard key for orders, transactions, metrics and messages, and explain the primary key.
- Know four ways to handle queries without the shard key.
- Walk through the steps of resharding without downtime.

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
