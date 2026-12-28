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

Consistent hashing puts nodes and keys on one number ring, and each key belongs to the first node you meet moving forward along the ring. Adding a node moves only about 1/N of the keys.

| Placement | Adding a 5th node to 4 |
| --- | --- |
| `hash % N` | ~80% of keys move |
| Hash ring | ~20% of keys move |
| Ring + virtual nodes | ~20%, spread across all nodes |

**3 points to say:**

1. With `% N`, changing N moves almost every key.
2. On a ring, only the slice next to the new node moves.
3. Virtual nodes even out the load.

## 1. `hash % N` moves about 80% of keys when N goes from 4 to 5

The key `user:42` sits on node 1 of a 4-node cache cluster. Add a fifth node and the formula points it at node 2:

```java
Math.floorMod("user:42".hashCode(), 4); // node 1
Math.floorMod("user:42".hashCode(), 5); // node 2: it moved
```

Node 2 doesn't have the key yet, so the next read is a cache miss. Out of any 20 consecutive hash values, 16 change node like this, which is 80%, and most of the read load lands on the DB.

## 2. A hash ring only moves the keys just before the new node

Hash values from 0 to 2^32 − 1 are joined end to start into a ring. Hash the key and take the first node after it, which in Java is `TreeMap.ceilingEntry`; past the end, wrap around to `firstEntry`.

A new node only takes the keys between the previous node and itself. Every other slice stays where it was.

## 3. Virtual nodes spread keys and a dead node's load

With few nodes the positions come out uneven, and one node may own half the keys. So each real node is placed at 100–200 points on the ring, and a machine twice as strong gets twice as many.

When a node dies, its load spreads over many others.

## Follow-up questions

- **Which systems use it?** Cassandra and DynamoDB. Redis Cluster uses 16,384 fixed slots for the same goal.
- **For a database?** It works, but you still have to move data; see [resharding](https://steelreed.com/en/interview/data-modeling/db-sharding-consistent-hashing-resharding/).
- **Trap:** Consistent hashing does nothing for a hot key. That key still lives on one node, and the node stays overloaded.
