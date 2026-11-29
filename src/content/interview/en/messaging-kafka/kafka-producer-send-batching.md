---
title: "How does KafkaProducer.send() work internally: async sends, batching, linger.ms, compression and timeouts?"
level: mid
access: pro
order: 310
subtopic: producer
tags: [kafka, producer, batching]
posts: [kafka-producer-ben-trong, cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [why-kafka-is-fast, kafka-producer-no-message-loss-config, kafka-message-key-partitioning]
---

## Short answer

`send()` is **asynchronous**: it serializes, picks a partition, puts the record into a **per-partition buffer** (the RecordAccumulator) and **returns a `Future` immediately**; a **background sender thread** batches and ships to the leader. A batch is sent when it **fills `batch.size`** or **waits past `linger.ms`**. A producer needs at minimum `bootstrap.servers`, `key.serializer` and `value.serializer`. `send()` **can block** for up to `max.block.ms` (60 seconds by default) while waiting for metadata or a full buffer.

## 1. How do you call `send()` properly?

```java
producer.send(new ProducerRecord<>("orders", orderId, json), (meta, ex) -> {
    if (ex != null) log.error("send failed {}", orderId, ex);   // handle real failures
});
// producer.send(...).get() makes it synchronous and throughput drops sharply
```

The callback runs on **the sender thread**: don't do heavy work in it.

## 2. How do `linger.ms` and `batch.size` affect things?

- **`batch.size`** (16 KB by default): an upper bound per partition batch, **not a threshold it waits to reach**.
- **`linger.ms`** (5 ms by default since Kafka 4.0, previously 0): how long to wait for more records. At high traffic batches fill first; at low traffic linger decides latency.
- Raising `linger.ms` to 10–50 ms and `batch.size` to 64–256 KB, plus **`compression.type=lz4` or `zstd`**, often multiplies throughput.

Compress at **the producer** and leave the topic at `compression.type=producer`. If the topic sets a different codec, the broker must **decompress and recompress** every batch: CPU cost and no zero-copy.

## 3. What if a cluster problem makes `send()` hang for 60 seconds?

HTTP threads block when metadata can't be fetched or `buffer.memory` (32 MB) is full.

- Lower **`max.block.ms`** (e.g. 1–2 s) and set a sensible `delivery.timeout.ms`.
- **Don't call Kafka directly** on critical request paths: write to an **outbox** in the DB.
- Add a **circuit breaker**.

## 4. Can you send a 50 MB file through Kafka?

The default limit is about **1 MB** (`max.request.size`, `message.max.bytes`). Don't raise it to tens of MB; use a **claim check**: upload the file to S3 and send an event with its path and checksum.

## Summary

- `send()` is async: into a buffer, shipped by the sender thread.
- Batches go when `batch.size` fills or `linger.ms` expires.
- Linger + large batches + compression = high throughput.
- `send()` can still block: lower `max.block.ms`, use an outbox.
- Large payloads: claim check.

## Follow-up questions

- **Is the producer thread-safe?** Yes; use one instance for the whole application.
- **Which metrics matter?** `record-queue-time-avg`, `batch-size-avg`, `buffer-available-bytes`.
- **Trap:** "When `send()` returns, the message is on the broker." It's only in an in-memory buffer.
