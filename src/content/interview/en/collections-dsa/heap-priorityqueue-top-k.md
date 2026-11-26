---
title: "How do you use a heap or PriorityQueue for top K, merging K lists and a running median?"
level: mid
access: pro
order: 180
tags: [heap, priority-queue, top-k]
posts: [cay-va-heap-cho-phong-van, thuat-toan-co-ban-phan-2]
related: [hash-linked-tree-set-map-choice, graph-bfs-dfs-shortest-path, external-sort-large-file]
---

## Short answer

Java's `PriorityQueue` is an array-backed binary **min-heap**: `peek` is O(1), `offer`/`poll` are O(log n); for a max-heap pass `Comparator.reverseOrder()`. For the K largest of n elements, keep a min-heap of size K and replace the top whenever a new element is larger — O(n log K) time, O(K) memory, and it works on a stream. Sorting everything costs O(n log n) time and O(n) memory.

## Deep dive

### Top 100 out of 10 million

```java
PriorityQueue<Long> heap = new PriorityQueue<>(101);
for (long x : stream) {
    if (heap.size() < 100) heap.offer(x);
    else if (x > heap.peek()) { heap.poll(); heap.offer(x); }
}
```

log₂100 ≈ 7 versus log₂10⁷ ≈ 23, and you hold 100 elements instead of 10 million. For best-selling products, first count by `productId` with a `HashMap` (or `GROUP BY` in the DB), then run the heap over the totals.

### Merging K sorted lists

Put the head of each list into a min-heap; `poll` the smallest, then push the next element from that list. Total O(N log K), N being the total element count. Merging one list at a time costs O(N·K). This is exactly the merge step of external sort and of LSM-tree compaction.

### Running median of a stream

Two heaps: a max-heap for the lower half, a min-heap for the upper half, sizes differing by at most 1. Insert is O(log n), median is O(1). If the data doesn't fit in RAM: accept an approximation with a sketch (t-digest, HdrHistogram, KLL), or, if values fall in a bounded range (latency in ms), use a bucketed histogram.

### Traps

- Iterating a `PriorityQueue` is **not** ordered; only repeated `poll` gives order.
- `remove(Object)` is O(n).

## Tips & follow-ups

- Follow-up: Quickselect finds the K-th element in O(n) on average, but needs all the data in RAM and mutates the array.
- Distributed version: each node computes a local top K and you merge; beware that a correct global top K needs exact per-key counts first, not a naive merge of per-node top Ks.
- **Common misconception:** for the K largest, use a max-heap. A max-heap has to hold all n elements; a size-K min-heap is what saves memory.
