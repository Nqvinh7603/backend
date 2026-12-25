---
title: "Why does Kafka achieve such high throughput even though it writes everything to disk?"
level: mid
access: pro
order: 240
subtopic: kafka-core
tier: extended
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
  wrong:
    - "The page cache works as before. TLS only adds an encryption step after the data is read out of the cache."
    - "TLS only affects data on the wire. The log on disk is still appended sequentially."
    - "Compression is done by the producer per batch and stays intact. TLS encrypts the already-compressed bytes in transit."
---

## Short answer

Kafka **writes sequentially by appending**, relies on the **OS page cache**, **batches with compression**, and sends data to the network with **zero-copy**. **Partitions** spread work across many disks and brokers.

```mermaid
flowchart TD
  P["Producer sends compressed batch"] --> L["Append to the log"]
  L --> C["OS page cache"]
  C -->|"zero-copy sendfile"| S["Socket to consumer"]
  C -->|"TLS enabled"| E["Must read it up to encrypt"]
```

**3 points to say:**

1. Sequential writes, the page cache.
2. Compressed batches, zero-copy, partitions.
3. Needs spare RAM for the page cache.

## 1. Which techniques make it fast?

Like writing in a notebook: writing straight on at the last page is much faster than flipping around for gaps to squeeze lines into.

- **Sequential writes**: disks, even HDDs, append very fast.
- **Page cache**: the OS caches, so no extra cache inside the JVM.
- **Batching + compression**: the producer compresses, the broker stores as is, the consumer decompresses.
- **Zero-copy** (`sendfile`): data goes straight from page cache to socket, skipping application memory.

## 2. Does zero-copy always work?

No. With **TLS**, data must be read up and encrypted before sending, so zero-copy is lost and broker CPU rises.

## 3. What are the trade-offs?

- Per-message latency isn't the lowest, because of batching.
- It needs **spare RAM** for the page cache; consumers reading old data hit the disk and push hot data out of cache.

## Follow-up questions

- **No fsync per message, so how is it durable?** Durability comes from copies on several brokers.
- **How do slow consumers affect the broker?** More disk reads, slowing other consumers too.
- **Trap:** "Kafka is fast because it keeps everything in RAM." It writes to disk, just in the way disks like best.
