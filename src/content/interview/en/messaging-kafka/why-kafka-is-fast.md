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

Kafka only appends to the end of files, leaves caching to the OS page cache, groups messages into compressed batches and sends them to the network with zero-copy. Partitions spread the load across many disks and brokers.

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

## 1. The broker appends whole batches to the end of a log file

On the broker's disk each partition is a series of log files. New messages always go at the end, and sequential writes like that are fast even on an HDD.

The producer groups many messages into a batch and compresses it before sending. With default settings the broker stores the compressed batch as it is, and the consumer does the decompressing. Both the network and the disk carry fewer bytes.

## 2. Consumers read from the page cache through `sendfile`

Data that was just written is still in the page cache, the RAM the OS uses to cache files. A consumer that keeps up is served from there, so the broker doesn't need a second cache inside the JVM.

The `sendfile` call moves data from the page cache to the socket without copying it through the broker's own memory. That is zero-copy. With TLS on, the broker has to read the data up and encrypt it before sending, so zero-copy is lost and CPU rises. The other techniques are unaffected.

## 3. In return, Kafka needs spare RAM and waits to fill batches

Don't give most of the machine's RAM to the heap, because the page cache needs what is left. A consumer rereading last week's data makes the broker read from disk and also pushes fresh data out of the cache.

Raising `linger.ms` to fill bigger batches lifts throughput, but each message arrives later.

## Follow-up questions

- **No fsync per message, so how is it durable?** Durability comes from copies on several brokers.
- **How do slow consumers affect the broker?** More disk reads, which slow other consumers down too.
- **Trap:** Saying Kafka keeps everything in RAM is wrong. Messages live in log files on disk, and the RAM is only the OS cache.
