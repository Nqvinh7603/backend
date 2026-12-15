---
title: "Inside Java Collections: ArrayList, LinkedList, ArrayDeque and HashMap"
description: "How ArrayList grows, why LinkedList and Stack are rarely the right choice, how HashMap hashes, treeifies and resizes, Java 21 Sequenced Collections, a Big-O cheat sheet, and building ArrayList and LinkedList yourself."
date: 2026-11-17
area: dsa
level: senior
access: pro_only
kind: concept
series: backend-fundamentals
tags: [arraylist, hashmap, arraydeque, amortized-analysis, load-factor, sequenced-collections]
---

> **Data structures** series: [1. Arrays, linked lists, stacks, queues](/en/posts/cau-truc-du-lieu) · [2. List, Set, Map](/en/posts/java-collections-list-set-map) · [3. TreeMap, Comparator, iterators](/en/posts/treemap-comparator-va-iterator) · **4. Inside ArrayList and HashMap**

:::summary
```mermaid
flowchart LR
  K["key.hashCode()"] --> M["h ^ (h >>> 16)"]
  M --> I["index = hash & (n - 1)"]
  I --> T["table[index]"]
  T --> B1["Node"] --> B2["Node"]
  T -. "bucket >= 8 and table >= 64" .-> RB["Red-black tree"]
```

- `ArrayList`: a lazily allocated array, 10 slots on the first `add`, ~1.5× growth when full; appending is O(1) **amortized**.
- `LinkedList` usually loses even for middle inserts: finding the position is still O(n), each node is ~24 bytes, scattered on the heap.
- Use `ArrayDeque` (a circular array) for stacks and queues, not `Stack` (extends `Vector`, every method `synchronized`).
- `HashMap`: index = `hash & (n - 1)`; a bucket with ≥ 8 nodes in a table ≥ 64 becomes a tree; above 0.75 the table doubles.
- Mutable keys: change a field used in `hashCode` after `put` and you can't `get` it back.

**Read on if:** you have a senior Java interview coming, or have seen `HashMap.get` return `null` for a key you just put.
:::

::::sheet
### How ArrayList grows
`ArrayList` is a **lazily** allocated array; when full it allocates one ~1.5x larger and copies over. Appending is **O(1) amortized** (averaged over the sequence); a single resize is O(n).

```java
var list = new ArrayList<String>(); // nothing yet
list.add("a");          // allocates 10 slots
// full: newCap = old + (old >> 1), Arrays.copyOf
// 10 → 15 → 22 → 33 ...
var big = new ArrayList<String>(10_000); // size known
```

### Why LinkedList is rarely right
`LinkedList` is a doubly linked list. Inserting in the middle still needs an **O(n) search**, and every node costs extra memory and sits scattered, so the CPU cache suffers.

| | ArrayList | LinkedList |
| --- | --- | --- |
| `get(i)` | O(1) | O(n) |
| Memory per element | 4-byte reference | ~24-byte node |
| Middle insert | O(n) shift | O(n) search + O(1) link |

### Use ArrayDeque, not Stack
`Stack` extends `Vector`: every method is `synchronized` and it exposes `get(i)`, breaking LIFO. **`ArrayDeque`** is a circular array, O(1) at both ends, no nodes.

- Stack: `push`, `pop`; queue: `offer`, `poll`
- `ArrayDeque` rejects `null` and isn't thread-safe
- Multithreaded: `ArrayBlockingQueue`, `LinkedBlockingQueue`
- In production: a **bounded** queue gives backpressure

### Inside HashMap
The **bucket** array is always a power of two; the key's hash picks the bucket. Past load factor **0.75** the table doubles.

```mermaid
flowchart TD
  K["key.hashCode()"] --> M["Spread: h ^ (h >>> 16)"]
  M --> I["index = hash & (n - 1)"]
  I --> B["Bucket: linked list"]
  B -->|"≥ 8 nodes, table ≥ 64"| T["Red-black tree O(log n)"]
```

### Choosing a collection
Know the underlying structure and the costs follow. `LinkedList` is cheap only when you already stand at the spot to change (via a `ListIterator`).

| Need | Use | Cost |
| --- | --- | --- |
| Access by index | `ArrayList` | O(1) |
| Stack, queue | `ArrayDeque` | O(1) amortized |
| Lookup by key | `HashMap` | O(1) average |
| Ordered keys | `TreeMap` | O(log n) |

### Remember
- Geometric growth gives O(1) amortized; `+10` each time is O(n²).
- `HashMap` isn't thread-safe: use `ConcurrentHashMap`.
- `LinkedHashMap` + `removeEldestEntry` is a simple LRU cache.
- Java 21: `getFirst()`, `getLast()`, `reversed()` on `List`.
### Interview points
- Why is `add` O(1) amortized? → 1.5x growth keeps total copying O(n).
- `hashCode()` always returns one number? → Every key lands in one bucket, much slower.
- Why a bounded queue? → Backpressure; no `OutOfMemoryError` when consumers lag.
### Common mistakes
- Mutable keys: change a `hashCode` field and you can never `get` it again.
- Calling `add` on `List.of(...)` or `Arrays.asList(...)`: `UnsupportedOperationException`.
- Relying on `ConcurrentModificationException` for thread safety.
::::

::::lab
**Task:** Build an in-memory index of 100,000 accounts for MiniWallet (Phase 0, `wallet-core`, package `miniwallet.core.index`), time lookups with a good key and a constant-`hashCode` key, then hit `ConcurrentModificationException`.

**Write yourself:** the keys, `AccountIndex`, `IndexBench` · **Agent may help with:** timing, data generation.

1. Create `record AccountId(String value)` and `AccountIndex<K>` wrapping `HashMap<K, Account>`, with `add`, `find(String id)`, `removeEmpty()`.
2. Create two bad keys whose `hashCode()` always returns 42: `BadComparableId` implements `Comparable`, `BadId` does not.
3. Write `IndexBench <n> <mode>`: `put` n accounts, then 10,000 `find` calls; print the time of each part.
4. Run `good` and `badComparable` with n = 100,000; explain why a bucket that became a red-black tree is still fast.
5. Write `removeEmpty` with `values().removeIf(...)` and a `for`-each version calling `map.remove`; test the latter with `assertThrows`.

### What you should see
```text
good          n=100,000  put all 38 ms  10,000 gets 13 ms
badComparable n=100,000  put all 173 ms  10,000 gets 42 ms
removeEmpty: 10000 removed, size 90000
removeEmptyBroken:
Exception in thread "main" java.util.ConcurrentModificationException
	at java.base/java.util.HashMap$HashIterator.nextNode(HashMap.java:1605)
[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
```

### Break it
Run mode `bad`: the key is not `Comparable`, so the bucket's tree cannot tell left from right and each `get` walks nearly all 100,000 nodes. The reference machine measured `put all 282,434 ms  10,000 gets 8,901 ms` (almost 5 minutes); with `n=20000` it is `put all 2,954 ms`.

### Questions the agent asks you
- Why does `HashMap` only treeify when a bucket has 8 nodes and the table has 64 slots?
- How does `removeIf` avoid the CME? With a `ConcurrentHashMap`, what does that `for` loop do?
- A key wrong in both `hashCode` and `equals`: how does the index fail differently from today?
::::

## 1. The problem

A login-session cache uses `HashMap<Session, User>` where `Session` has a `lastSeen` field used in `hashCode`. Every update to `lastSeen` makes the entry "vanish": `get` returns `null`, the map grows to **2 million entries** nobody can retrieve, then `OutOfMemoryError`.

## 2. Key idea

Each collection is a concrete structure: an array, a circular array, a linked list, a hash table. Know the structure and you can derive its costs and traps.

| Structure | Inside | Trap |
| --- | --- | --- |
| `ArrayList` | an array; when full, a new `old + (old >> 1)` array and a copy | each resize is O(n): latency spikes |
| `LinkedList` | doubly linked nodes (item, next, prev) | `get(i)` is O(n); poor cache use; harder on GC |
| `ArrayDeque` | a circular array, `head`/`tail` wrap around | no `null` allowed |
| `HashMap` | a power-of-two bucket array, lists or trees per bucket | mutable keys; a constant `hashCode()` piles every key into one bucket |

Geometric growth makes the total copying for n `add`s O(n). Constant growth (`+10` each time) is the real mistake: O(n²).

### 2.1 What to use when?

| Need | Use when | Don't use when |
| --- | --- | --- |
| `ArrayList` | index access, appending; if the size is known, `new ArrayList<>(n)` | constant inserts and removals at the front |
| `ArrayDeque` | single-threaded stacks and queues | you need `null` or multiple threads |
| `HashMap` | lookup by key, O(1) on average | multiple threads: `ConcurrentHashMap` |
| `TreeMap` | ordered keys, ranges | exact lookup only |
| `ArrayBlockingQueue` | producer/consumer with **backpressure** | unbounded queues: work piles up until OOM |

`List.of(...)` is immutable; `Arrays.asList(...)` is fixed-size and wraps the original array.

## 3. In Java

Immutable keys, a bounded queue, a stack on `ArrayDeque`.

```java
record SessionKey(String id) {}                       // record: equals and hashCode on id, immutable
Map<SessionKey, User> sessions = new HashMap<>();
sessions.put(new SessionKey("s1"), user);
sessions.get(new SessionKey("s1"));                   // user

Deque<Integer> stack = new ArrayDeque<>();
stack.push(1); stack.push(2);
stack.pop();                                          // 2

BlockingQueue<Job> jobs = new ArrayBlockingQueue<>(1_000);
jobs.offer(job, 100, TimeUnit.MILLISECONDS);          // false when full: report overload instead of OOM

List<Integer> ids = new ArrayList<>(10_000);          // known size: no resizing
ids.add(42);
ids.getLast();                                        // Java 21, instead of ids.get(ids.size() - 1)
```

Other languages: Go `map` and slices (`append` also grows geometrically); Python `dict` and `list` follow the same ideas.

::::deep[HashMap and ArrayList: details interviewers ask about]
- The hash is mixed with `h ^ (h >>> 16)` because `& (n - 1)` only uses the low bits. The table is always a power of two so `&` can replace `%`.
- On doubling, each entry either keeps its index or moves by exactly `oldCapacity`; no full rehash needed.
- Below 64 slots the table resizes instead of treeifying; a tree shrinking to 6 nodes turns back into a list. One `null` key is allowed (bucket 0).
- Concurrent `put`s into a `HashMap` can lose data.
- `ArrayList.remove(index)` shifts elements with `System.arraycopy`, then nulls the last slot; forget that in your own structure and you leak memory.
- `modCount` makes iterators **fail-fast**: modifying a list while iterating throws `ConcurrentModificationException`. It exposes bugs; it's not synchronisation.
- `ArrayList<Integer>` costs many times more than `int[]` because of boxing (each `Integer` ~16 bytes).
::::

## 4. Working with AI

**Hand to AI:** picking collections by access pattern, JMH performance tests, reimplementing a structure to learn it.

**Check in AI-written code:**

- [ ] `HashMap` keys and `HashSet` elements are immutable (records, `String`).
- [ ] No `Stack`, `Vector` or `Hashtable` in new code.
- [ ] Queues between producers and consumers are bounded.
- [ ] No `HashMap` written by several threads.
- [ ] No modifying a collection inside for-each; use `removeIf` or `Iterator.remove()`.

## 5. Exercises

### Exercise 1: Review a hand-written `ArrayList`

The AI wrote this, saying "tested adding one element". Find the bugs, name a test that proves them, fix it.

```java
class MyList {
    private Object[] array = new Object[0];
    private int size, capacity;
    void add(Object e) {
        if (size == capacity) array = Arrays.copyOf(array, array.length + 1);
        array[size++] = e;
    }
}
```

::::deep[Solution to Exercise 1]
- `capacity` is never assigned and stays 0. The first time `size == capacity` holds and the array grows to 1. The second time `size = 1 ≠ 0`, so it doesn't grow, and `array[1]` throws `ArrayIndexOutOfBoundsException`.
- Growing by one slot (even with the condition fixed) is constant growth: n `add`s cost O(n²) copying.

Test: `add` 3 elements and check `size() == 3`; plus a 100,000-element test that measures time.

Fix: drop `capacity` and compare `size == array.length`; grow to `Math.max(10, old + (old >> 1))`; use a generic `<E>`.
::::

### Exercise 2: Read a growing-map incident

After a release the heap grows 200 MB an hour; the histogram shows `HashMap$Node` climbing without end, held by `SessionCache.map`. The code does `map.put(session, user)` at login, `session.touch()` (updating `lastSeen`) on every request, and `map.get(session)` to check. Diagnose and fix.

::::deep[Solution to Exercise 2]
**Diagnosis:** `lastSeen` is part of `hashCode`. After `touch()` the hash changes, `get` looks in the wrong bucket and returns `null`; the login path then `put`s a new entry. The old entries stay in the map but nobody can reach them: a memory leak.

**Fix:** make the key `record SessionKey(String id)`, immutable; keep `lastSeen` in the value. Use a bounded cache with a TTL (Caffeine) instead of a bare `HashMap`. Add a test: `put`, change state, `get` still works.
::::

## Summary

- `ArrayList` grows ~1.5×, so appending is O(1) amortized.
- `LinkedList` is rarely right; use `ArrayDeque` for stacks and queues.
- `HashMap`: `hash & (n - 1)`, trees at ≥ 8 per bucket in tables ≥ 64, doubling above 0.75.
- Keys must be immutable; use `ConcurrentHashMap` across threads.
- Production queues are bounded so you get backpressure.

Read more: [Part 3: TreeMap, Comparator, iterators](/en/posts/treemap-comparator-va-iterator).

## Useful phrases for interviews

- "Appending is **amortized** constant time; the occasional resize is O(n), but it's spread across all the cheap appends."
- "Under the hood, HashMap **hashes the key to a bucket** and falls back to a tree when a bucket gets too crowded."
- "I'd **reach for** ArrayDeque here, since Stack is a legacy, synchronized class."
- "In production I'd **make the queue bounded** so we get backpressure instead of running out of memory."
- "That approach **breaks down when** keys are mutable, because the hash changes after insertion."
- "`new ArrayList<>()` **allocates lazily**: the ten-slot array only appears on the first add."
- "Java 8 **treeifies a bucket** once it has eight entries and the table has at least 64 slots, so the worst case drops to O(log n)."
- "If I know the size up front, I **presize the collection** to avoid repeated resizing."
