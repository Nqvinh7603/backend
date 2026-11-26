---
title: "How do HashMap, Hashtable, synchronizedMap, ConcurrentHashMap and CopyOnWriteArrayList differ under concurrency?"
level: mid
access: pro
order: 210
tags: [collections, concurrency, thread-safety]
posts: [java-collections-list-set-map, java-collections-ben-trong-jdk]
related: [concurrenthashmap-internals, fail-fast-iterator-cme, stack-queue-arraydeque, map-compute-merge-methods]
---

## Short answer

`HashMap` isn't thread-safe: concurrent writes can lose entries, corrupt `size`, and in Java 7 even create an infinite loop during resize. `Hashtable` and `Collections.synchronizedMap` are safe but lock the **whole map** for every operation. `ConcurrentHashMap` locks per bucket, reads without locking and offers atomic operations like `compute`/`merge` — it's the default choice. `CopyOnWriteArrayList` copies the entire array on each write, so it only fits read-heavy, rarely written data.

## Deep dive

| | Locking | Iterator | null | Use when |
|---|---|---|---|---|
| `HashMap` | none | fail-fast | allowed | single thread / read-only after safe publication |
| `Hashtable` | whole map | fail-fast | rejected | legacy, avoid |
| `synchronizedMap` | whole map | you must `synchronized` while iterating | as wrapped map | quick wrap, low contention |
| `ConcurrentHashMap` | per bucket + CAS | weakly consistent | rejected | default shared map |
| `CopyOnWriteArrayList` | lock on write, copy array | snapshot | allowed | listener lists, config |

### Synchronized collections still race

Each method is atomic, but a **sequence** of methods is not:

```java
if (!map.containsKey(k)) map.put(k, v);   // race, even with synchronizedMap
map.putIfAbsent(k, v);                    // atomic on ConcurrentHashMap
map.merge(k, 1, Integer::sum);            // safe counting
```

### Producer–consumer: which queue

Use a **bounded** `BlockingQueue`: `ArrayBlockingQueue` (one lock, fixed memory) or `LinkedBlockingQueue(capacity)` (separate put/take locks, higher throughput). An unbounded queue turns a slow consumer into an `OutOfMemoryError` a few hours later; a bounded one creates **backpressure**: producers block (`put`) or are rejected fast (`offer` with a timeout) so you can return 429/503. That's also why a production `ThreadPoolExecutor` should have a bounded queue and an explicit `RejectedExecutionHandler`.

## Tips & follow-ups

- Follow-up: is `ConcurrentHashMap.size()` exact? Only an estimate while writes are in flight; use `mappingCount()` for large maps.
- `Collections.unmodifiableList` is just a view: if the source changes, so does the view; for true immutability use `List.copyOf`.
- **Common misconception:** using `ConcurrentHashMap` makes your code thread-safe automatically. Multi-step logic (`get` then `put`) still races unless you use the atomic operations.
