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

Use external merge sort: sort chunks that fit in RAM, write each one to disk as a run (a sorted piece), then merge the runs with a min-heap.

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

## 1. Phase 1 cuts the 100 GB file into about 25 runs

Read the first 4 GB into RAM, sort it, write it out as `run-0`, then do the same with the next 4 GB. At the end of the file the disk holds about 25 runs, each in order internally.

The chunk has to be well below the RAM size, because a line of text loaded as a `String` takes more bytes than it does in the file. You also need roughly another 100 GB of free disk for the temporary runs.

## 2. Phase 2 merges 25 runs with a min-heap

The smallest element of the whole file must be at the head of some run. The heap holds the 25 heads: take the smallest, write it, then load the next element from that same run. Each step costs O(log k).

```java
var heap = new PriorityQueue<Head>(Comparator.comparing(Head::value));
runs.forEach(r -> heap.add(r.next()));
while (!heap.isEmpty()) { Head h = heap.poll(); out.write(h.value()); if (h.run().hasNext()) heap.add(h.run().next()); }
```

Each run needs just one read buffer. At 4 MB per buffer, 25 runs use 100 MB of RAM.

## 3. Most of the time goes to disk reads and writes

The two phases read 200 GB and write 200 GB, so start tuning with the disk. Read and write in blocks of a few MB to keep access sequential, and compress the temporary runs if there is CPU to spare. When there are so many runs that their buffers no longer fit in RAM, merge in several passes; each extra pass reads and writes all the data once more.

## Follow-up questions

- **Do you write it yourself?** Usually not: Linux `sort`, Spark or a database already do it.
- **Why not load all runs into an `ArrayList`?** Together the runs are still 100 GB, which doesn't fit in 8 GB of RAM.
- **Trap:** Cutting comparisons first barely speeds things up, because the CPU is usually waiting for the disk. Reduce the read and write passes first.
