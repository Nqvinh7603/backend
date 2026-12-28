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

`send()` puts the record in a buffer and returns a `Future`; a background thread sends records in batches. It can still block for up to `max.block.ms` (60 s) when metadata is missing or the buffer is full.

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

## 1. `send()` returns a `Future` before the broker has the record

An `OrderCreated` event is serialized, assigned a partition from its `orderId`, and placed in that partition's buffer. At this point `send()` has returned and the broker has received nothing. To learn the outcome, attach a callback:

```java
template.send("orders", orderId, event)
        .whenComplete((res, ex) -> { if (ex != null) log.error("send failed", ex); });
```

The producer retries temporary errors by itself. If the record still isn't delivered after `delivery.timeout.ms` (2 minutes by default), the callback gets an error. The producer is thread-safe, so the whole application shares one instance.

## 2. `linger.ms` and `batch.size` decide when a batch leaves

The sender thread sends a batch once it reaches `batch.size` or has waited `linger.ms`, whichever comes first. `linger.ms` defaults to 5 ms since Kafka 4.0; before that it was 0. For throughput, raise both and turn on `lz4` or `zstd`, since larger batches compress better. Each message then waits a few ms longer.

## 3. `max.block.ms` holds the calling thread when the cluster is down

Without a connection to the cluster the producer can't fetch metadata, so `send()` waits on the very thread that is handling the request, for up to 60 seconds. A full buffer has the same effect.

Lower `max.block.ms` for APIs that must answer quickly. If the event must not be lost, write it to an outbox table in the same transaction as the order and publish it later.

## Follow-up questions

- **Which metrics do you watch?** `record-queue-time-avg`, `batch-size-avg`, `buffer-available-bytes`.
- **Can you send a 50 MB file through Kafka?** Better to put the file in object storage and send a reference to it (claim-check).
- **Trap:** If you call `send()` and ignore the `Future`, send errors go unnoticed. The API reports success while the event never reached the broker.
