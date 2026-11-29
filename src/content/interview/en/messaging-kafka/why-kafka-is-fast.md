---
title: "Why does Kafka achieve such high throughput even though it writes everything to disk?"
level: mid
access: free
order: 240
subtopic: kafka-core
tags: [kafka, performance, zero-copy]
posts: [kafka-vi-sao-nhanh-va-ben]
related: [kafka-topic-partition-offset, kafka-producer-send-batching, kafka-isr-high-watermark-durability]
---

## Short answer

Kafka turns the problem into **sequential appends to a log**, which is fast on both HDD and SSD. It relies on **the OS page cache** instead of a JVM-side cache, **batches messages with compression** across producer, broker and consumer, and uses **zero-copy** (`sendfile`) to move data from the page cache to the socket without passing through user space. **Partitions** parallelize across disks and brokers.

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

## Summary

- Sequential, append-only writes.
- The page cache instead of a JVM cache.
- Batching + end-to-end compression.
- Zero-copy (lost with TLS).
- Partitions for parallelism.

## Follow-up questions

- **Without fsync per message, how is it durable?** Durability comes from replication, not fsync.
- **How do slow consumers affect a broker?** Disk reads of old data, pushing hot data out of the page cache.
- **Trap:** "Kafka is fast because it keeps everything in RAM." It writes to disk, just in the way disks like best.
