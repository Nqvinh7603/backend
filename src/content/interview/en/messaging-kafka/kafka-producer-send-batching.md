---
title: "How does KafkaProducer.send() work internally: async sends, batching, linger.ms, compression and timeouts?"
level: mid
access: pro
order: 100
tags: [kafka, producer, batching]
posts: [kafka-producer-ben-trong, cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [why-kafka-is-fast, kafka-producer-no-message-loss-config, kafka-message-key-partitioning]
---

## Short answer

`send()` is asynchronous: it serialises, picks a partition, appends the record to a per-partition buffer (the RecordAccumulator) and returns a `Future` immediately; a background sender thread groups batches and sends them to leaders. A batch goes out when it reaches `batch.size` or has waited `linger.ms`. A producer needs at least three settings: `bootstrap.servers`, `key.serializer`, `value.serializer`. `send()` can block for up to `max.block.ms` (60 seconds by default) while waiting for metadata or buffer space.

## Deep dive

```java
producer.send(new ProducerRecord<>("orders", orderId, json), (meta, ex) -> {
    if (ex != null) log.error("send failed {}", orderId, ex); // handle real failures
});
// producer.send(...).get() makes it synchronous and kills throughput
```

### `linger.ms` and `batch.size`

- `batch.size` (default 16 KB) is the upper bound of one batch per partition, not a threshold to wait for.
- `linger.ms` (default 5 ms since Kafka 4.0, 0 before) is how long to wait for more records. Under high load batches fill before linger expires; under low load linger decides latency.
- Raising `linger.ms` to 10–50 ms and `batch.size` to 64–256 KB, plus `compression.type=lz4` or `zstd`, often multiplies throughput.

Compress on the producer and leave the topic at `compression.type=producer`. If the topic sets a different codec, the broker must decompress and recompress every batch: CPU cost and no zero-copy.

### `send()` hangs for 60 seconds when the cluster is down

An HTTP thread calling `send()` blocks when metadata is unavailable or `buffer.memory` (32 MB) is full. Redesign: lower `max.block.ms` (e.g. 1–2 s), set a sensible `delivery.timeout.ms`, do not call Kafka directly on a critical request path but write to a DB outbox, and add a circuit breaker.

### Large messages (e.g. a 50 MB file)

Kafka defaults to roughly 1 MB (`max.request.size`, `message.max.bytes`). Do not raise limits to tens of MB; use claim-check: upload the file to S3 and send an event with its location and checksum.

## Tips & follow-ups

- Callbacks run on the sender thread; do not do heavy work in them.
- Follow-up: is the producer thread-safe? Yes; use one instance for the whole application.
- Senior point: watch `record-queue-time-avg`, `batch-size-avg`, `buffer-available-bytes`.
- **Common misconception:** when `send()` returns, the message is on the broker. It is only in an in-memory buffer.
