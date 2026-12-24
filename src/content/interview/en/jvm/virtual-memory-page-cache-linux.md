---
title: "What are virtual memory, page faults and the page cache? Should you worry when free shows little free RAM?"
level: mid
access: pro
order: 210
subtopic: os-under-jvm
tags: [virtual-memory, page-cache, linux]
posts: [bo-nho-ao-page-cache-va-jvm, io-model-epoll-va-file-descriptor]
related: [jvm-rss-vs-xmx-kubernetes-memory, file-descriptor-too-many-open-files]
quiz:
  question: "A 16 GB machine shows `free` at 200 MB in `free -h`, but `available` at 11 GB. Should you worry?"
  options:
    - "No: most of the RAM is page cache that can be reclaimed"
    - "Yes: the machine is about to run out of RAM and needs an upgrade"
    - "Yes: Linux never gives page cache back on its own"
    - "Yes: run `drop_caches` regularly to free up RAM"
  answer: 0
  why: "Linux uses idle RAM as page cache and hands it back when processes need it, so a low `free` is normal. `available` is the real estimate of usable RAM; dropping caches only slows I/O."
  wrong:
    - "`available` at 11 GB means processes can still get about that much RAM; a low `free` column is normal."
    - "The kernel reclaims page cache on its own as soon as a process needs more memory."
    - "Dropping the cache only forces later file reads back to disk, which is slower; the kernel frees it when needed."
---

## Short answer

**Virtual memory** gives each process its own address space. A **page fault** is cheap from RAM, very slow from disk. Free RAM becomes **page cache**, so read the **`available`** column.

```mermaid
flowchart TD
  A["Process reads virtual address"] --> T{"Page table<br/>mapped?"}
  T -->|"Yes"| R["MMU translates<br/>to RAM"]
  T -->|"No, page in RAM"| Mi["Minor fault<br/>cheap"]
  T -->|"No, read from disk"| Ma["Major fault<br/>thousands × slower"]
```



**3 points to say:**

1. Virtual memory isolates processes.
2. Free RAM is cache; read `available`.
3. `write()` isn't durable until `fsync`.

## 1. Should `free` showing little RAM worry you?

Like a fridge: empty shelves hold leftovers for now (cache), cleared out the moment you need the space.

```text
$ free -h
        total   used   free   buff/cache   available
Mem:     31Gi   12Gi  0.6Gi        18Gi        18Gi
```

18 GiB is cache, and the kernel hands it back as soon as a process needs it. Worry only when `available` is low or the machine starts swapping (`si/so` in `vmstat` above 0).

## 2. Why don't PostgreSQL and Kafka grab all the RAM?

Every normal file read and write goes through the page cache.

- **PostgreSQL**: caches about 25% of RAM itself and relies on the page cache for the rest.
- **Kafka**: writes its log sequentially and lets the page cache serve consumers reading new data.

## 3. What if the power fails right after `write()`?

`write()` returns once the data **is in the page cache**, not yet on disk; a power cut loses it. For durability call `fsync` (Java: `FileChannel.force(true)`). Databases fsync their log on commit.

## Follow-up questions

- **A process asks for 10 GB but uses only 1 GB of RAM?** Lazy allocation: a page really exists only when first touched.
- **JVM and swap?** The GC touches the whole heap; swapped-out pages turn millisecond pauses into seconds.
- **Trap:** "Free RAM is good RAM." RAM not used as cache is wasted RAM.
