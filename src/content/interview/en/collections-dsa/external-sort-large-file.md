---
title: "How do you sort a 100 GB file on a machine with only 8 GB of RAM?"
level: senior
access: max
order: 620
subtopic: design-problems
tier: extended
tags: [sorting, external-sort, big-data]
posts: [thuat-toan-co-ban-phan-2]
related: [merge-sort-vs-quicksort, heap-priorityqueue-top-k]
quiz:
  question: "You sort a 100 GB file on an 8 GB machine with external merge sort. In the merge phase, how do you combine the k sorted runs?"
  options:
    - "Load all k runs into one `ArrayList` and call `Collections.sort`"
    - "A min-heap of k items, with one sequential read buffer per run"
    - "A `HashMap` from value to run for O(1) lookups"
    - "Binary search in each run to find the smallest element"
  answer: 1
  why: "A heap of k items yields the smallest element in O(log k) and needs only a small buffer per run. Loading every run into RAM is impossible, which is the whole reason for sorting externally."
  wrong:
    - "The k runs together are still 100 GB and do not fit in 8 GB of RAM. That is why the sort is external."
    - "A `HashMap` has no order, so it cannot tell you the next smallest value across the k runs."
    - "A run is sorted, so its smallest element is at its head, no search needed. The job is picking the smallest of k heads."
---

## Short answer

Use **external merge sort**: sort chunks that fit in RAM and write them to disk as **runs** (sorted pieces), then **merge the runs with a min-heap**. The bottleneck is **disk I/O**.

```mermaid
flowchart TD
  F["100 GB file"] -->|"read ~4 GB chunk"| S["Sort in RAM"]
  S -->|"write to disk"| R["~25 sorted runs"]
  R --> H["k-way merge<br/>min-heap of k"]
  H -->|"sequential write"| O["Sorted file"]
```

**3 points to say:**

1. Phase 1: split into chunks, sort, write as runs.
2. Phase 2: a k-element min-heap merges k runs.
3. Data is read and written only about twice.

## 1. Why not sort in RAM directly?

Like sorting 100 boxes of books in a room that fits 8: tidy each group of 8, store it away, then keep taking the smallest book from the front of each group.

- 100 GB file, 8 GB RAM: sort ~4 GB chunks, giving ~25 runs.
- Each run keeps a small sequential read buffer.

## 2. How do you merge the runs?

A min-heap holds the first element of each run; take the smallest out, write it, then load the next element of that run. Each step is O(log k).

```java
var heap = new PriorityQueue<Head>(Comparator.comparing(Head::value));
runs.forEach(r -> heap.add(r.next()));
while (!heap.isEmpty()) { Head h = heap.poll(); out.write(h.value()); if (h.run().hasNext()) heap.add(h.run().next()); }
```

## 3. How do you optimize further?

- Read and write in big blocks (a few MB) so the disk reads sequentially.
- Compress temp runs if CPU is spare and the disk is slow.
- Too many runs: merge in several passes.

## Follow-up questions

- **Do you write it yourself?** Usually not: Linux `sort`, Spark or a database already do it.
- **Why not load all runs into an `ArrayList`?** Not enough RAM, which is exactly why you sort externally.
- **Trap:** "The bottleneck is CPU comparisons." It is usually disk I/O, so optimize the number of reads and writes.
