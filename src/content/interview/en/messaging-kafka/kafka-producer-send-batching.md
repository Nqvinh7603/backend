---
title: "How does KafkaProducer.send() work internally: async sends, batching, linger.ms, compression and timeouts?"
level: mid
access: pro
order: 310
subtopic: producer
tier: extended
tags: [kafka, producer, batching]
posts: [kafka-producer-ben-trong, cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [why-kafka-is-fast, kafka-producer-no-message-loss-config, kafka-message-key-partitioning]
quiz:
  question: "`kafkaTemplate.send()` usually returns at once, but when the cluster is unreachable the calling thread hangs for about 60 seconds. Why?"
  options:
    - "`send()` blocks up to `max.block.ms` waiting for metadata or buffer space"
    - "`send()` is always synchronous and waits for each record's ACK"
    - "`linger.ms` defaults to 60 seconds before a batch is sent"
    - "The sender thread runs on the calling thread, so it blocks too"
  answer: 0
  why: "`send()` is asynchronous but still blocks up to `max.block.ms` (default 60 seconds) when metadata is missing or the buffer is full. `linger.ms` is only a few ms of batching, and the sender thread runs in the background."
  wrong:
    - "`send()` is asynchronous: it puts the record in the buffer and returns a `Future`. Waiting for the ACK only happens if you call `get()`."
    - "`linger.ms` is a few milliseconds of batching wait, and it runs on the background thread, so it never blocks the caller."
    - "The sender is a separate background thread. The caller blocks on fetching metadata, before the record reaches the buffer."
---

## Short answer

`send()` is **asynchronous**: it puts the record in a **per-partition buffer** and returns a `Future` at once; a **background thread** sends batches when full or when `linger.ms` expires. But it still **blocks up to `max.block.ms`** (60 s) waiting for metadata or a full buffer.

```mermaid
flowchart TD
  S["send()"] --> A["Per-partition buffer"]
  A -->|"batch.size full or linger.ms over"| T["Sender thread sends batch"]
  T --> B["Broker"]
  S -->|"no metadata, buffer full"| W["Blocks up to max.block.ms"]
```

**3 points to say:**

1. `send()` returning isn't on the broker yet.
2. Linger, batching, compression give throughput.
3. A broken cluster can hang `send()`.

## 1. How do you call `send()` properly?

Like dropping a letter in the post office box: dropping it doesn't mean it arrived. To know, wait for the receipt.

```java
template.send("orders", orderId, event)
        .whenComplete((res, ex) -> { if (ex != null) log.error("send failed", ex); });
```

The producer is thread-safe: use **one instance** for the whole application.

## 2. What do `linger.ms` and `batch.size` do?

- A few ms of `linger.ms` lets the producer gather more records; the default is 5 ms since Kafka 4.0, 0 before.
- Large batches + compression (`lz4`, `zstd`): high throughput for a few ms of latency.

## 3. A broken cluster hangs `send()` for 60 s?

- The calling thread blocks up to `max.block.ms` without metadata or with a full buffer.
- Lower `max.block.ms` for APIs that must answer fast, or write an **outbox** row in the DB and publish later.

Very large messages (a 50 MB file): store the file in object storage and send a **reference** through Kafka (claim-check).

## Follow-up questions

- **Which metrics matter?** `record-queue-time-avg`, `batch-size-avg`, `buffer-available-bytes`.
- **Does `linger.ms=0` make it faster?** Each message leaves sooner, but small batches lower total throughput.
- **Trap:** "When `send()` returns, the message is on the broker." It has only reached an in-memory buffer.
