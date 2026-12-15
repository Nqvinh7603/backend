---
status: hidden
title: "Consistent hashing and partitioning data as you scale"
description: "Why placing keys with hash % N moves almost every key when you add a machine, how a hash ring moves only about 1/N of them, how virtual nodes even out the load, and a small TreeMap-based ConsistentHashRouter in Java."
date: 2026-12-11
area: system-design
level: mid
access: pro
kind: concept
series: system-design
tags: [consistent-hashing, partitioning, virtual-nodes, cache-cluster, scaling]
---

:::summary
```mermaid
flowchart TD
  K["Key: hashed to a point"] --> R["Ring 0 … 2^32"]
  R --> N["Walk to the next node"]
  A["Add a node"] --> M["Only the slice before it moves"]
```

- With `hash % N`, going from 4 to 5 machines moves about **80% of keys**.
- **Consistent hashing** puts nodes and keys on one ring; adding a node moves only **~1/N of the keys**.
- **Virtual nodes** (100–200 points per machine) even out the load and let a stronger machine take more.
- Used for cache clusters, data partitioning and sticky routing; Redis Cluster uses 16,384 fixed slots for the same goal.
- It doesn't fix **hot keys**: one hot key still lives on exactly one machine.

**Read on if:** you are about to add machines to a cache or data cluster and don't want the DB flooded.
:::

## 1. The problem

A 4-machine Redis cluster holds 20 million keys placed with `hash(key) % 4`. Add a fifth machine at peak: about 16 million keys suddenly "vanish", the hit rate drops from 95% to 20%, and the DB gets 15× the queries and slows down.

## 2. Key idea

Think of mail routes: if the rule is "house number mod number of carriers", one new carrier changes the carrier of almost every house. Consistent hashing changes the rule: houses and carriers sit on **one circle**, and each house belongs to the next carrier after it. A new carrier just takes part of a neighbour's stretch.

| Placement | Adding a 5th machine to 4 | A machine dies |
| --- | --- | --- |
| `hash % N` | ~80% of keys move | ~75% of keys move (4 → 3) |
| Hash ring | ~20% of keys, taken from one neighbour | load lands on one neighbour |
| Ring + virtual nodes | ~20% of keys, taken evenly from all | load spreads over all machines |

### 2.1 What are virtual nodes for?

With 4 machines, 4 points on the ring land unevenly, and one machine may own half of it. Give each machine **100–200 virtual points** and the slices become small and even. A machine twice as strong gets twice as many points.

| Use when | Don't use when |
| --- | --- |
| The machine count changes (scaling, failures) | The machine count is fixed and rarely changes |
| Client-side cache clusters, home-made partitioning | A slot mechanism exists already (Redis Cluster, Kafka partitions) |
| You want to move as little data as possible on resize | You need range queries over keys |

## 3. In Java

```java
class ConsistentHashRouter {
    private final TreeMap<Long, String> ring = new TreeMap<>();
    private static final int VNODES = 160;

    void addNode(String node) {
        for (int i = 0; i < VNODES; i++) ring.put(hash(node + "#" + i), node);
    }

    String route(String key) {
        var e = ring.ceilingEntry(hash(key));          // first point after the key
        return (e != null ? e : ring.firstEntry()).getValue(); // wrap around at the end
    }

    private long hash(String s) {                      // needs an even hash, not String.hashCode
        return Hashing.murmur3_128().hashString(s, UTF_8).asLong();
    }
}
// 4 nodes, 100,000 keys, add a 5th: ~20,000 keys change node (hash % N: ~80,000)
```

Other languages: Go has `stathat/consistent`; Node.js has `hashring`.

## 4. Working with AI

**Delegate to AI:** the router, plus a test that counts keys changing node when machines are added and removed.

**Check yourself:**

- [ ] The hash spreads evenly (murmur, xxHash), not `String.hashCode`.
- [ ] Virtual nodes exist and their count is configurable.
- [ ] It wraps to the first point at the end of the ring (`firstEntry`).
- [ ] A test shows that adding 1 machine to N moves about 1/(N+1) of keys.

## 5. Exercises

### Exercise 1: Review AI-written code

The AI wrote this "consistent hashing" router and says "adding a machine moves only a few keys":

```java
String route(String key) {
    List<String> nodes = new ArrayList<>(ring.values());
    return nodes.get(Math.floorMod(key.hashCode(), nodes.size()));
}
```

::::deep[Solution to Exercise 1]
- It is still `hash % N`, just over a different list: adding a machine moves ~80% of keys. It must find the next point on the ring with `ceilingEntry`.
- `ring.values()` repeats each machine 160 times; the list is longer but it is still modulo.
- A test proves it: 100,000 keys, count the keys that move going 4 → 5; the correct answer is close to 20,000.
::::

## Summary

- `hash % N` plus a change in N = almost every key moves.
- Hash ring: a key belongs to the next node; adding a node moves ~1/N of keys.
- Virtual nodes even out load and follow machine strength.
- It doesn't fix hot keys; a hot key still sits on one machine.

Read more: [Sharding: choosing a shard key and resharding](/en/posts/sharding-chon-shard-key-va-resharding).

## Useful phrases for interviews

- "With hash mod N, adding one machine reshuffles almost every key."
- "Consistent hashing moves only about one N-th of the keys when a node joins."
- "We give each server around 160 virtual nodes to even out the load."
- "Redis Cluster solves the same problem with 16,384 fixed slots."
- "Consistent hashing doesn't help with a hot key; that needs replication or key splitting."
