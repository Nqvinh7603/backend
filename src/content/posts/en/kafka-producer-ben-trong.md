---
title: "Inside the Kafka producer: send(), batching, the partitioner and transactions"
description: "How a record travels from send() to the broker (RecordAccumulator, sender thread, buffer.memory, max.block.ms), measured effects of linger.ms and compression on Kafka 4.3, the uniform sticky partitioner, retrying the right way, and transactions from the inside: coordinator, control markers, LSO, fencing."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [kafka-producer, batching, sticky-partitioner, kafka-transactions, zombie-fencing, spring-kafka]
---

> **Kafka internals** series: **1. Inside the producer** · [2. Consumer groups, rebalancing and liveness](/en/posts/kafka-consumer-group-rebalance-va-liveness)

:::summary
```mermaid
flowchart TB
  A["send(record)"] --> B["Serializer"]
  B --> C["Partitioner"]
  C --> D["RecordAccumulator<br/>batches per partition"]
  D --> E["Sender thread"]
  E --> F["Broker leader"]
  F -- "ack" --> E
```

- `send()` only drops the record into the **RecordAccumulator**; a separate **sender thread** sends batches.
- `send()` **can block** for up to `max.block.ms` (60 s) when metadata is missing or `buffer.memory` (32 MB) is full.
- At 5,000 msg/s: `linger.ms=0` costs 14,333 requests, `linger.ms=5` only 554, for ~3 ms more wait.
- Retries: keep the default `retries` and bound them with `delivery.timeout.ms`; don't set `retries=30`.
- A long-open transaction stalls every `read_committed` consumer at the **LSO** until it finishes or times out.

**Read on if:** your API hangs while Kafka is under maintenance, or `read_committed` consumers stall with no error.
:::

::::sheet
### The path of send()
`send()` sends nothing: it serialises, picks a partition and drops the record into the **RecordAccumulator** (a per-partition buffer). A separate **sender thread** collects batches and sends them.

```mermaid
flowchart TD
  A["send(record)"] --> B["Serializer key, value"]
  B --> C["Partitioner"]
  C --> D["RecordAccumulator: batch per partition"]
  D --> E["Sender thread: group by broker"]
  E --> F["Leader broker"]
```

### send() can block
"Asynchronous" holds only when all is well. `send()` blocks up to **`max.block.ms`** (60 s), then throws `TimeoutException`.

- No metadata yet: broker unreachable
- `buffer.memory` (32 MB) full because the broker is slow
- SLA-bound paths: cut `max.block.ms` to 1–2 s
- Callbacks run on the sender thread: log, metrics only

### linger.ms: real numbers
Waiting a few ms so batches fill up cuts the request count by tens of times. Measured at 5,000 msg/s, 179-byte records, `acks=all`:

| `linger.ms` | Requests | Time to ack |
| --- | --- | --- |
| 0 | 14,333 | 0.3 ms |
| 5 (default since 4.0) | 554 | 3.0 ms |
| 20 | 147 | 10.8 ms |

### How the partitioner picks
Without a key it's **uniform sticky** (Kafka 3.3): stick to one partition until about `batch.size` bytes are sent, then switch, avoiding slow brokers.

```mermaid
flowchart TD
  A{"Record names a partition?"} -- yes --> P["Use that partition"]
  A -- no --> B{"Has a key?"}
  B -- yes --> K["murmur2(key) % partitions"]
  B -- no --> S["Uniform sticky"]
```

### Retrying the right way
Leave `retries` at its default (unlimited) and cap by **time**: `delivery.timeout.ms` (120 s) counts from `send()`, including accumulator wait and every retry.

| Error type | Example | What the producer does |
| --- | --- | --- |
| Retriable | `NOT_LEADER_OR_FOLLOWER`, timeouts | Retries with backoff |
| Non-retriable | `RecordTooLargeException` | Reports to the callback at once |

### Transactions under the hood
`transactional.id` + **epoch** fence the old instance; the coordinator writes **control markers** into each partition. `read_committed` consumers read only up to the **LSO**.

```mermaid
sequenceDiagram
  participant P as Producer
  participant TC as Coordinator
  participant B as Partition leaders
  P->>TC: InitProducerId, new epoch
  P->>B: Produce batch (PID, epoch)
  P->>TC: EndTxn(COMMIT)
  TC->>B: WriteTxnMarkers(COMMIT)
```

### Remember
- `send()` only queues in RAM; the sender thread ships batches.
- Compression works per batch: zstd and gzip reach about 1/10.
- Don't set the old `partitioner.class`; use the built-in one.
- Offsets have "holes" because control markers take offsets.
### Interview points
- Is `send()` synchronous? → No, but it can block up to `max.block.ms`.
- What do you set `retries` to? → The default; cap with `delivery.timeout.ms`.
- How is a zombie producer stopped? → Same `transactional.id`, new epoch, old instance fenced.
### Common mistakes
- Writing to a DB or calling HTTP in the callback, stalling every other batch.
- A long-open transaction freezes every `read_committed` consumer on that partition.
- A topic codec different from the producer's: the broker recompresses, losing zero-copy.
::::

## 1. The problem

An ordering service calls `kafkaTemplate.send()` in its controller. Kafka goes into maintenance for **2 minutes**, and the whole ordering API times out, including endpoints that don't use Kafka: all 200 Tomcat threads are stuck in `send()`, each for up to 60 seconds.

## 2. Key idea

On your thread, `send()` does four things: waits for the topic's **metadata**, serialises, picks a partition, and appends to a batch in the accumulator. The sender thread groups batches by broker and sends when a batch is full (`batch.size`, 16 KB) or `linger.ms` has elapsed. Missing metadata or a full buffer makes `send()` block for up to `max.block.ms`.

| `linger.ms` (5,000 msg/s, 179 B) | Requests | Records per request | Extra delay |
| --- | --- | --- | --- |
| 0 | 14,333 | 1.0 | 0.3 ms |
| 5 (default since Kafka 4.0) | 554 | 27.3 | ~3 ms |
| 20 | 147 | 104.9 | ~11 ms |

Compression works on whole batches: zstd and gzip shrink JSON to about 1/10, lz4 and snappy to about 1/5. Without a key, the producer sticks to one partition for about `batch.size` bytes before moving on (**uniform sticky**, Kafka 3.3), favouring less busy brokers.

### 2.1 Which settings?

| Choice | Use when | Don't use when |
| --- | --- | --- |
| `max.block.ms` 1–2 s | `send()` on a path with an SLA (an HTTP request) | background jobs that can wait |
| `linger.ms` 5–20 + `lz4` | high throughput, a few ms of delay is fine | you need the lowest per-record latency |
| `zstd` | large topics: logs, CDC, analytics | latency comes first |
| Large `delivery.timeout.ms` | riding out long leader outages | callers need an early failure |
| Outbox instead of `send()` in the request | events must survive a Kafka outage | losing an event is fine |

Producer callbacks run on the **sender thread**: writing a DB or calling HTTP there makes every other batch wait. Don't set `partitioner.class` (the deprecated classes disable slow-broker avoidance).

## 3. In Java

A producer for a path with an SLA: no hung HTTP threads.

```java
Properties p = new Properties();
p.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, "kafka:9092");
p.put(ProducerConfig.ACKS_CONFIG, "all");
p.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true);
p.put(ProducerConfig.MAX_BLOCK_MS_CONFIG, 1_500);           // don't hold a thread for 60 s
p.put(ProducerConfig.DELIVERY_TIMEOUT_MS_CONFIG, 30_000);   // instead of retries=30
p.put(ProducerConfig.LINGER_MS_CONFIG, 10);
p.put(ProducerConfig.COMPRESSION_TYPE_CONFIG, "lz4");

producer.send(record, (meta, ex) -> {
    if (ex != null) metrics.increment("kafka.send.failed");   // only light work on the sender thread
});
// Kafka maintenance: send() throws TimeoutException after 1.5 s, the controller returns 503 instead of hanging
```

`TimeoutException: Expiring N record(s)` means records sat longer than `delivery.timeout.ms`: raising `retries` is pointless. Other languages: librdkafka (Go, Python, Node.js) has similar `linger.ms` and `queue.buffering.max.messages`.

::::deep[Transactions from the inside]
- The **coordinator** is the broker leading partition `hash(transactional.id) % 50` of `__transaction_state`. `initTransactions()` issues a PID and a new **epoch**; an older instance with the same `transactional.id` that keeps sending gets `InvalidProducerEpochException`: it's been **fenced**.
- `EndTxn(COMMIT)` writes a **control marker** into every participating partition; markers take an offset, so offsets have "gaps".
- The **LSO** (last stable offset) is the first offset of a still-open transaction. `read_committed` consumers stop there, **even for other producers' records** committed later. Lag grows with no error.
- Keep transactions under 1 s; `transaction.timeout.ms` defaults to 60 s; watch `LastStableOffsetLag`; clear hung transactions with `kafka-transactions.sh find-hanging` and `abort`.
- A role-based fixed `transactional.id` (a StatefulSet pod) fences zombies and completes unfinished transactions; a random one loses fencing.
- Kafka 4.0 (KIP-890) bumps the epoch after every transaction, so slow retries from an old transaction can't leak into the next.
::::

## 4. Working with AI

**Hand to AI:** producer configs for a stated goal, `kafka-producer-perf-test.sh` runs with real payloads, tests simulating a dead broker.

**Check in AI-written code:**

- [ ] Short `max.block.ms` on SLA paths; never the 60 s default inside a controller.
- [ ] No `retries=30`; bounded by `delivery.timeout.ms`.
- [ ] Callbacks don't write to a DB or call HTTP.
- [ ] No deprecated `partitioner.class`.
- [ ] Transactions are short; `transactional.id` is stable per instance.

## 5. Exercises

### Exercise 1: Review a "fault tolerant" config

The AI configured a producer, saying "30 retries, so no messages lost": `retries=30`, default `max.block.ms`, `send()` called in the controller, a callback that writes send status to the DB. Find the problems and fix them.

::::deep[Solution to Exercise 1]
1. `retries=30` isn't the real limit: retries are bounded by `delivery.timeout.ms` (120 s by default). A low `retries` can even run out before a new leader comes up.
2. The default `max.block.ms` of 60 s: when brokers struggle, HTTP threads are held, and once the pool is exhausted the whole API hangs.
3. A callback writing to the DB runs on the sender thread: a slow DB makes every batch wait.

Fix: drop `retries`, set `delivery.timeout.ms` to your SLA; `max.block.ms` 1–2 s with a 503; the callback only bumps a metric, DB writes go to a separate executor. If events must not be lost, use an outbox instead of `send()` in the request.
::::

### Exercise 2: Read a stalled-consumer incident

A `read_committed` consumer on `payments` hasn't moved since 10:05; lag grows steadily, no exceptions. A `read_uncommitted` consumer on the same topic keeps going. At 10:05 a relay pod froze in a long GC while holding an open transaction. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** the open transaction pins the **LSO**. `read_committed` won't read past it, not even other producers' records committed afterwards.
- **15 minutes:** `kafka-transactions.sh find-hanging` to find it, then `abort`; or start a new instance with the same `transactional.id` to fence it and abort the unfinished transaction.
- **Root fix:** a short `transaction.timeout.ms` (tens of seconds), transactions under 1 s, no slow DB or HTTP calls inside a transaction; alert on `LastStableOffsetLag`.
::::

## Summary

- `send()` goes into the accumulator; the sender thread sends batches.
- `send()` blocks up to `max.block.ms`; keep it short on SLA paths.
- A few ms of `linger.ms` cuts requests by tens of times.
- Retries are bounded by `delivery.timeout.ms`, not `retries`.
- A long-open transaction pins the LSO and stalls every `read_committed` consumer.

Read more: [Part 2: Consumer groups, rebalancing and liveness](/en/posts/kafka-consumer-group-rebalance-va-liveness).

## Useful phrases for interviews

- "send() only appends to the record accumulator; a background sender thread does the network I/O."
- "send() can still block, on missing metadata or a full buffer, for up to max.block.ms."
- "In my test, five milliseconds of linger cut the request count from about fourteen thousand to five hundred."
- "Batch size is measured after compression, so a stronger codec packs more records per request."
- "Keyless records stick to one partition for about a batch, then the partitioner moves on."
- "I don't tune the retry count; I bound retries with delivery timeout."
- "Each transaction leaves a control marker in every partition it touched, which is why offsets have gaps."
- "Read-committed consumers stop at the last stable offset, so one hung transaction freezes them."
- "A stable transactional id lets the new instance fence the zombie."
