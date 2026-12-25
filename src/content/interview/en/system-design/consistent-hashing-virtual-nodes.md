---
title: "What is consistent hashing: why does `hash % N` break when you add a node, and what are virtual nodes for?"
level: mid
access: free
order: 250
subtopic: building-blocks
tier: extended
tags: [consistent-hashing, partitioning, cache-cluster, scaling]
posts: [consistent-hashing-chia-du-lieu-khi-scale]
related: [db-sharding-consistent-hashing-resharding, load-balancer-how-it-works, redis-replication-sentinel-cluster]
quiz:
  question: "A 4-node cache cluster places keys with `hash(key) % 4`. What happens when you add a fifth node?"
  options:
    - "About 80% of keys change node, and a flood of cache misses hits the DB"
    - "Only about 20% of keys move to the new node; the rest stay put"
    - "No key moves, because a key's hash never changes"
    - "The new node stays empty until the old keys expire"
  answer: 0
  why: "With `% N`, changing N from 4 to 5 moves most keys (~4/5), so the cache is nearly empty again. Moving only ~1/N of keys is a property of consistent hashing, not of modulo."
  wrong:
    - "That is consistent hashing. With `% N`, changing N gives most keys a different remainder."
    - "The hash stays the same, but the divisor goes from 4 to 5, so the remainder changes."
    - "The new formula applies at once, so about 1/5 of keys point to the new node from the first read."
---

## Short answer

**Consistent hashing** puts nodes and keys on **one number ring**; a key belongs to the next node after it. Adding a node moves only **~1/N of the keys**.

| Placement | Adding a 5th node to 4 |
| --- | --- |
| `hash % N` | ~80% of keys move |
| Hash ring | ~20% of keys move |
| Ring + virtual nodes | ~20%, spread across all nodes |

**3 points to say:**

1. With `% N`, changing N moves almost every key.
2. On a ring, only the slice next to the new node moves.
3. Virtual nodes even out the load.

## 1. Why does `hash % N` break on resize?

Like assigning mail routes by "house number mod 4": add a fifth carrier and almost every house gets a new carrier. For a cache, that means a wave of **cache misses** (key not found in cache) hitting the DB.

```java
Math.floorMod("user:42".hashCode(), 4); // node 1
Math.floorMod("user:42".hashCode(), 5); // node 2: it moved
```

## 2. How does the ring work?

- **Ring**: the hash space 0 … 2^32, with the end joined to the start.
- **Find a node**: hash the key, walk to the first node after it (`TreeMap.ceilingEntry`).
- **Add a node**: it takes only the keys in the slice just before it.

## 3. What do virtual nodes fix?

With few nodes the positions are uneven, and one node may own half the keys. Each real node gets **100–200 virtual points**; a machine twice as strong gets twice as many. When a node dies, its load spreads over many nodes.

## Follow-up questions

- **Who uses it?** Cassandra, DynamoDB; Redis Cluster uses 16,384 fixed slots for the same goal.
- **For a database?** You still have to move data; see [resharding](https://steelreed.com/en/interview/data-modeling/db-sharding-consistent-hashing-resharding/).
- **Trap:** "Consistent hashing fixes hot keys." It doesn't; one hot key still lives on one node.
