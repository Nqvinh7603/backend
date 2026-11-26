---
title: "How do you reshard when adding shards, and how do consistent hashing and virtual nodes help?"
level: senior
access: pro
order: 1270
tags: [sharding, consistent-hashing, resharding]
posts: [sharding-chon-shard-key-va-resharding]
related: [shard-key-selection-cross-shard-queries, partition-vs-sharding]
---

## Short answer

With `hash % N`, changing N moves most keys: 8 → 12 moves about 2/3 of the data, 4 → 5 about 80%. The practical approach for databases: pre-split into many logical shards (e.g. 1,024) with a logical → physical map, and move whole logical shards only. Consistent hashing places nodes and keys on a hash ring; adding a node moves only about 1/(N+1) of keys, taken from the next node. Virtual nodes split each physical node into many points, evening out load and spreading a failed node's share across many nodes.

## Deep dive

### Resharding 8 → 12 with logical shards

1. Add `logical = hash(user_id) % 1024`; the initial map has 128 logical shards per machine.
2. Pick ~1/3 of the logical shards to move to the 4 new machines; copy with snapshot + CDC.
3. Verify checksums, cut over group by group: block writes for a few seconds, let CDC catch up, switch the map, resume writes.
4. Clean up old data after an observation period.

Vitess, Citus and DynamoDB/Cassandra all rely on the idea of "many more pieces than machines".

### Consistent hashing

```java
TreeMap<Long, Node> ring = new TreeMap<>();
Node locate(String key) {
  var e = ring.ceilingEntry(hash(key));
  return (e != null ? e : ring.firstEntry()).getValue();
}
```

A new node takes over an arc of the ring; keys in that arc previously belonged to the next node clockwise, and every other key stays put. Removing a node shifts its keys to the next node — without vnodes, that node's load doubles.

### Virtual nodes

With few points per node the arcs are very uneven; some nodes hold 2–3× as much as others; the imbalance shrinks roughly as `1/√v` with `v` vnodes. Stronger nodes get more vnodes (weighting). The cost: a routing table of N × v points, and each node neighbors many others, so streaming and repair touch many machines. Cassandra used to default to 256 tokens per node; 4.0 lowered it to 16 with a better token allocation algorithm.

## Tips & follow-ups

- Senior point: choose a large enough number of logical shards up front (a power of 2) — cheap now, a lifesaver later.
- Watch for hot keys: consistent hashing spreads keys evenly, not load when one key is hot.
- Rendezvous hashing is an alternative, simple when the node count is small.
- **Common misconception:** consistent hashing eliminates data movement — it only reduces how much has to move.
