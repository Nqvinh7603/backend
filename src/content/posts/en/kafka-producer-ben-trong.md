---
title: "Inside the Kafka producer: send(), batching, the partitioner and transactions"
description: "How a record travels from send() to the broker (RecordAccumulator, sender thread, buffer.memory, max.block.ms), measured effects of linger.ms and compression on Kafka 4.3, the uniform sticky partitioner, retrying the right way, and transactions from the inside: coordinator, control markers, LSO, fencing."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [kafka-producer, batching, sticky-partitioner, kafka-transactions, zombie-fencing, spring-kafka]
---

> **Kafka internals** series: **1. Inside the producer** · [2. Consumer groups, rebalancing and liveness](/en/posts/kafka-consumer-group-rebalance-va-liveness)

The post on [why Kafka is fast and durable](/en/posts/kafka-vi-sao-nhanh-va-ben) covered `acks`, ISR, batching and the idempotent producer as ideas. This one opens up the Java producer to explain why `send()` can hang for 60 seconds and why one open transaction freezes `read_committed` consumers.

:::summary
- `send()` only drops the record into the **RecordAccumulator**; a separate **sender thread** ships batches.
- `send()` **can block** for up to `max.block.ms` (60 s) on missing metadata or a full `buffer.memory` (32 MB).
- At 5,000 msg/s: `linger.ms=0` took 14,333 requests, `linger.ms=5` took 554 (+~3 ms), `linger.ms=20` took 147 (+~11 ms).
- No key: stick to one partition for about `batch.size` bytes, then move (uniform sticky, Kafka 3.3).
- Retries: keep the default `retries`, bound them with `delivery.timeout.ms`, don't set `retries=30`.
- Transactions: epoch for **fencing**, a **control marker** per partition; `read_committed` reads only up to the **LSO**.
- Trap #1: a long-open transaction blocks every `read_committed` consumer until it ends or hits `transaction.timeout.ms`.

**Picture it:** the producer is a post office: letters go into per-route slots (accumulator), and the van (sender thread) leaves when a slot is full or on schedule (`linger.ms`).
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

## 1. The path of `send()`

**Key idea:** `send()` puts the record into an in-memory queue and returns a `Future`; the sender thread ships it later, one batch per partition.

```mermaid
flowchart LR
  A["send(record)"] --> B["Key/value serializer"]
  B --> C["Partitioner"]
  C --> D["RecordAccumulator<br/>batches per partition"]
  D --> E["Sender thread<br/>groups batches per broker"]
  E --> F["Leader broker"]
  F -- "ack" --> E
  E -- "callback / Future" --> A
```

On your thread: wait for metadata → serialize → partitioner → append to a batch; the sender thread groups batches **by broker**.

:::pitfall[`send()` can block the calling thread for 60 seconds]{level=senior}
It blocks on missing metadata or a full `buffer.memory` (default 32 MB), for up to `max.block.ms` (default 60,000 ms), then throws `TimeoutException`. Called on an HTTP thread, a broker hiccup drains the web server's thread pool.

Fix: `max.block.ms` of 1–2 s for SLA-bound paths, watch `buffer-available-bytes`, have an outbox or return 503.
:::

:::pitfall[Doing heavy work inside the producer callback]{level=mid}
Callbacks (and `whenComplete` on Spring `KafkaTemplate`) run on the **sender thread**: a DB write or HTTP call there makes every other batch wait. Only log, bump a metric, or hand off to another executor.
:::

::::deep[Each step of send() on the calling thread]
| Step on your thread | What happens |
| --- | --- |
| 1 | Wait for the topic's **metadata** (which partitions, where the leaders are) if it isn't cached yet |
| 2 | Serialize key and value to bytes (part 2 of this series) |
| 3 | The partitioner picks a partition (section 3) |
| 4 | Append to that partition's open batch in the **RecordAccumulator**; ready when it reaches `batch.size` or has waited `linger.ms` |

One request carries batches for many partitions led by the same broker; each connection allows up to `max.in.flight.requests.per.connection` (default 5) unacknowledged requests. The callback includes `whenComplete` on the `CompletableFuture` returned by `KafkaTemplate`. `send()` waits on metadata when the broker is unreachable or the topic doesn't exist yet; `buffer.memory` fills when the broker is slower than your write rate.
::::

::::deep[Settings around the accumulator and the timeouts of one send]
| Setting | Default | Meaning |
| --- | --- | --- |
| `buffer.memory` | 32 MB | Total RAM for unsent batches, shared by all partitions |
| `max.block.ms` | 60,000 | Longest `send()` (and `partitionsFor`, `initTransactions`…) may block |
| `batch.size` | 16,384 bytes | Maximum size of one batch for one partition |
| `linger.ms` | 5 (since Kafka 4.0, 0 before) | Extra wait so batches fill up |
| `max.request.size` | 1 MB | Largest request (and record); bigger records are rejected on the client |
| `request.timeout.ms` | 30,000 | Wait for one request's response |
| `delivery.timeout.ms` | 120,000 | Total time from `send()` to success or failure, including time in the accumulator and all retries |

A record bigger than `batch.size` can still be sent (alone in its own batch) as long as it is under `max.request.size` and the broker's `message.max.bytes`.

Metrics worth watching (`producer-metrics`): `record-queue-time-avg` (how long records wait in the accumulator), `batch-size-avg`, `records-per-request-avg`, `compression-rate-avg`, `buffer-available-bytes`, `record-error-rate`, `request-latency-avg`.
::::

## 2. Batching and compression: real numbers

**Key idea:** `linger.ms` only matters when load is **below** what the producer can send; compression works on the whole batch, so fuller batches compress better.

Kafka 4.3.2, 179-byte JSON, a steady 5,000 records/second for 3 seconds, 3 partitions, `acks=all`:

| `linger.ms` | Requests | Records per request | Average batch | Time to ack (average) |
| --- | --- | --- | --- | --- |
| 0 | 14,333 | 1.0 | 263 B | 0.3 ms |
| 5 | 554 | 27.3 | 1,828 B | 3.0 ms |
| 20 | 147 | 104.9 | 6,856 B | 10.8 ms |
| 20 + `lz4` | 147 | 104.9 | 1,698 B | 10.7 ms |

`linger.ms=0` sends roughly **one record per request**; adding 5 ms cuts requests 26 times for about 3 ms per record. That is why Kafka 4.0 changed the default from 0 to 5 (KIP-1030).

Writing flat out, batches fill on their own and the codec decides: zstd and gzip shrink JSON to about a tenth, lz4 and snappy to about a fifth.

:::tradeoff[Choosing a producer compression codec]{level=senior}
| Codec | When |
| --- | --- |
| **lz4** | Latency matters: fastest, moderate ratio |
| **zstd** | Big topics (logs, CDC, analytics): near-gzip ratio, much faster |
| **snappy**, **gzip** | Older systems; gzip costs the most CPU |

Keep `compression.type=producer` on the topic (the default), or the broker recompresses and loses zero-copy.
:::

::::deep[The flat-out 200,000-record table and codecs]
| Codec | Compression rate (`compression-rate-avg`) | Records per request |
| --- | --- | --- |
| none | 1.00 | 240 |
| lz4 | 0.21 | 264 |
| snappy | 0.19 | 725 |
| zstd | 0.09 | 840 |
| gzip | 0.10 | 1,342 |

`batch.size` applies to the **compressed** (estimated) data, so a stronger codec packs more records into a 16 KB batch. On repetitive JSON, zstd and gzip shrink data to about a tenth; lz4 and snappy to about a fifth. snappy is similar to lz4; gzip has a good ratio but little reason to pick it once zstd exists. A topic codec that differs from the producer's makes the broker decompress and recompress, costing CPU. Setup: a single KRaft broker, Java client 4.1.1, JDK 21; each record is an order JSON.
::::

::::deep[Why the flat-out table isn't for comparing latency, and how to measure yourself]
"Time to ack" in the flat-out run depends on queueing in the accumulator, not on the codec: 200,000 records are `send()`-ed almost at once, and the last one waits behind hundreds of batches. I only use that table for compression rate and records per request. To compare latency, send at a fixed rate (like the 5,000 msg/s table) and measure percentiles (p99), not averages.

The built-in tool: `kafka-producer-perf-test.sh --topic t --num-records 1000000 --record-size 200 --throughput 5000 --producer-props linger.ms=5 compression.type=lz4` prints throughput and p50/p95/p99 latency. Use your real payload (`--payload-file`), because random data barely compresses and makes every codec look the same.

Every number in this post comes from one broker on a laptop over loopback. On a real cluster with 1–2 ms RTT between machines, batching helps even more, because each saved request is a saved network round trip.
::::

## 3. The partitioner: how a partition is chosen

**Key idea:** partition set on the record → hash of the key (murmur2) → no key, stick to one partition for about a batch; since Kafka 3.3 it also avoids slow brokers.

For the keyed path see the post on [why Kafka is fast](/en/posts/kafka-vi-sao-nhanh-va-ben). Keyless: round-robin (before 2.4) → sticky (2.4) → uniform sticky (3.3).

Measured with 30,000 keyless records into 3 partitions: `[11,666, 8,969, 9,365]`, 316 consecutive records per switch on average. Even **over time**, not per record.

:::pitfall[`DefaultPartitioner` and `UniformStickyPartitioner` are deprecated]{level=mid}
Since Kafka 3.3, setting `partitioner.class=...DefaultPartitioner` or `UniformStickyPartitioner` turns off slow-broker avoidance. **Don't set** `partitioner.class`; to spread keyed records like keyless ones, use `partitioner.ignore.keys=true`.
:::

::::deep[Three generations of the keyless partitioner]
| Era | Choice without a key | Effect |
| --- | --- | --- |
| Before 2.4 | Round-robin per record | A small batch per partition, many requests, higher latency |
| 2.4 (KIP-480) | Sticky: stay on one partition until the batch is full, then pick another at random | Bigger batches, fewer requests |
| 3.3 (KIP-794) | Uniform sticky: switch after about `batch.size` bytes to that partition; favour brokers with short queues | More even spread, avoids slow brokers |

The keyed path uses murmur2; changing the partition count moves keys. The test saw 94 partition switches. Write your own partitioner only for a real business rule (for example, isolating a big tenant on its own partition).
::::

::::deep[Adaptive partitioning and a custom partitioner for hot keys]
Uniform sticky tracks each broker's queue length and picks the next partition **weighted toward less busy brokers** (`partitioner.adaptive.partitioning.enable=true`, the default). Set `partitioner.availability.timeout.ms > 0` and partitions whose broker hasn't accepted a batch within that time are skipped temporarily. This only applies to **keyless** records; keyed records must always go to their own partition.

A hot key (one key carrying most of the traffic, like a big merchant) overloads one partition. Two common fixes:

- Salt the key: `merchantId + "#" + (orderId % 4)` spreads one key over 4 partitions. You lose ordering across that merchant's orders; only do it when the business allows.
- A custom partitioner: reserve a few partitions for big tenants and hash the rest as usual.

```java
public class TenantPartitioner implements Partitioner {
  private static final Set<String> BIG = Set.of("merchant-42");
  public int partition(String topic, Object key, byte[] keyBytes, Object value, byte[] valueBytes, Cluster cluster) {
    int n = cluster.partitionCountForTopic(topic);
    String k = (String) key;
    if (BIG.contains(k)) return n - 1;                       // dedicated partition for the big tenant
    return Utils.toPositive(Utils.murmur2(keyBytes)) % (n - 1); // everyone else
  }
  public void close() {}
  public void configure(Map<String, ?> configs) {}
}
```
I haven't run this code; it shows the shape of the kafka-clients `Partitioner` interface.
::::

## 4. Retries: which errors, and for how long

**Key idea:** transient errors are retried within `delivery.timeout.ms`; the rest go straight to the callback.

| Kind | Examples | What the producer does |
| --- | --- | --- |
| Retriable | `NOT_LEADER_OR_FOLLOWER`, `LEADER_NOT_AVAILABLE`, `NOT_ENOUGH_REPLICAS`, network timeouts | Retries after `retry.backoff.ms` (100 ms, growing up to `retry.backoff.max.ms` 1 s) |
| Non-retriable | `RecordTooLargeException`, `InvalidTopicException`, `TopicAuthorizationException`, `SerializationException` | Fails immediately, the application must handle it |

Don't set `retries=30`: it has defaulted to `Integer.MAX_VALUE` since Kafka 2.1. Ask "how long a leader outage do we tolerate?" and set `delivery.timeout.ms`.

:::pitfall[The "expired" error comes from `delivery.timeout.ms`, not `retries`]{level=senior}
`TimeoutException: Expiring N record(s) ... has passed since batch creation` means the record waited longer than `delivery.timeout.ms`, even if never retried; raising `retries` does nothing. To ride out longer outages raise it (plus `buffer.memory`); to fail fast, lower it.
:::

## 5. Transactions from the inside

**Key idea:** writes to several partitions (and an offset commit) **succeed or abort together**; for **when** to use them see [dual writes, exactly-once and ordering](/en/posts/kafka-dual-write-exactly-once-va-thu-tu).

```mermaid
sequenceDiagram
  participant P as Producer
  participant TC as Transaction coordinator
  participant B as Partition leaders
  P->>TC: InitProducerId(transactional.id)
  TC-->>P: PID + new epoch (old instance fenced)
  P->>TC: AddPartitionsToTxn(orders-0, payments-1)
  P->>B: Produce batch (PID, epoch, sequence)
  P->>TC: EndTxn(COMMIT)
  TC->>TC: write PREPARE_COMMIT to __transaction_state
  TC->>B: WriteTxnMarkers(COMMIT)
  TC->>TC: write COMPLETE_COMMIT
```

| Part | Role |
| --- | --- |
| **Coordinator** | The broker leading partition `hash(transactional.id) % 50` of `__transaction_state`; survives broker failures |
| **Control marker** | A COMMIT or ABORT record written to every participating partition; takes an offset, applications never see it |
| **LSO** (last stable offset) | First offset of an open transaction; `read_committed` stops here, `read_uncommitted` (the default) reads to the high watermark |

Lab on `pl-tx` partition 0: commit A1, A2; abort B1, B2; commit C1; open D1 and leave it.

| Consumer | Reads | Stops at |
| --- | --- | --- |
| `read_uncommitted` | 0:A1, 1:A2, 3:B1, 4:B2, 6:C1, 8:D1 | 9 |
| `read_committed` | 0:A1, 1:A2, 6:C1 | **8** (LSO, stuck before D1) |
| `read_committed` after a new instance calls `initTransactions()` | 0:A1, 1:A2, 6:C1 | 10 (D1 aborted) |

Offsets 2, 5, 7 and 9 are control markers, hence the offset "gaps". The new instance's `initTransactions()` aborted D1; the old instance's next send got `InvalidProducerEpochException`: it was **fenced**.

:::pitfall[A long-open transaction freezes `read_committed` consumers]{level=senior}
The LSO sticks at the open transaction, so `read_committed` consumers stop **even for other producers' records** committed later; lag grows with no error.

Fix: `transaction.timeout.ms` (default 60 s), keep transactions under 1 s, watch `LastStableOffsetLag`, clean up with `kafka-transactions.sh find-hanging` / `abort`.
:::

:::tradeoff[A stable `transactional.id` or a random one]{level=senior}
- **Stable per role** (`payment-relay-0`, a StatefulSet pod): fences the zombie and finishes its half-done transaction.
- **Random**: no name clashes when scaling, but no fencing; half-done transactions wait for the timeout.
:::

:::til[Kafka 4.0 bumps the epoch after every transaction (KIP-890)]{level=senior}
A "stray" batch (slow retry) of an old transaction used to land in the next one. Since Kafka 4.0 the epoch is bumped after **every** transaction, so stray batches are rejected with `InvalidProducerEpochException`.
:::

::::deep[Transaction details: coordinator, fencing, KIP-447]
- The coordinator stores each transaction as a state machine in `__transaction_state`.
- `read_uncommitted` consumers see aborted records too.
- The lab ran on Kafka 4.3.2. A new instance with the same `transactional.id` took 216 ms in `initTransactions()` and aborted the old instance's open transaction.
- Hung transactions usually come from a producer stuck mid-transaction (long GC, waiting on the DB) or one that died with nobody reusing its `transactional.id`. Keep transactions to a few hundred ms up to 1 s.
- Finishing the old instance's half-done transaction is the main point of a stable `transactional.id`; with a random one per startup, a dead instance's open transaction must wait for the timeout.
- Since Kafka 2.5 (KIP-447), fencing in consume-transform-produce relies on the **consumer group metadata** sent with `sendOffsetsToTransaction`, so you no longer need one `transactional.id` per input partition. Spring Kafka uses `transactionIdPrefix` plus a suffix per producer.
- KIP-890 (Kafka 4.0): stray batches used to cause hung transactions or mixed data; the broker now also checks whether the partition is already part of the transaction.
::::

::::deep[Plain Java lab code and the Spring Kafka equivalent]
The core of the lab (full code in `StickyTxLab.java`):

```java
Properties p = new Properties();
p.put("bootstrap.servers", "localhost:39092");
p.put("key.serializer", StringSerializer.class.getName());
p.put("value.serializer", StringSerializer.class.getName());
p.put("transactional.id", "lab-tx-1");          // turns on idempotence, acks=all

var prod = new KafkaProducer<String, String>(p);
prod.initTransactions();                        // get PID + epoch, fence the old instance
prod.beginTransaction();
prod.send(new ProducerRecord<>("pl-tx", 0, "k", "A1"));
prod.send(new ProducerRecord<>("pl-tx", 0, "k", "A2"));
prod.commitTransaction();

prod.beginTransaction();
prod.send(new ProducerRecord<>("pl-tx", 0, "k", "B1-aborted"));
prod.flush();
prod.abortTransaction();
```

Error handling per the `KafkaProducer` docs: `ProducerFencedException`, `OutOfOrderSequenceException` and `AuthorizationException` are **fatal**, so `close()` the producer. For other `KafkaException`s, `abortTransaction()` and retry the whole transaction.

Spring Boot 3 (not run for this post):

```yaml
spring:
  kafka:
    producer:
      transaction-id-prefix: payment-tx-   # enables transactions on KafkaTemplate
    consumer:
      isolation-level: read_committed
      enable-auto-commit: false
```

```java
@Transactional("kafkaTransactionManager")   // or kafkaTemplate.executeInTransaction(t -> ...)
public void publish(OrderPaid e) {
  kafkaTemplate.send("orders", e.orderId(), e);
  kafkaTemplate.send("ledger", e.accountId(), toLedger(e));
}
```

With `transaction-id-prefix`, Spring Boot creates a `KafkaTransactionManager`; a listener container using it sends the offset of the record being processed into the same transaction (consume-transform-produce). Note: JPA's `@Transactional` and Kafka's are **two different transactions**; nesting them doesn't make the DB and Kafka atomic (see the dual-write post above).
::::

## Exercises

### Exercise 1: `send()` takes down the API

An order service calls `kafkaTemplate.send()` in a controller. During 2 minutes of Kafka maintenance, every order API times out, including endpoints that don't use Kafka. Explain why and propose configuration and design changes.

::::deep[Solution to Exercise 1]
**Why:** `send()` blocks when it can't get metadata or when `buffer.memory` is full, for up to `max.block.ms` = 60 s. Tomcat's threads (200 by default) get stuck in `send()`; once they're gone, every endpoint waits, related or not.

**Short-term fixes:**
- `max.block.ms=1000` for producers serving synchronous requests. On timeout return 503 with `Retry-After` instead of holding a thread.
- `delivery.timeout.ms` sized to the SLA (say 30 s) and a callback that records failures in metrics.
- A bulkhead: limit concurrent requests into the order flow (semaphore or a dedicated pool) so other flows survive.

**Proper fix:** a transactional outbox. The controller writes the order and an outbox row in one DB transaction; a relay pushes to Kafka later. During Kafka maintenance the outbox backs up and the API keeps working. It also removes the dual write.
::::

### Exercise 2: Reading offsets with gaps

A partition is written only by transactional producers. A `read_committed` consumer sees offsets 0, 1, 3, 4, 8. Explain the missing offsets, and why `endOffset - committedOffset` (lag computed the usual way) never reaches 0 even after the consumer has read everything.

::::deep[Solution to Exercise 2]
- Offsets 2, 5, 6, 7 aren't committed application records. One consistent reading: 0, 1 belong to T1, **2** = T1's COMMIT marker; 3, 4 belong to T2, **5** = T2's COMMIT marker; **6** is a record of aborted T3, **7** = T3's ABORT marker; 8 belongs to T4. The numbers alone can't prove it; `kafka-dump-log.sh --print-data-log` prints `isControl: true` and the marker type.
- Lag doesn't reach 0: there is always a marker after the last record. Having read everything, the position is the offset after the marker, but a consumer sometimes commits the offset right after the last record (before the marker), so lag shows 1. And if a transaction is still open, a `read_committed` consumer only reaches the LSO, so lag measured against the high watermark stays above 0.
- Conclusion: on transactional topics, lag alerts must tolerate a small offset (1–2) and should also track `LastStableOffsetLag`; never write business logic that assumes "contiguous offsets".
::::

### Exercise 3: Choosing `linger.ms`

Two producers: (a) access logs at 50,000 records/s that nobody reads right away; (b) money-transfer commands at 200 records/s with an end-to-end p99 SLA of 50 ms. Pick `linger.ms`, `batch.size` and a codec, and explain.

::::deep[Solution to Exercise 3]
- **(a) Access logs:** `linger.ms=20–50`, `batch.size=64–256 KB`, `compression.type=zstd`, `acks=1` or `all` depending on how much loss you accept. At 50,000 records/s batches fill on their own, so linger costs little latency; zstd cuts bandwidth and disk 5–10 times.
- **(b) Transfers:** 200 records/s is low load: with `linger.ms=5` a batch holds about 1 record per partition, so linger mostly adds 5 ms without batching anything. Keep `linger.ms` at 0–5 (the default 5 still fits a 50 ms SLA), default `batch.size`, `lz4` or no compression (small records, little gain), `acks=all`, idempotence on, key = `accountId`. Measure the real p99 before tuning.
::::

## Remember

- [ ] Draw `send()` → serializer → partitioner → accumulator → sender thread and point to the two places `send()` blocks.
- [ ] `linger.ms` only helps under low load: 14,333 → 554 requests.
- [ ] Keyless since Kafka 3.3: uniform sticky; don't set an old `partitioner.class`.
- [ ] Bound retries with `delivery.timeout.ms`, not `retries`.
- [ ] Walk through InitProducerId, AddPartitions, EndTxn and markers of a transaction.
- [ ] An open transaction pins the LSO and freezes `read_committed` consumers.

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
