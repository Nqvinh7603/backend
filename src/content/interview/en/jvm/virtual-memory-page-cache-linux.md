---
title: "What are virtual memory, page faults and the page cache? Should you worry when free shows little free RAM?"
level: junior
access: pro
order: 210
subtopic: os-under-jvm
tags: [virtual-memory, page-cache, linux]
posts: [bo-nho-ao-page-cache-va-jvm, io-model-epoll-va-file-descriptor]
related: [jvm-rss-vs-xmx-kubernetes-memory, file-descriptor-too-many-open-files]
---

## Short answer

**Virtual memory** gives every process **its own contiguous address space**; the MMU translates virtual addresses to physical pages (usually 4 KB) via page tables. A **page fault** happens when touching an unmapped page: a **minor** fault just maps a page already in RAM, a **major** fault reads from disk and is thousands of times slower. Linux uses free RAM as **page cache** for files, so a low `free` column is normal; **look at `available`**.

## 1. What does virtual memory give you?

- **Process isolation**: one process can't read another's memory.
- **Lazy allocation**: a page only really exists once it's first touched.
- **Shared pages**: libraries, mmap'd files.

## 2. Should you worry when `free` shows little RAM?

```text
$ free -h
        total   used   free   buff/cache   available
Mem:     31Gi   12Gi  0.6Gi        18Gi        18Gi
```

18 GiB is cache, but the kernel **reclaims it as soon as a process needs it**. Worry when:
- `available` is low;
- `si/so` in `vmstat` are non-zero (swapping);
- major faults spike.

## 3. Why don't PostgreSQL and Kafka grab all the RAM?

Normal file `read`/`write` goes through the page cache.

- **PostgreSQL**: `shared_buffers` around 25% of RAM, relying on the OS page cache for the rest.
- **Kafka**: barely caches in the heap; it writes the log sequentially and lets the page cache serve consumers reading recent data (plus zero-copy `sendfile`).
- **A cache in the Java heap** gets scanned by the GC, duplicates the page cache, and vanishes on restart.

## 4. `write()` succeeded, then the power failed?

`write()` returns once the data **is in the page cache** (a dirty page), not on disk. A power loss loses it.

- **For durability**: `fsync`/`fdatasync` (Java: `FileChannel.force(true)`).
- **Databases** fsync the WAL on commit.
- **Kafka** relies on replication instead of fsyncing every message.

## 5. How does swap affect the JVM?

The GC walks the whole heap; with heap pages swapped out, every GC triggers a burst of major faults and **pauses go from milliseconds to seconds**. Java servers should disable swap or set a low `vm.swappiness`; Kubernetes doesn't use swap by default.

## Summary

- Virtual memory: isolation, lazy allocation, shared pages.
- Minor faults are cheap; major faults read the disk and are very expensive.
- Watch `available`, not `free`.
- `write()` isn't durable until `fsync`.
- The JVM and swap don't mix.

## Follow-up questions

- **Why does a process that allocated 10 GB have an RSS of only 1 GB?** Lazy allocation: pages exist only once first touched.
- **How do you avoid runtime page faults for the JVM?** `-XX:+AlwaysPreTouch` touches the whole heap at startup.
- **What do you monitor with?** `vmstat 1`, `sar -B`, `/proc/<pid>/status`.
- **Trap:** "Free RAM is good RAM." RAM not used as cache is wasted RAM.
