---
title: "What is a race condition? How do you fix count++ on a shared variable?"
level: mid
access: pro
order: 50
tags: [race-condition, atomic, distributed-lock]
posts: [race-condition-volatile-deadlock, toan-tu-va-re-nhanh-java, mang-va-chuoi-java]
related: [synchronized-how-it-works, java-cas-atomic-classes, volatile-happens-before]
---

## Short answer

A race condition is when the result depends on how threads interleave while accessing shared data, with at least one of them writing. `count++` is three steps (read, add, write), so two threads can both read 5 and both write 6. Fix it with `synchronized`/a lock, with `AtomicInteger.incrementAndGet()` / `LongAdder`, or by not sharing state at all.

## Deep dive

Two common shapes:
- **Read-modify-write**: `count++`, `map.put(k, map.get(k) + 1)`.
- **Check-then-act**: you check, then act on a result that is already stale.

```java
// Wrong: two threads both see left = 1, both decrement, oversell
if (left.get() > 0) left.decrementAndGet();

// Right: check and decrement in one atomic operation
left.getAndUpdate(v -> v > 0 ? v - 1 : v);
```

Using `AtomicInteger` for each step is still wrong if you combine two operations: atomic steps don't make the sequence atomic. For maps, use `ConcurrentHashMap.merge(k, 1, Integer::sum)` or `compute`.

**Multiple instances**: `synchronized` only locks within one JVM. With 3 pods you have three independent locks and you still oversell. Push atomicity down to the shared resource:
- A conditional SQL statement: `UPDATE stock SET qty = qty - 1 WHERE id = ? AND qty > 0`, then check the affected row count.
- Optimistic locking (`@Version`) or `SELECT ... FOR UPDATE`.
- Redis `DECR`/a Lua script, or a distributed lock (Redisson) with a fencing token when truly needed.

## Tips & follow-ups

- Follow-up: "How do you reproduce a race in a test?" → start many threads simultaneously with a `CountDownLatch` and loop many times; or use jcstress.
- Senior signal: prefer database constraints (conditions in `UPDATE`, unique constraints) because they're correct regardless of instance count.
- For highly contended counters, `LongAdder` beats `AtomicLong` because it spreads updates across cells.
- **Common misconception:** "using Atomic classes removes race conditions". Check-then-act across two calls is still a race.
