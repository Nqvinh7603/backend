---
title: "Why does Kafka achieve such high throughput even though it writes everything to disk?"
level: mid
access: free
order: 90
tags: [kafka, performance, zero-copy]
posts: [kafka-vi-sao-nhanh-va-ben]
related: [kafka-topic-partition-offset, kafka-producer-send-batching, kafka-isr-high-watermark-durability]
---

## Short answer

Kafka turns the problem into sequential appends to a log, which is close to memory speed on both HDDs and SSDs. It relies on the OS page cache instead of a cache inside the JVM, batches and compresses messages end to end across producer, broker and consumer, and uses zero-copy (`sendfile`) to move data from the page cache to the socket without passing through user space. Partitions parallelise the work across disks and brokers.

## Deep dive

- Sequential I/O: random writes on an HDD manage a few hundred IOPS, while sequential writes reach hundreds of MB/s. Kafka only appends, never updates in place, and reads sequentially by offset.
- Page cache: the broker writes into the page cache and lets the OS flush. Consumers keeping up with the head of the log read straight from RAM. The JVM heap stays small (around 6 GB) so GC barely matters, and the rest of RAM goes to the page cache.
- Batching: producers group records per partition (`batch.size`, `linger.ms`), so one request carries thousands of records. Brokers write whole batches and consumers fetch whole batches. Per-request overhead is amortised.
- End-to-end compression: batches are compressed with lz4/zstd on the producer, stored compressed on the broker and decompressed by the consumer. That cuts network and disk usage several times for JSON.
- Zero-copy: `FileChannel.transferTo` uses `sendfile`, so data goes page cache → NIC, skipping two copies and context switches. Note that TLS loses zero-copy because encryption happens in user space.
- One binary format: producer, disk and network share the same record-batch format, so brokers do not convert anything.
- Parallelism: partitions spread across brokers and disks; consumer groups read in parallel.

Trade-offs: per-message latency is not the lowest (batches wait), and brokers depend on spare RAM for the page cache.

## Tips & follow-ups

- Follow-up: if it does not fsync each message, why is it durable? Durability comes from replication, not fsync.
- Senior point: a lagging consumer reading old data that is no longer in the page cache causes disk reads and can slow producers on the same broker.
- **Common misconception:** Kafka is fast because it keeps everything in RAM. It writes to disk, just in the way disks like best.
