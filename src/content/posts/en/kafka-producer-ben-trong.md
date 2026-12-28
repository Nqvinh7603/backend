---
title: "Inside the Kafka producer: send(), batching, the partitioner and transactions"
description: "Kafka goes down for two minutes of maintenance and the whole ordering API hangs with it, even though everyone says send() is asynchronous. Follow one record from send() to the broker to see where it waits, which numbers to set, and why one hung transaction freezes consumers."
date: 2026-11-18
area: messaging
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [kafka-producer, batching, sticky-partitioner, kafka-transactions, zombie-fencing, spring-kafka]
---

> **Kafka internals** series: **1. Inside the producer** · [2. Consumer groups, rebalancing and liveness](/en/posts/kafka-consumer-group-rebalance-va-liveness)

:::summary
Kafka's `send()` puts the record into a buffer in RAM, and another thread sends it. But when brokers don't answer, `send()` can hold your thread for up to 60 seconds, so lower `max.block.ms` wherever someone is waiting. Leave the retry count alone and set the limit with `delivery.timeout.ms`. Keep transactions very short, because one that hangs stops every `read_committed` consumer of that partition.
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
"Asynchronous" holds only when all is well. `send()` blocks up to **`max.block.ms`** (60 s), then reports a `TimeoutException` through the `Future` and callback.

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

A two-minute Kafka maintenance window had been announced. The ordering service calls `kafkaTemplate.send()` in its controller, and since `send()` is asynchronous, nobody worried. For exactly those two minutes the entire API timed out, including endpoints that never touch Kafka. The thread dump showed all 200 Tomcat threads standing inside `send()`.

## Before send() returns

```mermaid
flowchart TB
  A["send(record)"] --> B["Serializer"]
  B --> C["Partitioner"]
  C --> D["RecordAccumulator<br/>batches per partition"]
  D --> E["Sender thread"]
  E --> F["Broker leader"]
  F -- "ack" --> E
```

The first three steps in the picture run on your own thread: turn the key and value into bytes, pick a partition, put the record into a buffer called the `RecordAccumulator`. From there a separate thread, the sender thread, groups records into batches and sends them. "Asynchronous" describes this second half.

The first half has two places where it may wait. The producer needs to know how many partitions the topic has and who leads them (the metadata), and if it doesn't, it asks a broker and waits. The buffer is also only 32 MB, and when slow brokers let it fill up, you wait for free space. Both waits share one limit, `max.block.ms`, 60 seconds by default. With 200 threads, a minute is long enough to leave nobody answering customers.

## Hold the thread for 1.5 seconds, not 60

```java
Properties p = new Properties();
p.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, "kafka:9092");
p.put(ProducerConfig.ACKS_CONFIG, "all");
p.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true);
p.put(ProducerConfig.MAX_BLOCK_MS_CONFIG, 1_500);           // don't hold a thread for 60 s
p.put(ProducerConfig.DELIVERY_TIMEOUT_MS_CONFIG, 30_000);   // instead of retries=30
p.put(ProducerConfig.REQUEST_TIMEOUT_MS_CONFIG, 10_000);    // with the 30 s default the producer won't start
p.put(ProducerConfig.LINGER_MS_CONFIG, 10);
p.put(ProducerConfig.COMPRESSION_TYPE_CONFIG, "lz4");

producer.send(record, (meta, ex) -> {
    if (ex != null) metrics.increment("kafka.send.failed");   // only light work on the sender thread
});
// Kafka maintenance: after 1.5 s the callback receives
// TimeoutException: Topic orders not present in metadata after 1500 ms.
```

With Kafka's plain producer, `send()` still returns normally after those 1.5 seconds and the error sits in the `Future`, unnoticed unless someone looks. `KafkaTemplate` checks it for you and throws right away. Either way the event has not been sent. If you can't afford to lose it, don't send it inside the request; write it to an [outbox table](https://steelreed.com/en/posts/kafka-dual-write-exactly-once-va-thu-tu/) in the same transaction as the order.

Look at the `REQUEST_TIMEOUT_MS` line. `delivery.timeout.ms` must be at least `linger.ms` plus `request.timeout.ms`, and `request.timeout.ms` alone is 30 seconds by default. Remove the line and the producer won't start: `delivery.timeout.ms should be equal to or larger than linger.ms + request.timeout.ms`.

The callback runs on the sender thread, and every batch of this producer goes through that thread. If the callback writes to a database, a slow database slows down sending too. Count a metric, write a log line, and leave it there.

## Wait 5 ms, make 26 times fewer requests

`linger.ms` is how long the sender thread is willing to wait for a batch to fill up. Measured on Kafka 4.3 at 5,000 messages a second of 179 bytes each: at 0 it took 14,333 requests, at 5 it took 554, and acks came about 3 ms later. At 20 it took 147 requests and about 11 ms. The default has been 5 since Kafka 4.0, and in most cases you can leave it.

Compression works on the whole batch, so fuller batches compress better. JSON shrinks to about a tenth with `zstd` and a fifth with `lz4`. I use `lz4` for ordinary flows and `zstd` for large topics such as logs.

For records without a key, the producer stays with one partition until it has sent about a batch, then moves on, and it steers away from slow brokers. If an old tutorial tells you to set `partitioner.class` to `DefaultPartitioner`, skip that step; the class is gone from Kafka 4.

## Leave the retry count alone

Many configs contain `retries=30`, meaning "try plenty of times to be safe". Kafka's own default is far higher, practically unlimited, and what stops it is `delivery.timeout.ms`, counted from the moment you call `send()`. With 30, you may run out of attempts before a new leader is up. When the log says `TimeoutException: Expiring N record(s)`, the records waited longer than that limit, and raising `retries` changes nothing.

## One hung transaction stops the partition

Kafka lets you send several records to several partitions in one transaction. A consumer set to `read_committed` only reads up to the first record of the oldest open transaction. That position is called the LSO (last stable offset). Records from other producers behind it have to wait as well, even if they are already committed. From the outside you see lag growing steadily and no error anywhere.

So keep transactions under a second and don't call a slow API or database in the middle. Give each pod a fixed `transactional.id`. A new pod with the same id gets a new epoch, the broker rejects the old pod if it comes back to life, and the unfinished transaction is cleaned up. With a random id you lose both.

## Exercises

### Exercise 1: "30 retries, so no messages lost"

An AI hands you a producer config with that sentence: `retries=30`, `max.block.ms` left at its default, `send()` called in the controller, and a callback that writes the send status to the database. Find the problems and fix them.

::::deep[Solution to Exercise 1]
1. `retries=30` isn't the real limit. `delivery.timeout.ms` (120 seconds by default) is what stops retrying, and 30 attempts may run out before a new leader is up.
2. A `max.block.ms` of 60 seconds in a controller: when brokers struggle, HTTP threads are held, and once they run out the whole API hangs.
3. The callback writes to the database on the sender thread, so a slow database makes every batch wait.

The fix: remove `retries`, set `delivery.timeout.ms` to the time you can afford to wait, set `max.block.ms` to 1 or 2 seconds and return a 503. The callback only counts a metric; database writes go to a separate executor. As for "no messages lost", only an outbox can keep that promise.
::::

### Exercise 2: A consumer that has not moved since 10:05

A `read_committed` consumer on `payments` hasn't moved since 10:05. Lag grows steadily and there are no exceptions. A `read_uncommitted` consumer on the same topic keeps going. At 10:05 a relay pod froze in a long GC while it had a transaction open. Why, what do you do in the first 15 minutes, and what is the real fix?

::::deep[Solution to Exercise 2]
The relay pod's transaction is still open, so the LSO is stuck there. `read_committed` never reads past the LSO, not even records that other producers committed after 10:05.

In the first 15 minutes, find it with `kafka-transactions.sh find-hanging` and `abort` it. Another way is to start a new instance with the same `transactional.id`, which shuts out the old one and aborts the unfinished transaction.

The real fix: bring `transaction.timeout.ms` down to a few tens of seconds, keep transactions under a second, and do nothing slow in the middle. Add an alert on `LastStableOffsetLag`.
::::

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
