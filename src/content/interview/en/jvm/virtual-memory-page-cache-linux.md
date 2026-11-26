---
title: "What are virtual memory, page faults and the page cache? Should you worry when free shows little free RAM?"
level: junior
access: pro
order: 10
tags: [virtual-memory, page-cache, linux]
posts: [bo-nho-ao-page-cache-va-jvm, io-model-epoll-va-file-descriptor]
related: [jvm-rss-vs-xmx-kubernetes-memory, file-descriptor-too-many-open-files]
---

## Short answer

Virtual memory gives each process its own contiguous address space; the MMU translates virtual addresses to physical pages (usually 4 KB) through page tables. It isolates processes, enables lazy allocation and lets pages be shared (libraries, mmapped files). A page fault happens when you touch a page that isn't mapped yet: a minor fault just maps a page already in RAM, a major fault has to read from disk and is thousands of times slower. Linux uses spare RAM as a page cache for files, so a low `free` column is normal; look at `available` instead.

## Deep dive

```text
$ free -h
        total   used   free   buff/cache   available
Mem:     31Gi   12Gi  0.6Gi        18Gi        18Gi
```
18 GiB is cache, but the kernel reclaims it as soon as a process needs memory, so `available` is the number to watch. Worry when `available` is low, `si/so` in `vmstat` is non-zero (swapping), or major faults spike.

### Page cache, and why PostgreSQL and Kafka don't grab all the RAM
Every ordinary file `read`/`write` goes through the page cache. PostgreSQL sets `shared_buffers` to about 25% of RAM and relies on the OS page cache for the rest; Kafka barely caches in the heap, appends sequentially to its log and lets the page cache serve consumers reading recent data (even with `sendfile` zero-copy). A cache in the Java heap gets scanned by the GC, duplicates the page cache, and is lost on restart.

### write() succeeded, then the power went out
`write()` returns once the data is in the page cache (a dirty page), not on disk. Lose power, lose data. Durability needs `fsync`/`fdatasync` (Java: `FileChannel.force(true)`); that's why databases fsync the WAL on commit, while Kafka relies on replication instead of fsyncing every message.

### Swap and the JVM
The GC walks the whole heap; if heap pages are swapped out, every GC triggers a flood of major faults and millisecond pauses become seconds. Java servers should disable swap or set a low `vm.swappiness`, and Kubernetes doesn't use swap by default.

## Tips & follow-ups

- Follow-up: "Why does a process that allocated 10 GB have an RSS of 1 GB?" → lazy allocation; pages exist only once first touched.
- Bonus points: `-XX:+AlwaysPreTouch` touches the whole heap up front, avoiding page faults at runtime.
- Monitor with `vmstat 1`, `sar -B`, `/proc/<pid>/status`.
- **Common misconception:** free RAM is good RAM. RAM not used as cache is wasted RAM.
