---
title: "Inside Java Collections: ArrayList, LinkedList, ArrayDeque and HashMap"
description: "Putting 100,000 accounts into a HashMap takes 38 ms; change one line in hashCode and it takes almost 5 minutes. We open up HashMap, ArrayList, LinkedList and ArrayDeque so you can predict when they get slow and when they hold on to garbage."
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
Once you know whether a collection is an array or a chain of small pieces, you can predict where it is fast and where it is slow. `HashMap` lives on a good `hashCode` and keys that don't change. Use `ArrayList` for lists, `ArrayDeque` for stacks and queues, and give any queue between threads a limit.
:::

::::sheet
### ArrayList grows 1.5x when its array is full
`ArrayList` is an array; when full, it copies everything to one about 1.5 times larger. That copy is O(n), but on average `add` is **O(1) amortized**.

```java
var list = new ArrayList<String>(); // nothing yet
list.add("a");          // allocates 10 slots
// full: newCap = old + (old >> 1), Arrays.copyOf
// 10 → 15 → 22 → 33 ...
var big = new ArrayList<String>(10_000); // size known
```

### LinkedList is usually slower than ArrayList
Inserting in the middle of a `LinkedList` still needs an O(n) walk. Its nodes are scattered in memory, so the CPU reads them slowly.

| | ArrayList | LinkedList |
| --- | --- | --- |
| `get(i)` | O(1) | O(n) |
| Memory per element | 4-byte reference | ~24-byte node |
| Middle insert | O(n) shift | O(n) search, O(1) link |

### Use ArrayDeque instead of Stack
`Stack` extends `Vector`, so most methods are `synchronized`. `ArrayDeque` is a circular array, fast at both ends.

- A stack uses `push`, `pop`; a queue uses `offer`, `poll`
- `ArrayDeque` rejects `null` and isn't thread-safe
- Several threads need `ArrayBlockingQueue` or `LinkedBlockingQueue`
- A queue between threads needs a limit to give **backpressure**

### HashMap picks a bucket with hashCode
The key's hash picks a **bucket** in an array whose length is a power of two. Above 75% full (**load factor** 0.75), the array doubles.

```mermaid
flowchart TD
  K["key.hashCode()"] --> M["Spread: h ^ (h >>> 16)"]
  M --> I["index = hash & (n - 1)"]
  I --> B["Bucket: linked list"]
  B -->|"≥ 8 nodes, table ≥ 64"| T["Red-black tree O(log n)"]
```

### Choosing a collection by its main operation
The underlying structure tells you the costs. `LinkedList` inserts cheaply only when you are already at the position.

| Need | Use | Cost |
| --- | --- | --- |
| Access by index | `ArrayList` | O(1) |
| Stack, queue | `ArrayDeque` | O(1) amortized |
| Lookup by key | `HashMap` | O(1) average |
| Ordered keys | `TreeMap` | O(log n) |

### Remember
- Proportional growth makes `add` O(1) amortized; adding 10 slots each time is O(n²).
- `HashMap` isn't thread-safe; use `ConcurrentHashMap`.
- `LinkedHashMap` with `accessOrder` on and `removeEldestEntry` overridden is a simple LRU cache.
- Since Java 21, `List` has `getFirst()`, `getLast()`, `reversed()`.
### Interview points
- Why is `add` O(1) amortized? → With 1.5x growth, n adds copy only O(n) elements.
- What if `hashCode()` always returns one number? → Every key lands in one bucket, so lookups get slow.
- Why does a queue need a limit? → It slows the producer down and avoids `OutOfMemoryError` when consumers lag.
### Common mistakes
- Using a mutable key: change a field used in `hashCode` and `get` no longer finds it.
- Calling `add` on `List.of(...)` or `Arrays.asList(...)`, which throws `UnsupportedOperationException`.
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

Put 100,000 accounts into a `HashMap` with a normal key and it takes 38 milliseconds. Keep everything the same, change only the key's `hashCode()` to `return 42`, and it takes 282 seconds, almost 5 minutes. The program is still correct, `equals` is still correct, and nothing warns you.

To see why, you have to look at the array inside.

## HashMap picks a bucket with the key's hashCode

A `HashMap` holds an array of buckets, and the number of buckets is always a power of 2. On `put` or `get` it calls the key's `hashCode()`, mixes the high bits into the low ones, and uses the last few bits as the bucket number. That gives it the right bucket at once, without searching. A bucket may hold a few different keys, and only then does it use `equals` to recognise the right one.

```mermaid
flowchart LR
  K["key.hashCode()"] --> M["h ^ (h >>> 16)"]
  M --> I["index = hash & (n - 1)"]
  I --> T["table[index]"]
  T --> B1["Node"] --> B2["Node"]
  T -. "bucket >= 8 and table >= 64" .-> RB["Red-black tree"]
```

Whenever the map is more than 75% full it doubles the array, so normally a bucket holds one or two entries and a lookup costs next to nothing. With `return 42`, all 100,000 keys land in one bucket.

Java has a way to limit the damage. When a bucket already has 8 entries, another one arrives, and the array has at least 64 buckets, that bucket turns from a list into a red-black tree. But a tree has to know whether to go left or right, and when every hash is equal it depends on `compareTo`. With the same 100,000 accounts, a bad key that is `Comparable` takes only 173 milliseconds. For the bad key without `Comparable` the tree can't help, which is why it took almost 5 minutes at the start of this post.

Few people write `return 42`. The common mistake in real projects is a key that can change: `hashCode` is computed from a field, the field changes after `put`, and `get` looks in a different bucket. Exercise 2 shows what that leads to.

## ArrayList grows 1.5x when its array is full

An `ArrayList` is an array plus a counter. The first `add` asks for 10 slots, and when they are full it asks for a new array about 1.5 times bigger and copies everything over. That copy is O(n), but the bigger the array, the longer until the next copy, so spread out over all the calls each `add` is still O(1). This is what amortized means.

`add` stays O(1) because the array grows in proportion to its size. If it only added 10 slots each time, the total copying would be O(n²). When you know the number of elements in advance, `new ArrayList<>(10_000)` avoids copying altogether.

## LinkedList is usually slower than ArrayList and ArrayDeque

Books like to say that inserting in the middle of a `LinkedList` is O(1). That is true only if you are already at the position. Usually you have to walk from the start to the right position, each step jumping to a node somewhere else in memory while the CPU waits. An `ArrayList` has to shift the elements behind it, but that is one copy of a contiguous block, which CPUs do very quickly. Each `LinkedList` node also takes about 24 bytes, against 4 bytes for a slot in an `ArrayList`.

I have rarely seen a place where `LinkedList` was the right choice. Even for adding and removing at both ends, `ArrayDeque` is better: it is an array that wraps around and creates no nodes. Use it for both stacks and queues, in place of the old `Stack` class where most methods are `synchronized`.

## A bounded BlockingQueue prevents OutOfMemoryError

When one thread puts work in and another takes it out, plan for the case where the taker is slower. An unbounded queue keeps growing until `OutOfMemoryError`, usually right at peak time. So set a maximum size for the queue:

```java
Deque<Integer> stack = new ArrayDeque<>();
stack.push(1); stack.push(2);
stack.pop();                                          // 2

BlockingQueue<Job> jobs = new ArrayBlockingQueue<>(1_000);
jobs.offer(job, 100, TimeUnit.MILLISECONDS);          // false when full: report overload instead of OOM
```

When `offer` returns `false` you still have a choice: return 503, drop something, or wait. Making the producer slow down to match the consumer like this is called backpressure. Keep in mind that `Executors.newFixedThreadPool` uses an unbounded queue; for a limit you have to build the `ThreadPoolExecutor` yourself.

## Exercises

### Exercise 1: Find the bug in a hand-written `ArrayList`

The AI wrote this and noted "tested adding one element". Find the bug, name a test that proves it, then fix it.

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
`capacity` is never assigned, so it stays 0. On the first add, `size == capacity` holds and the array grows to 1 slot. On the second, `size` is 1, the condition is false, the array doesn't grow, and you get `Index 1 out of bounds for length 1`. A test that adds 3 elements fails right away.

Drop `capacity` and compare `size == array.length`. One more problem is left after that: it grows by one slot at a time, so n adds cost O(n²). Grow to `Math.max(10, old + (old >> 1))`, and add a test with 100,000 elements to see the difference.
::::

### Exercise 2: Find the memory leak in a `HashMap` cache

After a release the heap grows steadily by 200 MB an hour. The histogram shows more and more `HashMap$Node`, all inside `SessionCache.map`. The code calls `map.put(session, user)` at login, `session.touch()` on every request to update `lastSeen`, and `map.get(session)` to check. The `hashCode` of `Session` includes `lastSeen`. What is happening, and how do you fix it?

::::deep[Solution to Exercise 2]
After `touch()`, `hashCode` gives a different number, so `get` opens the wrong bucket and returns `null`. The user is treated as logged out, logs in again, and `put` adds a new entry. The old one is still in the map where nobody can reach it, and the GC won't collect it because the map still holds it.

A key should only contain things that don't change, and `lastSeen` moves into the value:

```java
record SessionKey(String id) {}                       // record: equals and hashCode on id, immutable
Map<SessionKey, User> sessions = new HashMap<>();
sessions.put(new SessionKey("s1"), user);
sessions.get(new SessionKey("s1"));                   // user
```

Even with the key fixed, entries are only ever added to this map and never removed. Use Caffeine with a maximum size and an expiry; it also handles several threads, which `HashMap` doesn't. Test: `put`, call `touch()`, and `get` must still find it.
::::

## Useful phrases for interviews

- "Appending is **amortized** constant time; the occasional resize is O(n), but it's spread across all the cheap appends."
- "Under the hood, HashMap **hashes the key to a bucket** and falls back to a tree when a bucket gets too crowded."
- "I'd **reach for** ArrayDeque here, since Stack is a legacy, synchronized class."
- "In production I'd **make the queue bounded** so we get backpressure instead of running out of memory."
- "That approach **breaks down when** keys are mutable, because the hash changes after insertion."
- "`new ArrayList<>()` **allocates lazily**: the ten-slot array only appears on the first add."
- "Java 8 **treeifies a bucket** once it has eight entries and the table has at least 64 slots, so the worst case drops to O(log n)."
- "If I know the size up front, I **presize the collection** to avoid repeated resizing."
