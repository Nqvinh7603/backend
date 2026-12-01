---
title: "How do you sort a 100 GB file on a machine with only 8 GB of RAM?"
level: senior
access: pro
order: 620
subtopic: design-problems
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
---

## Short answer

Use a **two-phase external merge sort**: sort RAM-sized chunks and write them to disk as **runs**, then **k-way merge** the runs with a **min-heap**. Data is read/written only about **twice**; the bottleneck is **disk I/O**.

```mermaid
flowchart TD
  F["100 GB file"] -->|"read ~4–6 GB chunk"| S["Sort in RAM"]
  S -->|"write to disk"| R["~20 sorted runs"]
  R --> H["k-way merge<br/>min-heap of k"]
  H -->|"sequential write"| O["Sorted file"]
```

**3 points to say:**

1. **Phase 1**: read a RAM-sized chunk (leave room for the JVM and buffers), sort it, write it as a sorted **run**.
2. **Phase 2**: **k-way merge** with a **min-heap** of size k, one sequential read buffer per run.
3. Data is read/written ~**twice**, **I/O is the bottleneck**; prefer existing tools (`sort`, Spark, a DB) before writing your own.

## 1. What do you clarify first?

- Record format and sort key.
- Duplicates? Does the sort need to be stable?
- One-off or recurring?

## 2. How do the numbers work out?

- **Runs**: 100 GB / 5 GB per run ≈ 20 runs.
- **Merge**: one 20-way pass is enough; ~100 MB buffer per run, ~2 GB total.
- **Too many runs** (thousands) make per-run buffers tiny and reads random: merge in several levels.
- **I/O**: ~2 reads + 2 writes of 100 GB. At 500 MB/s SSD that's about 15 minutes; HDDs are much slower, so read/write sequentially in large blocks.

## 3. What else can you optimize?

- **Replacement selection** in phase 1: a heap produces runs averaging twice the RAM size, fewer runs.
- **Compress temporary runs** (LZ4) when CPU is spare and the disk is slow.
- **Large records**: sort only (key, offset) pairs, or fixed-length keys.
- **Parallelize phase 1** across cores; avoid millions of small Java objects (use `ByteBuffer`, primitive arrays) so the GC doesn't slow things down.
- **Target file on a different disk** from the source to avoid contention.

## 4. Do you need to write it yourself?

Usually not.
- **GNU coreutils `sort`** already does external sorting: `sort -S 6G -T /tmp --parallel=8`.
- **Recurring data**: use Spark/BigQuery, or load into a DB and `ORDER BY`/build an index.
- **Only top K or counts per key**: no full sort needed; a size-K heap or a hash aggregate is enough.

## Follow-up questions

- **What does a database do when a sort exceeds memory?** PostgreSQL beyond `work_mem` writes temp files and merges them; LSM-tree compaction is also merging sorted runs.
- **What does merging k runs cost?** Each element is popped/pushed on the heap once: O(N log k).
- **Trap:** "Raise the heap or mmap the file and sort normally." Random access over 100 GB through the page cache thrashes, many times slower than an external sort.
