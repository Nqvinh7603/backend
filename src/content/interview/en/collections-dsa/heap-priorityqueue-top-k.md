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

`PriorityQueue` is a min-heap: the smallest element is on top, and `offer` and `poll` cost O(log n). For the K largest, keep a min-heap of K elements and replace the top when a larger number arrives.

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

## 1. The top 100 of 1 billion numbers needs a heap of 100

A billion `int` values take about 4 GB, and more once boxed as `Integer`. The task only wants the 100 largest, so there is no need to keep them all. The top of the min-heap is the smallest of the 100 you hold, and the only one a new number has to be compared with.

```java
PriorityQueue<Integer> heap = new PriorityQueue<>();   // min-heap
for (int x : stream) {
    heap.offer(x);
    if (heap.size() > 100) heap.poll();   // drop the smallest
}
```

This code adds first and then drops the smallest, with the same result as the diagram. Checking the top first, as the diagram does, saves an `offer` and a `poll` for every small number.

## 2. Merging K sorted lists: the heap holds the K heads

The smallest number must be at the head of one of the lists. Put the K heads in the heap, `poll` the smallest, then load the next element from that same list. The heap never exceeds K elements, so merging N elements costs O(N log K).

## 3. A for-each over `PriorityQueue` is not in sorted order

Add 3, 2, 1 in turn, print the heap, and you get `[1, 3, 2]`. The array inside only guarantees that a parent is no larger than its children; for sorted order you have to `poll` one by one.

Don't change the compared field while an object sits in the heap either, because the heap won't reorder itself. When threads share it, use `PriorityBlockingQueue`.

## Follow-up questions

- **Median of a number stream?** A max-heap keeps the lower half, a min-heap the upper half, sizes differing by at most 1; the median is at the tops.
- **Why not sort everything and take 100?** It costs O(n log n) and holds all the data.
- **Trap:** Hearing "largest" and choosing a max-heap of everything takes O(n) memory, so a billion numbers can easily end in `OutOfMemoryError`.
