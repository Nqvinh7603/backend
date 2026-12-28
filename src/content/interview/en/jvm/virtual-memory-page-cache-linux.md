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

Virtual memory gives each process its own address space. Touching an unmapped page is a page fault: cheap if the page is already in RAM, very slow if it must come from disk. Free RAM is used as page cache, so read the `available` column.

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

## 1. Reading `free -h`: check `available`, not `free`

```text
$ free -h
        total   used   free   buff/cache   available
Mem:     31Gi   12Gi  0.6Gi        18Gi        18Gi
```

Going by the `free` column, RAM is nearly gone. In fact 18 GiB is holding the contents of recently read and written files, to save the next trip to disk. When a process needs more memory, the kernel takes it back from there.

Worry when `available` gets low, or when `si` and `so` in `vmstat 1` stay above 0, which means the machine is swapping. Running `drop_caches` only makes later reads slower.

## 2. How PostgreSQL and Kafka use the page cache

PostgreSQL usually has `shared_buffers` at about 25% of RAM. A page that isn't in there may still be in the page cache, which saves a disk read.

Kafka appends to the end of its log, and consumers mostly read what was just written, which is still in the page cache. That's why a broker gets a moderate heap and leaves RAM to the kernel.

## 3. Data from `write()` is durable only after `fsync`

`write()` returns once the data is in the page cache. If the app crashes at that point nothing is lost, because the kernel still writes it out. If the whole machine loses power, that data is gone.

To be sure, call `fsync`, which in Java is `FileChannel.force(true)`. By default databases fsync their log on commit.

## Follow-up questions

- **A process asks for 10 GB but uses only 1 GB of RAM?** The kernel has only handed out virtual addresses, not RAM. A page gets RAM the first time it is touched.
- **Does swap hurt a JVM?** Yes. When the GC touches pages that went to disk they must be read back, so millisecond pauses can become seconds.
- **Trap:** An alert on the `free` column fires almost all the time, because Linux uses up idle RAM on purpose. Alert on `available`.
