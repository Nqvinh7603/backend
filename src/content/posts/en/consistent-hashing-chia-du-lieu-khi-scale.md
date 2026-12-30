---
status: hidden
title: "Consistent hashing and partitioning data as you scale"
description: "Add a fifth machine to a 4-machine cache cluster and 16 of 20 million keys change place, flooding the database. How a hash ring shrinks that number, with a small TreeMap router and figures from a real run."
date: 2026-12-11
area: system-design
level: mid
access: pro
kind: concept
series: system-design
tags: [consistent-hashing, partitioning, virtual-nodes, cache-cluster, scaling]
---

:::summary
If keys are placed by the remainder after dividing by the number of machines, changing that number moves almost every key. Consistent hashing puts machines and keys on one ring, so a new machine only moves the keys it takes over. Each machine needs about 100 to 200 points on the ring before the load evens out.
:::

A Redis cluster of 4 machines holds 20 million keys, placed by `hash(key) % 4`. The team adds a fifth machine, changes 4 to 5, and about 16 million keys are suddenly "not found" because the new calculation points at a different machine. The cache hit rate falls from 95% to about 20%, so the reads that reach the database go from 5% to 80%, which is 16 times more.

A key stays put only when dividing by 4 and by 5 leaves the same remainder, true for 4 numbers out of every 20. Going from 4 machines to 3 moves 75% of the keys.

## How a hash ring picks the machine for each key

**Machines and keys are hashed onto one circle, the hash ring. Walk clockwise from the key, and the first machine you meet owns it.**

```mermaid
flowchart TD
  K["Key: hashed to a point"] --> R["Ring 0 … 2^32"]
  R --> N["Walk to the next node"]
  A["Add a node"] --> M["Only the slice before it moves"]
```

Adding a machine adds one mark. Only the keys between the new mark and the one before it move to the new machine. With 5 machines, about a fifth of the keys move on average.

## Virtual nodes spread keys evenly across machines

**With one mark per machine the load is very uneven, because the marks land at random. Many marks per machine, called virtual nodes, even it out.**

I ran 100,000 keys through 4 machines, then added a fifth:

| Method | Keys per machine | Keys moved |
| --- | --- | --- |
| 1 mark per machine | 13,093 to 49,319 | 29,885, all from the one next to it |
| 160 marks per machine | 23,224 to 26,900 | 20,923, from all four old machines |
| Remainder | | 80,142 |

```java
class ConsistentHashRouter {
    private final TreeMap<Long, String> ring = new TreeMap<>();
    private static final int VNODES = 160;

    void addNode(String node) {
        for (int i = 0; i < VNODES; i++) ring.put(hash(node + "#" + i), node);
    }

    String route(String key) {
        var e = ring.ceilingEntry(hash(key));                  // first mark from the key onwards
        return (e != null ? e : ring.firstEntry()).getValue(); // past the end, wrap to the start
    }

    private long hash(String s) {                              // Guava; needs an even hash
        return Hashing.murmur3_128().hashString(s, UTF_8).asLong();
    }
}
```

- Forget the wrap-around and keys sitting after the last mark hit a `NullPointerException`, which is rare enough to slip past tests.
- Don't use `String.hashCode()`: similar strings such as `node1#1` and `node1#2` give numbers right next to each other, so the marks crowd into one part of the ring.
- When a machine dies, its keys are spread over the three that are left, not piled onto one neighbour.
- A machine with twice the capacity gets twice as many marks.

## Redis Cluster and the limits of consistent hashing

**With Redis Cluster you don't need to write a ring: it divides keys into 16,384 fixed hash slots, and a new machine takes over some of them.**

Writing one makes sense only when your client spreads keys over several independent caches, or when you want a user to always reach the same server. There are two things a ring can't do:

- A key that is read too often (a hot key) still lives entirely on one machine and needs [its own treatment](https://steelreed.com/en/interview/caching-redis/redis-latency-hot-key-big-key/).
- Hashed keys lose their order, so reading a continuous range of keys means asking every machine.

## Exercises

### Exercise 1: Find the bug in an AI-written hash ring router

The AI writes this with the note "consistent hashing, adding a machine moves only a few keys". Where is it wrong, and which test proves it?

```java
String route(String key) {
    List<String> nodes = new ArrayList<>(ring.values());
    return nodes.get(Math.floorMod(key.hashCode(), nodes.size()));
}
```

::::deep[Solution to Exercise 1]
The code builds a ring but never uses the order of the marks on it. This still takes a remainder, only over a longer list because each machine appears 160 times. It has to find the next mark with `ceilingEntry`.

The test: take 100,000 keys, record each key's machine with 4 machines, add the fifth and count how many changed. A run of the code above gave 78,717, while the correct router gives about 20,000. A limit of 25,000 catches it immediately.
::::

Splitting a database runs into the same problem, and the more common answer there is [logical shards](https://steelreed.com/en/posts/sharding-chon-shard-key-va-resharding/).

## Useful phrases for interviews

- "With hash mod N, adding one machine reshuffles almost every key."
- "Consistent hashing moves only about one N-th of the keys when a node joins."
- "We give each server around 160 virtual nodes to even out the load."
- "Redis Cluster solves the same problem with 16,384 fixed slots."
- "Consistent hashing doesn't help with a hot key; that needs replication or key splitting."
