---
title: "How do you use a heap or PriorityQueue for top K, merging K lists and a running median?"
level: mid
access: pro
order: 550
subtopic: algorithms
tags: [heap, priority-queue, top-k]
posts: [cay-va-heap-cho-phong-van, thuat-toan-co-ban-phan-2]
related: [hash-linked-tree-set-map-choice, graph-bfs-dfs-shortest-path, external-sort-large-file]
quiz:
  question: "You need the 100 largest numbers from a stream of 1 billion, with limited memory. Which approach is right?"
  options:
    - "Sort the whole stream and take the last 100"
    - "A max-heap holding all 1 billion numbers, then `poll` 100 times"
    - "A `HashSet` of 100 numbers, finding the smallest in O(1)"
    - "A min-heap of size 100; replace the top when a new number is larger"
  answer: 3
  why: "A min-heap of K items keeps the K largest seen so far, in O(n log K) time and O(K) memory. A max-heap of everything needs O(n) memory, and a `HashSet` has no order, so it cannot quickly find the smallest to replace."
---

## Short answer

`PriorityQueue` is an array-backed **min-heap**: `peek` O(1), `offer`/`poll` O(log n). **Top K largest**: keep a **min-heap of size K** and replace the top when a new element is larger: **O(n log K) time, O(K) memory**.

```mermaid
flowchart TD
  S["New element x"] --> F{"Heap below K?"}
  F -->|"Yes"| A["offer(x)"]
  F -->|"Full"| C{"x larger than top?"}
  C -->|"Yes"| R["poll() then offer(x)"]
  C -->|"No"| D["Skip x"]
```

**3 points to say:**

1. **`PriorityQueue`** = **min-heap**; `offer`/`poll` **O(log n)**; for a max-heap pass `Comparator.reverseOrder()`.
2. Top K largest: **min-heap of size K**, **O(n log K)**, works on a stream; merging K lists: a K-element heap, **O(N log K)**.
3. **Median of a stream**: **two heaps**; for huge data use a **sketch**.

## 1. How do you get the top 100 of 10 million?

```java
PriorityQueue<Long> heap = new PriorityQueue<>(101);
for (long x : stream) {
    if (heap.size() < 100) heap.offer(x);
    else if (x > heap.peek()) { heap.poll(); heap.offer(x); }
}
```

- log₂100 ≈ 7 versus log₂10⁷ ≈ 23.
- Only 100 elements kept instead of 10 million.
- **Best-selling products**: count by `productId` with a `HashMap` (or `GROUP BY` in the DB) first, then run the heap over the totals.

## 2. How do you merge K sorted lists?

1. Put each list's first element into a min-heap.
2. `poll` the smallest and push the next element from that list.
3. Repeat until the heap is empty.

Total **O(N log K)** (N = total elements); merging lists one by one is O(N·K). This is the merge step of external sort and of LSM-tree compaction.

## 3. Median of a stream?

- **Two heaps**: a max-heap for the lower half, a min-heap for the upper half, sizes differing by at most 1.
- Insert O(log n), read the median O(1).
- **Too big for RAM**: accept an approximation with a sketch (t-digest, HdrHistogram, KLL); for values in a bounded range (latency in ms) use a bucketed histogram.

## 4. What are the `PriorityQueue` traps?

- **Iterating with an iterator is not in order**; only successive `poll`s are.
- **`remove(Object)` is O(n)**.

## Follow-up questions

- **What about Quickselect?** Finds the K-th element in O(n) on average, but needs all data in RAM and mutates the array.
- **Top K in a distributed system?** Each node computes locally and you merge; but a global top K needs exact per-key counts first, not a naive merge of each node's top K.
- **Trap:** "For the top K largest, use a max-heap." A max-heap must hold all n elements; a size-K min-heap is what saves memory.
