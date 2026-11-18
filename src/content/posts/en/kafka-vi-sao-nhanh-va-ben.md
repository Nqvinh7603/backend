---
title: "Why Kafka is fast and durable: the log, zero-copy, batching and replication"
description: "Kafka isn't 'fast' in the low-latency sense; it's built for throughput: an append-only log with sequential I/O, zero-copy, writes to the page cache without fsync, cheap consumers thanks to offsets, client-side batching and compression, partitions and consumer groups. Then durability: replication, ISR, the high watermark, acks, min.insync.replicas and unclean leader election."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [kafka, zero-copy, replication, in-sync-replicas, partitioning, consumer-group]
---

> **Kafka and message brokers** series: [1. Message brokers: four problems with request-response and how to choose a broker](/en/posts/message-broker-va-cach-chon) · **2. Why Kafka is fast and durable: the log, zero-copy, batching and replication** · [3. Tuning Kafka for your goal: throughput, latency, durability, availability](/en/posts/cau-hinh-kafka-theo-muc-tieu) · [4. Case study: a synchronous fraud check over Kafka and Redis — good idea or not?](/en/posts/kafka-request-reply-case-study) · [5. CCDAK review: 40 Kafka questions worth remembering](/en/posts/on-thi-ccdak)

"Kafka is fast" is something you hear a lot, and it's easy to misread. Kafka isn't the lowest-latency broker; it's designed for **very high throughput** (hundreds of MB/s per broker) while keeping durability, per-partition ordering and at-least-once delivery. This post explains the design decisions behind that, on the broker side and the client side, and then fills in the part the slides left empty: **why Kafka is durable** — replication, ISR, `acks` and `min.insync.replicas`.

Read first: [post 1 on message brokers](/en/posts/message-broker-va-cach-chon). The experiments here ran on a 3-broker KRaft cluster (Confluent Platform 7.5, i.e. Kafka 3.5) with the Java client `kafka-clients` 4.1.

## 1. Kafka in one picture

- A **topic** is a named stream of events, split into **partitions**.
- Each partition is an **append-only log**: new records always go at the end, and each gets an increasing **offset**. Records are never modified and aren't deleted when read; they're only cleaned up by retention (time, size) or compaction.
- Partitions are **replicated** across **brokers**: one copy is the **leader** (takes writes and serves reads), the others are **followers** (they fetch from the leader).
- The **producer** decides which partition a record goes to; **consumers** in the same **consumer group** share the partitions and track their own offsets.
- Cluster metadata (topics, partitions, leaders, ISR) is managed by a **controller quorum** running Raft (**KRaft**). Kafka 4.0 removed ZooKeeper entirely.

```mermaid
flowchart LR
  subgraph T["Topic payments, 3 partitions, replication factor 3"]
    P0["P0: leader B1, followers B2 B3"]
    P1["P1: leader B2, followers B3 B1"]
    P2["P2: leader B3, followers B1 B2"]
  end
  Prod[Producer] -->|key hash| P0
  Prod --> P1
  Prod --> P2
  P0 --> C1[Consumer 1, group G]
  P1 --> C1
  P2 --> C2[Consumer 2, group G]
```

## 2. A correction: Kafka optimises throughput, not latency

The slides call out a common misconception: Kafka isn't "fast" in the sense that each message flies through. It **trades a little latency for throughput**: it groups records into batches, waits a few ms for fuller batches and compresses whole batches. Typical end-to-end latency is a few ms to a few tens of ms — fine for most systems — but if you need sub-millisecond p99 per message, Kafka isn't the natural choice.

The design decisions fall into three groups: broker side, client side, and parallelism through partitions.

## 3. Broker side

### 3.1. Sequential I/O on an append-only log

"Disks are slow" is only true for **random access**. Sequential access is much faster: the slides say 3–4×; the real ratio depends on the device — on HDDs it can be hundreds of times (no head seeks), on SSDs less but still significant — and the OS is very good at optimising sequential reads and writes (read-ahead, write coalescing).

Kafka exploits that: each partition is a directory of **segments**. Only the active segment is appended to; when it's big enough (`segment.bytes`, 1 GB by default) or old enough, it's rolled and a new one starts. Each segment has three files (as seen inside the lab container):

```text
/var/lib/kafka/data/payments-3/
  00000000000000000000.log        # record data, append-only
  00000000000000000000.index      # offset -> byte position (sparse index)
  00000000000000000000.timeindex  # timestamp -> offset
```

A write is an append to the end of `.log`. A read looks up the byte position in `.index` (a sparse index, binary-searched) and then reads sequentially. Retention deletes whole old segment files, not individual records. No B-tree, no in-place updates.

### 3.2. Zero-copy

Sending a file over the network the usual way costs four copies and four context switches: disk → page cache (kernel) → application buffer (user space) → socket buffer (kernel) → NIC. Kafka uses `sendfile` (in Java, `FileChannel.transferTo`): data goes straight from the page cache to the NIC without passing through user space.

```mermaid
flowchart LR
  subgraph Usual
    D1[Disk] --> K1[Page cache] --> U1[App buffer] --> S1[Socket buffer] --> N1[NIC]
  end
  subgraph Zero-copy
    D2[Disk] --> K2[Page cache] --> N2[NIC]
  end
```

This only works because Kafka stores batches on disk in **exactly the format** it sends over the wire: the broker doesn't have to decode or rebuild records to serve consumers.

:::pitfall[Zero-copy is disabled with TLS or when the broker has to recompress]{level=senior}
`sendfile` only moves bytes untouched from the page cache to the socket. When client connections use TLS, the broker must encrypt the data inside the JVM, so it has to pass through user space and zero-copy no longer applies. The same happens when the broker must decompress and recompress: the topic's `compression.type` differs from the producer's codec (say the producer sends lz4 and the topic forces zstd), or messages must be converted for old clients. Consequences: broker CPU rises noticeably with TLS, which you must budget for; and keep the topic at `compression.type=producer` so the broker stores batches as they arrive.
:::

:::til[Java has zero-copy built in via `FileChannel.transferTo`]{level=mid}
On Linux the JDK implements `FileChannel.transferTo(position, count, socketChannel)` with the `sendfile` syscall, so an ordinary Java application can send a file without copying it through the heap. Kafka uses exactly this API to serve fetch requests on unencrypted connections. It's also why Kafka wants a large **page cache** (RAM outside the JVM heap), while the broker heap itself usually needs only about 6 GB.
:::

### 3.3. Writing to the page cache, without fsync

This is the most surprising decision: **the broker acknowledges once the record is in the OS page cache, without calling `fsync`**. The OS flushes to disk later. `log.flush.interval.messages` and `log.flush.interval.ms` default to "never flush explicitly".

```mermaid
sequenceDiagram
  participant P as Producer
  participant B as Broker (leader)
  participant OS as Page cache
  participant D as Disk
  P->>B: produce batch
  B->>OS: write() into page cache
  B-->>P: ACK
  OS--)D: flush later (by the OS)
```

With a single broker this is **unsafe**: lose power before the OS flushes and you lose acknowledged data. Kafka gets durability another way: **replication**. A record only counts as committed once it's in the memory of **several brokers**; the odds of three machines in three racks losing power at once are far lower than for one. Section 6 goes into detail.

:::pitfall[Setting `log.flush.interval.messages=1` "for durability" is usually the wrong lever]{level=senior}
Forcing an fsync after every message makes I/O synchronous and throughput collapses, and it still doesn't protect you if the broker's disk dies. Kafka's durability is designed to come from replication: `replication.factor=3`, `min.insync.replicas=2`, producers with `acks=all`, and replicas spread across racks/AZs (`broker.rack`). Only consider explicit flushing with a single broker or when compliance requires data on disk before the ack — and measure throughput before and after.
:::

### 3.4. Cheap consumers: keep messages, store only offsets

Traditional queues delete messages once consumers ack them. Reading walks sequentially from the head of the queue, but deleting (and marking individual messages) makes the I/O jump around — random I/O — and the broker has to track per-message state.

Kafka doesn't delete on read. Each consumer group stores **one number per partition**: the next offset to read, written to the internal topic `__consumer_offsets` (itself a compacted Kafka topic). As a result:

- An extra consumer group costs the broker almost nothing; ten groups reading the same topic are still sequential reads, usually served from the page cache.
- Consumers can **rewind** (`seek`, or `kafka-consumer-groups --reset-offsets`) to reprocess.
- A slow consumer doesn't slow the broker down: the data stays until retention removes it.

## 4. Client side

### 4.1. Batching

Another misconception: the disk is Kafka's bottleneck. Usually it's the **network** and the number of requests. Sending 10,000 records one request each means 10,000 round trips; in batches of 500 it's 20 requests, with headers and protocol overhead amortised.

The producer groups records per partition into batches (`batch.size`, 16 KB by default) and waits up to `linger.ms` for them to fill. Kafka 4.0 changed the `linger.ms` default from 0 to 5 ms (KIP-1030) because waiting a few ms gives better throughput at almost no latency cost. Consumers fetch in batches too (`fetch.min.bytes`, `max.poll.records`).

:::tradeoff[A larger `linger.ms`: more throughput, more latency]{level=senior}
- `linger.ms=0`: send as soon as the I/O thread is free; lowest latency, but small batches, many requests, more CPU and network per record.
- `linger.ms` of 5–20 ms: fuller batches, better compression (whole-batch), fewer requests, noticeably higher throughput; each record waits at most a few ms more.
- A batch that reaches `batch.size` is sent immediately without waiting for `linger.ms`, so under heavy load linger costs almost no latency; it only matters when traffic is light.
- Choose by goal: throughput-first ingestion uses a larger linger and a 32–64 KB `batch.size`; interactive flows that care about latency use a small linger. Post 3 has a table of values per goal.
:::

### 4.2. Batch compression

Compressing small records one by one compresses badly; compressing a **whole batch** of structurally similar JSON records compresses very well (often 3–10×). Batches are compressed at the producer, stored compressed on the broker and decompressed at the consumer. You win three times: less network bandwidth, less disk space, less disk I/O. Codecs: `lz4` balances speed and ratio, `zstd` gives the best ratio (more CPU), plus `snappy` and `gzip` (slow, rarely used).

### 4.3. Smart clients, simple brokers

Kafka pushes most of the work to the client: batching, compression, **hashing keys to pick partitions**, checksums, fetching metadata to know which broker leads each partition and sending straight there, retries. The broker mostly appends and serves sequential reads, so one broker can serve a lot of clients.

How the Java producer picks a partition:

- Records **with a key**: `partition = toPositive(murmur2(keyBytes)) % numPartitions`. The same key always lands in the same partition, so one account's events stay in order.
- Records **without a key**: "sticky partitioning" (KIP-480, refined into uniform sticky by KIP-794 in Kafka 3.3) sticks to one partition until the batch is full and then moves on, giving bigger batches than spraying records round-robin.

I reimplemented murmur2 and compared it with the partitions the broker actually returned for 6 keys on a 6-partition topic: all 6 matched, and resending the same key always hit the same partition. The key `acc-1` lands in partition 3 with 6 partitions, but recomputing with 8 partitions gives 5.

:::pitfall[Adding partitions moves keys and breaks per-key ordering]{level=senior}
Because the partition is `hash(key) % partition count`, going from 6 to 8 partitions moves most keys to a different partition (in the experiment, `acc-1` went from partition 3 to 5). Old `acc-1` records stay in partition 3 and new ones go to partition 5; a consumer may process the new ones before finishing the old ones, and key-based state stores (Kafka Streams) drift. Kafka also won't let you reduce the partition count. So provision partitions for the next 1–2 years up front; if you must grow, do it when traffic is quiet and let consumers drain the old records, or create a new topic and migrate.
:::

## 5. Parallelism: partitions and consumer groups

The partition is Kafka's unit of parallelism:

- **Throughput**: producers write to many partitions at once, each on a different broker, so write load is spread across the cluster.
- **Horizontal scaling**: add brokers and move some partitions over.
- **Availability and durability**: each partition has replicas on several brokers.

On the read side, consumers sharing a `group.id` split the partitions: **each partition is assigned to exactly one consumer in the group** at a time, and one consumer can own several partitions. The slides' example: producer 1 writes to P0–P2, producer 2 to P3–P4; group G has three consumers: consumer 1 gets P0 and P1, consumer 2 gets P2 and P3, consumer 3 gets P4.

```mermaid
flowchart LR
  Pr1[Producer 1] --> P0 & P1 & P2
  Pr2[Producer 2] --> P3 & P4
  subgraph G[Consumer group G]
    C1[Consumer 1]
    C2[Consumer 2]
    C3[Consumer 3]
  end
  P0 --> C1
  P1 --> C1
  P2 --> C2
  P3 --> C2
  P4 --> C3
```

When a consumer joins, leaves or dies (no heartbeat within `session.timeout.ms`, or no `poll` within `max.poll.interval.ms`), the group **rebalances** to redistribute partitions. Things to remember:

- The maximum number of useful consumers equals the partition count; a sixth consumer in a group reading a 5-partition topic sits idle.
- **Ordering is only guaranteed within a partition.** There's no global order across partitions. If one account's events must be ordered, use the account id as the key.

:::tradeoff[More partitions: more throughput and parallelism, at a price]{level=senior}
- **Gain**: more parallel consumers, more even write distribution. Rough formula: partitions ≥ max(target throughput / per-partition producer throughput, target throughput / per-consumer throughput). For 1 GB/s with consumers at 50 MB/s each you need at least 20 partitions.
- **Price**: each partition means open segment and index files on the broker; more partitions mean more replication work and slower commits when many partitions sit between one pair of brokers; the producer keeps a batch per partition, so more memory and smaller batches; rebalances and leader elections after a broker failure take longer.
- **You can't shrink**, and growing breaks per-key ordering. Size for future load — typically a few dozen partitions for an important topic, not thousands.
:::

## 6. Why Kafka is durable: replication, ISR, acks

The slides' outline promises a "Why is Kafka reliable?" section, but the deck stops after parallelism. What follows fills it in from the Kafka documentation.

### 6.1. Leaders, followers and the ISR

Each partition has `replication.factor` copies (usually 3). Producers write only to the **leader**; **followers** keep sending fetch requests to the leader for new records, exactly like a consumer. The leader maintains the **ISR (in-sync replicas)**: the replicas (leader included) that have caught up within `replica.lag.time.max.ms` (30 s by default). A follower that falls behind is dropped from the ISR, and rejoins once it catches up.

The **high watermark** is the highest offset that every replica in the ISR has. Consumers can only read up to the high watermark, so they never see a record that could disappear if the leader changes.

```mermaid
sequenceDiagram
  participant P as Producer (acks=all)
  participant L as Leader B1
  participant F1 as Follower B2
  participant F2 as Follower B3
  P->>L: produce offset 100
  L->>L: append to page cache
  F1->>L: fetch from 100
  F2->>L: fetch from 100
  L-->>F1: record 100
  L-->>F2: record 100
  F1->>L: fetch from 101 (confirms it has 100)
  F2->>L: fetch from 101
  L->>L: high watermark = 101
  L-->>P: ACK
```

### 6.2. `acks` and `min.insync.replicas`

The producer's `acks` decides when the leader acknowledges:

| `acks` | Leader acks when | Data is lost when |
| --- | --- | --- |
| `0` | Never waits (the producer doesn't expect a response) | Any network or broker failure |
| `1` | The leader has written it to its own log | The leader dies before followers copy it |
| `all` (`-1`) | Every replica **in the current ISR** has it | Only if every ISR replica is lost together |

There's a hole in `acks=all`: if the ISR shrinks to just the leader, "every replica in the ISR" is one machine and `acks=all` is suddenly no safer than `acks=1`. `min.insync.replicas` closes it: with `acks=all`, if the ISR is smaller than `min.insync.replicas` the leader **refuses the write** (`NotEnoughReplicasException`) rather than accepting it and risking loss.

Results from the 3-broker lab with broker 3 stopped:

| Topic | RF | `min.insync.replicas` | ISR left | `acks=all` | `acks=1` |
| --- | --- | --- | --- | --- | --- |
| `payments` | 3 | 2 | 2 | Write succeeds | Write succeeds |
| `strict` | 3 | 3 | 2 | **Fails** after `delivery.timeout.ms` | Write succeeds |

:::pitfall[`min.insync.replicas` only applies to `acks=all`]{level=senior}
In the experiment, topic `strict` had `min.insync.replicas=3` with only 2 replicas in the ISR, yet an `acks=1` producer still wrote successfully: the broker only checks the ISR size for `acks=all` requests. Setting `min.insync.replicas=2` on a topic while one service still uses `acks=1` gives that service no protection at all. Durability is a combination of three settings that must go together: `replication.factor=3`, `min.insync.replicas=2` on the topic/broker, and `acks=all` on **every** producer writing to that topic.
:::

:::pitfall[The application sees `TimeoutException`, not `NotEnoughReplicasException`]{level=senior}
`NotEnoughReplicasException` is retriable, so the Java producer keeps retrying until `delivery.timeout.ms` runs out (2 minutes by default). In the experiment the callback got `TimeoutException: Expiring 1 record(s) ... ms has passed since batch creation`, not the root cause. Dashboards then show "timeouts" and people blame the network. Watch broker-side metrics (`UnderMinIsrPartitionCount`, `UnderReplicatedPartitions`) and producer WARN logs to see the real error, and set `delivery.timeout.ms` from your SLA rather than leaving the default.
:::

:::tradeoff[RF=3 with `min.insync.replicas` of 2 or 3]{level=senior}
- `min.insync.replicas=2`: survives **one** broker failure and keeps accepting `acks=all` writes; every acknowledged record lives on at least 2 machines. This is the standard setting for important data.
- `min.insync.replicas=3`: every record is on all 3 machines, but a single broker failing or lagging (even during a rolling restart for an upgrade) stops the topic from accepting writes. The experiment above shows exactly that.
- `min.insync.replicas=1` with `acks=all`: writes always succeed while a leader exists, but an acknowledged record may live on only one machine.
- Rule of thumb: RF 3, min ISR 2 to be durable and survive one node; to survive two nodes and still write safely, RF 5, min ISR 3.
:::

### 6.3. Unclean leader election

When a leader dies, the controller picks a new leader **from the ISR**, so the new leader is guaranteed to have every committed record. If every ISR replica is dead and only an out-of-sync (lagging) replica remains, there are two options:

:::tradeoff[`unclean.leader.election.enable`: durability or availability]{level=senior}
- `false` (default): wait for an ISR replica to come back. No committed data is lost, but the partition **accepts no writes and serves no reads** in the meantime. Choose this for payments, ledgers, orders.
- `true`: promote the out-of-sync replica right away. The partition comes back quickly, but records that replica didn't have are **lost forever**, and consumers may see offsets go backwards. Choose this for logs, metrics, clickstream, where availability matters more than a few records.
- You can set it as a broker default and override it per topic.
:::

### 6.4. The idempotent producer: no duplicates, no reordering on retry

Producer retries cause two problems: the leader wrote the batch but the ack got lost on the network, so the producer resends it — a **duplicate**; and with several requests in flight (`max.in.flight.requests.per.connection` > 1), batch 1 fails and is retried after batch 2 succeeded — **reordering**.

`enable.idempotence=true` (the default since Kafka 3.0, together with `acks=all`) solves both: each producer gets a **producer id**, each batch carries a per-partition **sequence number**, and the broker drops batches whose sequence it has already seen and rejects batches that arrive out of order. Limits: `max.in.flight.requests.per.connection` ≤ 5, and it only deduplicates **within one producer session** (a restarted producer gets a new id; for cross-session dedupe use a `transactional.id`).

:::pitfall[Retries without idempotence reorder records]{level=senior}
With `enable.idempotence=false`, `retries` > 0 and `max.in.flight.requests.per.connection` > 1, batch A sent first can fail transiently, batch B sent later succeeds, then A is retried and lands **after** B in the log. For a "top-up" followed by a "withdrawal" on the same account, the consumer sees them in the wrong order. Don't disable idempotence (some old configs or frameworks that override `acks=1` silently disable it); if you must, set `max.in.flight.requests.per.connection=1`.
:::

A producer for payment events, keyed by account id to keep per-account order and handling the outcome in a callback (run against the lab: three records with the same key landed in partition 1, offsets 2, 3 and 4):

```java
var props = new Properties();
props.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, "localhost:19092,localhost:19093");
props.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class);
props.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, StringSerializer.class);
props.put(ProducerConfig.ACKS_CONFIG, "all");                 // wait for every in-sync replica
props.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true);    // retries never duplicate or reorder
props.put(ProducerConfig.LINGER_MS_CONFIG, 10);
props.put(ProducerConfig.BATCH_SIZE_CONFIG, 32_768);
props.put(ProducerConfig.COMPRESSION_TYPE_CONFIG, "lz4");
props.put(ProducerConfig.DELIVERY_TIMEOUT_MS_CONFIG, 60_000); // must be >= linger.ms + request.timeout.ms

try (var producer = new KafkaProducer<String, String>(props)) {
    var record = new ProducerRecord<>("payments", "acc-42", "{\"type\":\"TOPUP\",\"amount\":200000}");
    producer.send(record, (meta, ex) -> {        // runs on the producer's I/O thread; keep it light
        if (ex != null) log.error("publish failed", ex);   // alert, or let the outbox retry
        else log.info("partition={} offset={}", meta.partition(), meta.offset());
    });
}
```

`send` is asynchronous: it only puts the record in a buffer and returns a `Future<RecordMetadata>`. Wrapping `send` in `try/catch` won't catch broker errors; they only arrive through the callback or `future.get()`.

## Exercises

### Exercise 1: How many partitions?

Topic `clickstream` needs 600 MB/s at peak. One producer writes about 100 MB/s into a single partition, and one consumer processes 30 MB/s. Load is expected to double within 2 years. Pick a partition count.

**Solution.** Today: max(600/100, 600/30) = max(6, 20) = 20 partitions, with consumers as the limit. With double the load in 2 years: 1,200/30 = 40. Since you can't shrink and growing breaks per-key ordering, go with about 40–48 partitions from the start (48 divides by 2, 3, 4, 6, 8 and 12, which makes balancing consumers easy). Start with about 20 consumers and scale towards 48 as needed.

### Exercise 2: Losing brokers

The topic has RF=3. For each setting: when **one** broker dies, can an `acks=all` producer still write? What about **two**? Can acknowledged records be lost?

| | `min.insync.replicas=1` | `min.insync.replicas=2` | `min.insync.replicas=3` |
| --- | --- | --- | --- |
| 1 broker down | | | |
| 2 brokers down | | | |

**Solution.**

| | `min.insync.replicas=1` | `min.insync.replicas=2` | `min.insync.replicas=3` |
| --- | --- | --- | --- |
| 1 broker down | Writes succeed | Writes succeed | **Writes fail** |
| 2 brokers down | Writes succeed, but records live on one machine | Writes fail | Writes fail |

A record acknowledged with `acks=all` lives on every replica in the ISR at that moment, so it's only lost if all of them are lost before flushing, or if unclean leader election is enabled. With min ISR 1 after two brokers die, losing the last machine loses data. (With KRaft controllers co-located on the same 3 nodes, losing 2 nodes also loses the controller quorum, so no new leader can be elected; production clusters should run dedicated controllers.)

### Exercise 3: Keeping per-account order

A wallet service publishes `TOPUP`, `PAYMENT` and `REFUND` events to a 12-partition topic `wallet-transactions`. The balance consumer sometimes sees a `REFUND` before the `PAYMENT` it refunds. Find likely causes and fixes.

**Solution.** Common causes: (1) the producer sets no key, so records spread over partitions handled in parallel by different consumers; (2) the key is `transaction_id` for `PAYMENT` but `refund_id` for `REFUND`, so they land in different partitions; (3) idempotence is disabled and retries happen with several in-flight requests; (4) the consumer processes records of one partition in parallel with a thread pool. Fix: use **the same key for every event that must stay ordered relative to the others** — here `account_id`, since per-account order is what the balance needs; keep `enable.idempotence=true`; a consumer that wants parallelism within a partition must parallelise by key, not by record.

## Interview questions

### Junior

:::interview[What are topics, partitions and offsets?]{level=junior}
A topic is a named stream of records. It's split into partitions, each an ordered append-only log. An offset is a record's increasing position within its partition. A consumer group stores its read offset per partition so it knows where to resume.
:::

:::interview[How does Kafka guarantee ordering?]{level=junior}
Only within a partition: records in one partition are read in the order they were written. There's no order across partitions. If one entity's events must be ordered, use the entity id as the key, because the same key always goes to the same partition.
:::

### Mid

:::interview[Why does Kafka achieve high throughput even though it writes to disk?]{level=mid}
The append-only log makes reads and writes sequential; writes go to the page cache without fsync; consumers are served with zero-copy `sendfile`; nothing is deleted on read, so there's no random I/O and only offsets are stored; clients batch and compress whole batches, so fewer requests and fewer bytes; clients pick partitions themselves and send straight to the leader; partitions allow parallelism across many brokers and consumers.
:::

:::interview[How do `acks=0`, `1` and `all` differ?]{level=mid}
`0`: the producer doesn't wait for a response; fastest, loses data on any failure. `1`: acked once the leader has written it; lost if the leader dies before followers copy it. `all`: waits for every replica in the ISR; only lost if every ISR replica is lost together, and paired with `min.insync.replicas=2` so the ISR can't shrink to one machine. Since Kafka 3.0 the default is `all`.
:::

:::interview[How do consumer groups work, and when do they rebalance?]{level=mid}
Consumers with the same `group.id` share a topic's partitions, each partition going to exactly one consumer in the group, so useful consumers top out at the partition count. A rebalance happens when a consumer joins or leaves, misses heartbeats for `session.timeout.ms` or doesn't `poll` within `max.poll.interval.ms`, or when the topic's partition count changes.
:::

:::interview[What goes wrong when you add partitions to a live topic?]{level=mid}
A key's partition is `murmur2(key) % partition count`, so adding partitions moves many keys: old and new records of the same key end up in different partitions, per-key ordering breaks and key-based state stores drift. You can't remove partitions. Over-provision from the start, or create a new topic and migrate.
:::

### Senior

:::interview[Kafka doesn't fsync before acking, so why is it called durable?]{level=senior}
Kafka moves durability from "on one machine's disk" to "in the memory of several machines": with `acks=all` a record is only acked once every ISR replica has it, and `min.insync.replicas=2` guarantees at least two machines. With replicas in different racks/AZs, the chance of all of them losing power before the OS flushes is very low. Forcing an fsync per message wrecks throughput for little extra protection.
:::

:::interview[What are the ISR and the high watermark?]{level=senior}
The ISR is the set of replicas that have caught up with the leader within `replica.lag.time.max.ms`; laggards are dropped and rejoin when they catch up. Leaders are only elected from the ISR (unless unclean election is enabled). The high watermark is the highest offset every ISR replica has; consumers only read up to it, so they never read a record that could vanish on a leader change.
:::

:::interview[What is unclean leader election and when would you enable it?]{level=senior}
It lets an out-of-sync replica become leader when every ISR replica is dead. The partition is available again immediately, but records that replica lacked are lost. It's off by default. Enable it for data you can afford to lose (logs, metrics) to favour availability; keep it off for payments and orders, where stopping beats losing data.
:::

:::interview[How does the idempotent producer work, and what are its limits?]{level=senior}
The broker assigns a producer id and the producer numbers each batch per partition; the broker drops batches with a sequence it has seen and rejects out-of-order ones, so retries neither duplicate nor reorder, with up to 5 in-flight requests per connection. It only covers one producer session and only inside Kafka: a restarted producer, or an application calling `send` twice for the same business action, still creates duplicates — you need a `transactional.id` or an idempotent consumer.
:::

## Useful phrases for interviews

- "Kafka isn't low-latency by design; it trades a few milliseconds of latency for throughput."
- "Each partition is an append-only log, so both reads and writes are sequential."
- "The broker acks from the page cache without fsync — durability comes from replication, not from the disk."
- "For payment topics I'd use replication factor three, `min.insync.replicas` two, and `acks=all` on every producer."
- "`min.insync.replicas` is ignored for `acks=1`, so it only protects producers that ask for it."
- "We key by account id so all events for an account land in one partition and stay ordered."
- "Adding partitions remaps keys, so we size the topic for two years of growth up front."
- "With TLS, zero-copy is off, so we budget extra broker CPU."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
