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

A Redis cluster of 4 machines holds 20 million keys, and `hash(key) % 4` decides which machine a key lives on. It feels tight at rush hour, so the team adds a fifth machine and changes 4 to 5. About 16 million keys are suddenly "not found". They're still there, but the new calculation points at a different machine.

The cache hit rate falls from 95% to about 20%. The database used to answer 5% of reads and now gets 80%, which is 16 times more. A machine added to relieve the load has taken down the thing standing behind it.

A key stays put only when dividing by 4 and by 5 leaves the same remainder, and that's true for 4 numbers out of every 20. Removing a machine is similar: going from 4 to 3 moves 75% of the keys.

## Put machines and keys on one circle

Picture a clock face. Hash each machine's name to a number and mark it on the circle. Hash a key to a number and mark that too. From the key's position walk clockwise, and the first machine you meet owns the key.

```mermaid
flowchart TD
  K["Key: hashed to a point"] --> R["Ring 0 … 2^32"]
  R --> N["Walk to the next node"]
  A["Add a node"] --> M["Only the slice before it moves"]
```

Adding a machine adds one mark. Only the keys between the new mark and the one before it change owner, and the others never notice that someone arrived. With 5 machines, about a fifth of the keys move on average.

## Four marks are not even

I ran 100,000 keys through 4 machines with one mark each. One machine ended up with 49,319 keys and the smallest had 13,093. The marks land at random, so the gaps between them are very uneven. Adding a fifth machine took 29,885 keys, all from the one machine next to it.

The cure is to give each machine many marks, called virtual nodes. With the same 100,000 keys and 160 marks per machine, each one held between 23,224 and 26,900 keys. Adding the fifth machine moved 20,923 keys, and all four old machines contributed. Taking the remainder moved 80,142 of the same keys.

This also helps when a machine dies. Its share is spread over the three that are left, where a single mark would drop everything on one neighbour and take that one down as well. A machine that is twice as strong gets twice as many marks.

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

`TreeMap` keeps the marks in order and `ceilingEntry` finds the next one. Forget the wrap-around and keys sitting after the last mark hit a `NullPointerException`, which is rare enough to slip past tests. Don't use `String.hashCode()` here: similar strings such as `node1#1` and `node1#2` give numbers right next to each other, so the marks bunch up.

## Before you write your own

Redis Cluster already handles this in another way: 16,384 fixed slots, each machine holding some of them, and a new machine takes over a share. If you're on it, you don't need a ring. Writing one makes sense only when your client spreads keys over several independent caches, or when you want a user to always reach the same server.

There are also two things a ring can't do. A key that is too hot still lives entirely on one machine and needs [its own treatment](https://steelreed.com/en/interview/caching-redis/redis-latency-hot-key-big-key/). And hashed keys lose their order, so reading a continuous range of keys means asking every machine.

## Exercises

### Exercise 1: The router the AI wrote

The AI writes this with the note "consistent hashing, adding a machine moves only a few keys". Where is it wrong, and which test proves it?

```java
String route(String key) {
    List<String> nodes = new ArrayList<>(ring.values());
    return nodes.get(Math.floorMod(key.hashCode(), nodes.size()));
}
```

::::deep[Solution to Exercise 1]
The ring exists but isn't used. This still takes a remainder, only over a longer list because each machine appears 160 times. It has to find the next mark with `ceilingEntry`.

The test: take 100,000 keys, record each key's machine with 4 machines, add the fifth and count how many changed. A run of the code above gave 78,717, while the correct router gives about 20,000. A limit of 25,000 catches it immediately.
::::

Splitting a database runs into the same problem, and the more common answer there is [logical shards](https://steelreed.com/en/posts/sharding-chon-shard-key-va-resharding/).

## Useful phrases for interviews

- "With hash mod N, adding one machine reshuffles almost every key."
- "Consistent hashing moves only about one N-th of the keys when a node joins."
- "We give each server around 160 virtual nodes to even out the load."
- "Redis Cluster solves the same problem with 16,384 fixed slots."
- "Consistent hashing doesn't help with a hot key; that needs replication or key splitting."
