---
title: "Why does Kafka achieve such high throughput even though it writes everything to disk?"
level: mid
access: free
order: 240
subtopic: kafka-core
tags: [kafka, performance, zero-copy]
posts: [kafka-vi-sao-nhanh-va-ben]
related: [kafka-topic-partition-offset, kafka-producer-send-batching, kafka-isr-high-watermark-durability]
quiz:
  question: "A team enables TLS between consumers and brokers and sees broker CPU rise on reads. What is the reason tied to Kafka's design?"
  options:
    - "TLS disables the page cache so every read hits disk"
    - "TLS forces Kafka into random writes instead of appends"
    - "TLS breaks end-to-end batch compression"
    - "Zero-copy `sendfile` is lost, since data must be encrypted before sending"
  answer: 3
  why: "Zero-copy pushes data straight from page cache to the socket; with TLS the data must be read up to be encrypted, so it no longer applies. Sequential writes, page cache and batch compression are unchanged."
---

## Short answer

Kafka turns writing into **sequential appends to a log**, relies on the **OS page cache**, **batches and compresses** end to end, and pushes data to the socket with **zero-copy**; **partitions** spread the work over many disks and brokers.

```mermaid
flowchart TD
  P["Producer: batch + compress"] --> L["Sequential append to log"]
  L --> C["OS page cache"]
  C -->|"sendfile, zero-copy"| N["Socket to consumer"]
  N --> D["Consumer decompresses batch"]
```

**3 points to say:**

1. **Sequential, append-only writes**, using the **page cache** instead of a cache inside the JVM.
2. **End-to-end batching + compression**, **zero-copy** `sendfile` (lost once **TLS** is on), **partitions** for parallelism.
3. Trade-offs: per-message latency isn't the lowest, it **needs spare RAM** for the page cache; consumers reading old data cause disk reads.

## 1. Which techniques make it fast?

- **Sequential I/O**: random writes on an HDD manage a few hundred IOPS; sequential writes reach hundreds of MB/s. Kafka only appends, and reads sequentially by offset.
- **Page cache**: brokers write into the page cache and let the OS flush; consumers at the head of the log **read straight from RAM**. A small JVM heap (about 6 GB) leaves the rest of RAM to the page cache.
- **Batching**: producers group records per partition (`batch.size`, `linger.ms`); one request carries thousands of records.
- **End-to-end compression**: lz4/zstd at the producer, **stored compressed** on the broker, decompressed by consumers.
- **Zero-copy**: `FileChannel.transferTo` uses `sendfile`; data goes page cache → NIC, skipping two copies and context switches.
- **One binary format**: producer, disk and network share the record-batch format; the broker doesn't convert.
- **Parallelism**: partitions spread across brokers and disks; consumer groups read in parallel.

## 2. Does zero-copy always apply?

**No.** **TLS removes zero-copy**, since encryption happens in user space. A topic codec different from the producer's also forces the broker to decompress and recompress.

## 3. What are the trade-offs?

| Trade-off | Detail |
|---|---|
| Per-message latency | Not the lowest, because of batching |
| RAM dependence | Needs spare RAM for the page cache |
| Slow consumers | Reading old data outside the page cache hits disk and can slow producers on the same broker |

## Follow-up questions

- **Without fsync per message, how is it durable?** Durability comes from replication, not fsync.
- **How do slow consumers affect a broker?** Disk reads of old data, pushing hot data out of the page cache.
- **Trap:** "Kafka is fast because it keeps everything in RAM." It writes to disk, just in the way disks like best.
