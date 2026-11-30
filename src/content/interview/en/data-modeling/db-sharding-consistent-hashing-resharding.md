---
title: "How do you reshard when adding shards, and how do consistent hashing and virtual nodes help?"
level: senior
access: pro
order: 840
subtopic: partition-sharding
tags: [sharding, consistent-hashing, resharding]
posts: [sharding-chon-shard-key-va-resharding]
related: [shard-key-selection-cross-shard-queries, partition-vs-sharding]
---

## Short answer

With `hash % N`, **changing N moves most keys**: 8 → 12 moves about 2/3 of the data. The practical approach for databases: **pre-split into many logical shards** (say 1,024), keep a **logical → machine map**, and move whole logical shards. **Consistent hashing** places nodes and keys on a ring: adding a node moves only about **1/(N+1)** of the keys.

## 1. Why is `hash % N` hard to scale?

| Machine change | Share of keys that move |
|---|---|
| 4 → 5 | ~80% |
| 8 → 12 | ~2/3 |
| Consistent hashing, N → N+1 | ~1/(N+1) |

## 2. How do you reshard 8 → 12 with logical shards?

1. `logical = hash(user_id) % 1024`; initially each machine holds 128 logical shards.
2. Pick about 1/3 of the logical shards to move to the 4 new machines; copy with **snapshot + CDC**.
3. Verify checksums, **cut over group by group**: block writes for a few seconds, let CDC catch up, switch the map, reopen writes.
4. Clean up old data after an observation period.

Vitess, Citus and DynamoDB/Cassandra all rely on "**many more pieces than machines**".

## 3. How does consistent hashing work?

```java
TreeMap<Long, Node> ring = new TreeMap<>();
Node locate(String key) {
  var e = ring.ceilingEntry(hash(key));                     // first node clockwise
  return (e != null ? e : ring.firstEntry()).getValue();    // wrap around
}
```

A new node takes over one arc; only keys in that arc move from the next node. Removing a node shifts its keys to the next one: **without vnodes, that node carries double**.

## 4. What do virtual nodes solve?

Each physical node becomes **many points** on the ring:

- **More even load**: imbalance shrinks roughly as `1/√v` as the vnode count `v` grows.
- **A dead node's load spreads over many nodes**.
- **Stronger nodes** get more vnodes (weighting).

The cost: a routing table of N × v points; streaming and repair touch many machines. Cassandra used to default to 256 tokens per node; since 4.0 it's 16, with a better token allocation algorithm.

## Summary

- `hash % N` moves most keys when machines are added.
- Pre-split into many logical shards, move them whole.
- Consistent hashing: adding a node moves ~1/(N+1) of keys.
- Virtual nodes even out load and spread a dead node's share.

## Follow-up questions

- **How many logical shards?** Plenty from the start (a power of 2): cheap at first, saves you later.
- **What about hot keys?** Consistent hashing spreads keys evenly, not load when one key is hot.
- **Any alternative?** Rendezvous hashing, simple when the node count is small.
- **Trap:** "Consistent hashing eliminates data movement." It only reduces how much moves.
