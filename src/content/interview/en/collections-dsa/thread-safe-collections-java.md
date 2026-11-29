---
title: "How do HashMap, Hashtable, synchronizedMap, ConcurrentHashMap and CopyOnWriteArrayList differ under concurrency?"
level: mid
access: pro
order: 420
subtopic: concurrent-collections
tags: [collections, concurrency, thread-safety]
posts: [java-collections-list-set-map, java-collections-ben-trong-jdk]
related: [concurrenthashmap-internals, fail-fast-iterator-cme, stack-queue-arraydeque, map-compute-merge-methods]
---

## Short answer

**`HashMap` isn't thread-safe**: concurrent writes can lose entries and corrupt `size`, and on Java 7 a resize could even create an infinite loop. **`Hashtable` and `synchronizedMap`** are safe but **lock the whole map** for every operation. **`ConcurrentHashMap`** locks per bucket, reads without locking, and offers atomic operations like `compute`/`merge`: **the default choice**. **`CopyOnWriteArrayList`** copies the whole array on every write and only fits **read-heavy, write-rare** data.

## 1. How do the five options differ?

| Type | Locking | Iterator | `null` | Use when |
|---|---|---|---|---|
| `HashMap` | none | fail-fast | allowed | one thread, or read-only after safe publication |
| `Hashtable` | the whole map | fail-fast | forbidden | legacy, don't use |
| `synchronizedMap` | the whole map | you must `synchronized` while iterating | as the wrapped map | a quick wrapper under low load |
| `ConcurrentHashMap` | per bucket + CAS | weakly consistent | forbidden | the default for shared maps |
| `CopyOnWriteArrayList` | locks on write, copies the array | snapshot | allowed | listener lists, configuration |

## 2. Where do synchronized collections still race?

Each method is atomic, but **a sequence of methods isn't**:

```java
if (!map.containsKey(k)) map.put(k, v);   // a race, even with synchronizedMap
map.putIfAbsent(k, v);                    // atomic on ConcurrentHashMap
map.merge(k, 1, Integer::sum);            // safe counting
```

## 3. Why pick `ConcurrentHashMap` over `synchronizedMap`?

- **Locking**: `synchronizedMap` has one lock for the whole map; `ConcurrentHashMap` (Java 8+) locks only the bucket being written, and reads take no lock.
- **Iteration**: with `synchronizedMap` you must wrap the loop in `synchronized (map)`, otherwise you may get `ConcurrentModificationException` (fail-fast is best effort, not a guarantee). `ConcurrentHashMap` iterates freely and sees "roughly current" data.
- **Atomic operations**: a cache that loads once per key:

```java
cache.computeIfAbsent(userId, id -> loadUser(id));  // loadUser runs once per key
```

## 4. Which queue for producer–consumer?

**A bounded `BlockingQueue`**:
- **`ArrayBlockingQueue`**: one lock, fixed memory.
- **`LinkedBlockingQueue(capacity)`**: separate put/take locks, higher throughput.

An unbounded queue turns a slow consumer into **an `OutOfMemoryError` a few hours later**. A bounded queue creates **backpressure**: producers block (`put`) or get rejected quickly (`offer` with a timeout) so you can return 429/503.

That's also why a production `ThreadPoolExecutor` should have **a bounded queue** and an explicit `RejectedExecutionHandler`.

## Summary

- `HashMap` is unsafe with concurrent writers.
- `Hashtable`/`synchronizedMap`: one lock for the whole map.
- `ConcurrentHashMap`: the default; use `putIfAbsent`/`compute`/`merge`.
- `CopyOnWriteArrayList`: many reads, rare writes.
- Producer–consumer: a bounded `BlockingQueue`.

## Follow-up questions

- **Is `ConcurrentHashMap.size()` exact?** Only an estimate during concurrent writes; for large maps use `mappingCount()`.
- **Why does `ConcurrentHashMap` forbid `null`?** `get(k) == null` must mean only "no such key"; with `null` values, another thread could change the map between `get` and `containsKey`, so you couldn't tell the cases apart.
- **What must the `computeIfAbsent` function avoid?** It runs while holding the bucket lock: no slow work (HTTP, long DB calls) and no changes to the same map inside it. For slow loads, cache a `CompletableFuture` instead of the value.
- **Is `Collections.unmodifiableList` immutable?** It's only a view: if the source list changes, so does the view; for true immutability use `List.copyOf`.
- **Trap:** "Using `ConcurrentHashMap` makes the code thread-safe." Multi-step logic (`get` then `put`) still races without atomic operations.

::::deep[Hashtable details, sorted maps for many threads]
- `Hashtable` dates from Java 1.0: every method is `synchronized`, `null` keys/values are forbidden, default capacity is 11, and the index uses `%` rather than `& (n - 1)`. It has implemented `Map` since Java 1.2, but belongs to old code only.
- For a **sorted** map shared by many threads: `ConcurrentSkipListMap` / `ConcurrentSkipListSet` (O(log n), lock-free reads). Wrapping `TreeMap` in `synchronizedMap` brings back one lock for the whole map.
- Java 7's `ConcurrentHashMap` had 16 segments with one lock each; Java 8 dropped segments in favour of per-bucket locking plus CAS on empty buckets.
::::
