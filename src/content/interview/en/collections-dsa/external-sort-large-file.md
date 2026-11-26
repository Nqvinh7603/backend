---
title: "How do you sort a 100 GB file on a machine with only 8 GB of RAM?"
level: senior
access: pro
order: 250
tags: [sorting, external-sort, big-data]
posts: [thuat-toan-co-ban-phan-2]
related: [merge-sort-vs-quicksort, heap-priorityqueue-top-k]
---

## Short answer

Use a two-phase external merge sort. Phase 1: read chunks that fit in RAM (say ~4–6 GB, leaving room for the JVM and buffers), sort each in memory and write it to disk as a sorted "run" — about 20 runs. Phase 2: k-way merge the runs with a size-k min-heap, one sequential read buffer per run, writing the output file. All data is read and written roughly twice, and the bottleneck is disk I/O, not CPU.

## Deep dive

### The numbers

- 100 GB / 5 GB per run ≈ 20 runs. A single 20-way merge is enough: ~100 MB buffer per run, ~2 GB total.
- If there are so many runs (say thousands) that per-run buffers get tiny → lots of random reads, merge in several passes.
- I/O: ~2 reads + 2 writes of 100 GB. At 500 MB/s on an SSD that's roughly 15 minutes; HDDs are much slower, so read and write sequentially in large blocks.

### Optimizations

- **Replacement selection** in phase 1: a heap produces runs averaging twice the RAM size, halving the run count.
- Compress temporary runs (LZ4) when CPU is idle and the disk is slow.
- Sort fixed-length keys, or only (key, offset) pairs when records are large.
- Parallelize phase 1 across cores; avoid creating millions of tiny Java objects (use `ByteBuffer`, primitive arrays) so GC doesn't drag you down.
- Write the output to a different disk than the input to avoid head contention.

### Do you even write it yourself?

Usually not: GNU coreutils `sort` already does external sorting (`sort -S 6G -T /tmp --parallel=8`). For a recurring daily job, use Spark/BigQuery, or load into a DB and `ORDER BY`/build an index. If you only need the top K or per-key counts, don't sort everything: a size-K heap or a hash aggregate is enough.

## Tips & follow-ups

- Start by clarifying: record format, sort key, duplicates, whether stability matters, one-off or recurring.
- Senior signal: connect it to how a DB sorts beyond `work_mem` (PostgreSQL spills to temp files and merges) and to LSM-tree compaction.
- **Common misconception:** just raise the heap or memory-map the file and sort normally. Random access over 100 GB through the page cache thrashes and is many times slower than an external sort.
