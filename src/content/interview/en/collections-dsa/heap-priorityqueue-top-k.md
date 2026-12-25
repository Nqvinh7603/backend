---
title: "How do you use a heap or PriorityQueue for top K, merging K lists and a running median?"
level: mid
access: pro
order: 550
subtopic: algorithms
tier: extended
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
  wrong:
    - "Sorting needs all 1 billion numbers in memory and O(n log n) time, when only 100 are wanted."
    - "A heap of all 1 billion numbers takes O(n) memory, exactly what the problem lacks."
    - "A `HashSet` has no order, so finding the smallest means scanning all 100 each time, not O(1)."
---

## Short answer

`PriorityQueue` is a **min-heap**: the smallest element is always on top, `offer`/`poll` are **O(log n)**. **Top K largest**: keep a **K-element min-heap** and replace the top when a bigger number comes.

```mermaid
flowchart TD
  S["New element x"] --> F{"Heap below K?"}
  F -->|"Yes"| A["offer(x)"]
  F -->|"Full"| C{"x larger than top?"}
  C -->|"Yes"| R["poll() then offer(x)"]
  C -->|"No"| D["Skip x"]
```

**3 points to say:**

1. Top K costs O(n log K) time and O(K) memory.
2. Max-heap: pass `Comparator.reverseOrder()`.
3. A running median uses two heaps.

## 1. How do you get the top 100 of 1 billion numbers?

Like keeping 100 VIP seats: the weakest VIP sits by the door; when someone stronger arrives, the one by the door leaves.

```java
PriorityQueue<Integer> heap = new PriorityQueue<>();   // min-heap
for (int x : stream) {
    heap.offer(x);
    if (heap.size() > 100) heap.poll();   // drop the smallest
}
```

## 2. How do you merge K sorted lists?

The heap holds the first element of each list; take the smallest out, then load the next element from that list. Total O(N log K).

## 3. What are the `PriorityQueue` traps?

- A for-each loop does **not** iterate in priority order; only repeated `poll` gives sorted order.
- Not thread-safe; for many threads use `PriorityBlockingQueue`.
- Changing the compared field after inserting breaks the heap.

## Follow-up questions

- **Median of a number stream?** A max-heap keeps the lower half, a min-heap the upper half, balanced.
- **Why not sort everything and take 100?** It costs O(n log n) and holds all the data.
- **Trap:** "For the top K largest, use a max-heap holding everything." That takes O(n) memory; a K-element min-heap takes only O(K).
