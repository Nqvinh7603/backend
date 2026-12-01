---
title: "How do you reshard when adding shards, and how do consistent hashing and virtual nodes help?"
level: senior
access: pro
order: 640
subtopic: partition-sharding
tags: [sharding, consistent-hashing, resharding]
posts: [sharding-chon-shard-key-va-resharding]
related: [shard-key-selection-cross-shard-queries, partition-vs-sharding]
quiz:
  question: "Data is split by `hash(key) % 8`; you grow to 12 machines and switch to `% 12`. How much data must move?"
  options:
    - "Only about 1/3 of keys, those going to the 4 new machines"
    - "No key moves; the new machines only get new keys"
    - "Most keys, about 2/3, land on a different machine and must move"
    - "Only keys on the fullest machine are moved off"
  answer: 2
  why: "With modulo, changing N gives most keys a different result (8 → 12 moves about 2/3). The 1/3 figure belongs to consistent hashing, which moves only what the new machines take."
---

## Short answer

With `hash % N`, **changing N moves most keys**. The practical fix: **pre-split into many logical shards** and move whole blocks; **consistent hashing** moves only about **1/(N+1)** of keys when adding a node.

```mermaid
flowchart TD
  K["key"] -->|"hash % 1024"| L["Logical shard"]
  L -->|"mapping"| M["Physical machine"]
  M -->|"add machine"| X["Move whole<br/>logical shards"]
```

**3 points to say:**

1. **`hash % N`**: adding a machine relocates most keys (8 → 12 moves about **2/3** of the data).
2. Pre-split into many **logical shards** (e.g. 1,024), keep a **logical → machine map**, move whole blocks.
3. **Consistent hashing** moves only ~1/(N+1) of keys; **virtual nodes** even out load and spread the spillover when a node dies.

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

## Follow-up questions

- **How many logical shards?** Plenty from the start (a power of 2): cheap at first, saves you later.
- **What about hot keys?** Consistent hashing spreads keys evenly, not load when one key is hot.
- **Any alternative?** Rendezvous hashing, simple when the node count is small.
- **Trap:** "Consistent hashing eliminates data movement." It only reduces how much moves.
