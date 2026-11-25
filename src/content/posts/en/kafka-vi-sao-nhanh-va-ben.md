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

> **Kafka and message brokers** series: [1. Message brokers: four problems with request-response and how to choose a broker](/en/posts/message-broker-va-cach-chon) · **2. Why Kafka is fast and durable: the log, zero-copy, batching and replication** · [3. Tuning Kafka for your goal: throughput, latency, durability, availability](/en/posts/cau-hinh-kafka-theo-muc-tieu)

"Kafka is fast" means **very high throughput** (hundreds of MB/s per broker), not the lowest latency. This post walks through the design decisions behind that number, then the part that often gets skipped: **why Kafka is durable**. Read [post 1 on message brokers](/en/posts/message-broker-va-cach-chon) first.

:::summary
- Kafka trades a few ms of latency for throughput: it batches, waits `linger.ms`, compresses whole batches.
- Brokers are fast thanks to an append-only log, zero-copy `sendfile`, page-cache writes without fsync, offsets only.
- The partition is the unit of parallelism; ordering holds **only within a partition**, same key same partition.
- Adding partitions moves keys (per-key ordering breaks), and you can't shrink back.
- Durability comes from replication: `replication.factor=3` + `min.insync.replicas=2` + `acks=all` on **every** producer.
- Trap #1: `acks=1` ignores `min.insync.replicas`; with too small an ISR the app only sees `TimeoutException`.

**Picture it:** an append-only notebook copied into three rooms; readers only remember their page, and if one room burns two copies remain.
:::

::::sheet
### Kafka in one picture
A topic splits into **partitions**; each partition is an **append-only log** replicated across brokers. "Fast" means high throughput, not the lowest latency.

- Every record has an **offset**; never edited, not deleted on read
- One replica is the leader, the others are followers
- A consumer group stores just one offset per partition
- Metadata is managed by KRaft; Kafka 4.0 dropped ZooKeeper

### Why the broker is fast
The broker does **as little as possible**: sequential appends, bytes straight to the network, no fsync, no delete on read.

| Technique | Why it's fast |
| --- | --- |
| Append-only log | Sequential I/O, no B-tree |
| Zero-copy `sendfile` | No copy through user space |
| Page cache, no fsync | ACK doesn't wait for disk |
| Offsets only | Extra consumer groups are nearly free |

### Zero-copy
Kafka stores batches on disk **in the exact wire format**, so data goes straight from page cache to the network card. TLS or broker-side recompression loses zero-copy.

```mermaid
flowchart TD
  D["Disk"] --> PC["Page cache"]
  PC -->|"normal path"| U["Application buffer"]
  U --> S["Socket buffer"]
  S --> N["Network card"]
  PC -->|"sendfile"| N
```

### The client side: batches, compression, keys
The bottleneck is usually **request count**, not disk. The producer batches records, compresses whole batches (JSON often 3–10x) and hashes the **key** to pick a partition.

```java
props.put("acks", "all");
props.put("enable.idempotence", "true");
props.put("linger.ms", "5");
props.put("compression.type", "lz4");
// same key → same partition → ordering kept
producer.send(new ProducerRecord<>(
    "payments", accountId, json), callback);
```

### Partitions and consumer groups
**The partition is the unit of parallelism.** Within a group each partition belongs to one consumer; order is guaranteed **only within a partition**.

```mermaid
flowchart TD
  P0["P0"] --> C1["Consumer 1"]
  P1["P1"] --> C1
  P2["P2"] --> C2["Consumer 2"]
  P3["P3"] --> C2
  P4["P4"] --> C3["Consumer 3"]
```

### Why Kafka is durable
Durability comes from **replication**, not fsync. A record is ACKed only once enough replicas in the **ISR** (replicas caught up with the leader) have it. The trio: RF 3, `min.insync.replicas=2`, `acks=all`.

| `acks` | Leader ACKs when | Data lost when |
| --- | --- | --- |
| `0` | Waits for nothing | Any failure |
| `1` | Leader has written it | Leader dies before followers copy |
| `all` | Every ISR replica has it | The whole ISR is lost |

### Remember
- Kafka trades a few ms of latency for throughput.
- Consumers read only up to the high watermark, never losable records.
- More partitions move keys to new partitions; you can't shrink.
- The idempotent producer blocks duplicates and reordering on retry.
### Interview points
- No fsync, so why durable? → Records sit in RAM on several brokers, different racks.
- How does Kafka order messages? → Only per partition; same key, same partition.
- What is unclean leader election? → Out-of-ISR replica becomes leader: fast recovery, lost data.
### Common mistakes
- `min.insync.replicas=2` while one service still uses `acks=1`: no protection.
- Missing ISR shows up only as `TimeoutException`, wrongly blamed on the network.
- Forcing `log.flush.interval.messages=1` "for durability": throughput collapses, disk failure still unsaved.
::::

::::lab
**Task:** Two plain Java programs with `kafka-clients` (Phase 3): measure producer throughput across `linger.ms`, `batch.size` and compression; kill the leader mid-send, count lost and duplicated messages.

**Write yourself:** `ProducerBench`, `DurabilityCheck` · **Agent may help with:** a 3-node KRaft compose (about 1 GB of RAM), the kill/pause script.

1. Start the 3-broker cluster; create topic `bench` with 3 partitions, RF 3, `min.insync.replicas=2`.
2. Send 200,000 JSON events with four settings; print records/s, `batch-size-avg`, `request-total`, compression ratio.
3. Create a 1-partition topic; send 300,000 numbered messages at 20,000/s, `docker kill` the leader after 4 seconds.
4. Read back from the start and count: acked but missing is lost, present twice is a duplicate.
5. Repeat, `docker pause` both followers for 3 seconds before the kill; compare `acks=1` with `acks=all` + idempotence.

### What you should see
```text
variant                         records/s     MB/s  batch avg  requests    ratio
linger=0 batch=16KB none            54895      9.5      16308      2281     1.00
linger=10 batch=64KB none          197032     34.0      65300       575     1.00
linger=10 batch=64KB lz4           242834     41.9      26814       339     0.24
linger=10 batch=64KB zstd          585043    101.0      23809       214     0.14
== acks=1, followers stalled 3s: 300000 messages at 20000/s, kill the leader after 4 s
in topic=239360  LOST(acked, missing)=60640  DUPLICATES=0  unacked-but-stored=0
== acks=all, followers stalled 3s: 300000 messages at 20000/s, kill the leader after 4 s
in topic=300000  LOST(acked, missing)=0  DUPLICATES=0  unacked-but-stored=0
```

### Break it
Killing only (step 3) lost nothing for either `acks`: followers on the same machine keep up too fast, so step 5 makes them fall behind. Keep `acks=all`, turn off `enable.idempotence`, then kill: 0 lost, 115 duplicates.

### Questions the agent asks you
- `acks=1` lost 60,640 messages and the producer reported no error: why?
- Why could a follower paused for 3 seconds still be elected leader?
- Another run gave 23,618 records/s for the first row: how do you measure so you can trust it?
::::

The experiments here ran on a 3-broker KRaft cluster (Confluent Platform 7.5, i.e. Kafka 3.5) with the Java client `kafka-clients` 4.1.

## 1. Kafka in one picture

**Key idea:** a topic splits into partitions; each partition is an append-only log copied to several brokers; consumers only remember an offset.

| Concept | What it is |
| --- | --- |
| **Partition** | An **append-only log** of one **topic**; every record has an increasing **offset** |
| **Replication** | The **leader** takes writes and serves reads; **followers** pull from the leader |
| **Producer** / **consumer group** | Producers pick the partition; consumers in a group split partitions and track their own offsets |
| **KRaft** | A **controller quorum** manages metadata with Raft; Kafka 4.0 dropped ZooKeeper entirely |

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

::::deep[Topics, offsets and how records get cleaned up]
- A topic is a named stream of events; the offset is an increasing sequence number within the partition. Each partition has copies on several **brokers**.
- Records are never modified and never deleted on read; they're only cleaned up by retention (time, size) or compaction (keep the latest record per key).
- The metadata the controller manages covers topics, partitions, leaders and the ISR.
::::

## 2. Kafka optimises for throughput, not latency

**Key idea:** Kafka **trades a little latency for throughput**; if you need sub-1 ms p99 per message, Kafka isn't the natural choice.

Typical end-to-end latency is a few ms to a few tens of ms, which is fine for most systems.

## 3. Broker side

**Key idea:** the broker does as little as possible: appends sequentially, sends bytes straight from the page cache to the network, skips fsync, never deletes on read.

### 3.1. Sequential I/O on an append-only log

"Disks are slow" is only true for **random access**. Kafka only appends and reads sequentially from an offset: no B-tree, no in-place updates.

::::deep[Segments, indexes and how fast sequential I/O is]
Sequential reads and writes are much faster, and the OS optimises them further (read-ahead, which reads the next chunk early, and coalescing many writes into one). A figure you often see is 3–4× faster; in practice HDDs can differ by hundreds of times (no head seeks), SSDs less but still significantly.

Each partition is a directory of **segments**. Only the active segment is appended to; when it's big enough (`segment.bytes`, 1 GB by default) or old enough, it's rolled and a new one starts. Each segment has three files (as seen inside the lab container):

```text
/var/lib/kafka/data/payments-3/
  00000000000000000000.log        # record data, append-only
  00000000000000000000.index      # offset -> byte position (sparse index)
  00000000000000000000.timeindex  # timestamp -> offset
```

- Write: append to the end of `.log`.
- Read: look up the byte position in `.index` (a sparse index, binary-searched), then read sequentially.
- Retention: delete whole old segment files, not individual records.
::::

### 3.2. Zero-copy

Kafka uses `sendfile` (in Java, `FileChannel.transferTo`): data goes straight from the page cache to the NIC, without copying through user space. That works because batches sit on disk in **exactly the format** sent over the wire.

```mermaid
flowchart LR
  subgraph Usual
    D1[Disk] --> K1[Page cache] --> U1[App buffer] --> S1[Socket buffer] --> N1[NIC]
  end
  subgraph Zero-copy
    D2[Disk] --> K2[Page cache] --> N2[NIC]
  end
```

:::pitfall[Zero-copy is disabled with TLS or when the broker has to recompress]{level=senior}
`sendfile` only moves bytes untouched. **TLS** connections (encryption in the JVM) or a broker that must **decompress and recompress** both lose zero-copy.

With TLS, budget extra broker CPU; keep the topic at `compression.type=producer`.
:::

::::deep[Zero-copy in detail, and why the broker wants a large page cache]
- The usual way costs four copies and four context switches: disk → page cache (kernel) → application buffer (user space) → socket buffer (kernel) → NIC. With zero-copy the broker doesn't decode or rebuild records.
- Recompression happens when the topic's `compression.type` differs from the producer's codec (say the producer sends lz4 and the topic forces zstd), or messages must be converted for old clients. Broker CPU rises noticeably with TLS.

:::til[Java has zero-copy built in via `FileChannel.transferTo`]{level=mid}
On Linux the JDK implements `FileChannel.transferTo(position, count, socketChannel)` with the `sendfile` syscall, so an ordinary Java application can send a file without copying it through the heap. Kafka uses exactly this API to serve fetch requests on unencrypted connections. It's also why Kafka wants a large **page cache** (RAM outside the JVM heap), while the broker heap itself usually needs only about 6 GB.
:::
::::

### 3.3. Writing to the page cache, without fsync

The broker **acks once the record is in the page cache, without calling `fsync`**; the OS flushes later. `log.flush.interval.messages` and `log.flush.interval.ms` default to never flushing explicitly.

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

With a single broker this is **unsafe**: lose power before the flush and you lose acknowledged data. Kafka gets durability from **replication** (section 6).

::::deep[Should you force fsync? And how the page cache behaves]
The page cache is RAM the OS uses to buffer files; `fsync` forces it to disk right now. A record only counts as committed once it's in the memory of **several brokers**; three machines in three racks losing power at once is far rarer.

:::pitfall[Setting `log.flush.interval.messages=1` "for durability" is usually the wrong lever]{level=senior}
An fsync after every message makes I/O synchronous and throughput collapses, yet it still doesn't save you if the broker's disk dies. Durability should come from replication: `replication.factor=3`, `min.insync.replicas=2`, producers with `acks=all`, replicas across racks/AZs (`broker.rack`). Only consider explicit flushing with a single broker, or when regulations require data on disk before the ack; measure throughput before and after.
:::

How the page cache works ("free" RAM isn't wasted; page cache is charged to the container, so a broker's `container_memory_usage_bytes` creeps up without a leak): see [Virtual memory, page cache and the JVM](/en/posts/bo-nho-ao-page-cache-va-jvm). The path a `write()` takes to disk, how far apart sequential and random I/O are, and what an fsync costs: see [I/O models: blocking, epoll and file descriptors](/en/posts/io-model-epoll-va-file-descriptor).
::::

### 3.4. Cheap consumers: keep messages, store only offsets

Kafka doesn't delete on read: each group stores only **the next offset per partition** in `__consumer_offsets`. So an extra group is almost free, consumers can **rewind**, and a slow consumer doesn't slow the broker.

::::deep[Why storing only offsets is cheap]
- Traditional queues delete messages once consumers ack them: the I/O jumps around (random I/O) and the broker tracks per-message state.
- `__consumer_offsets` is a compacted internal topic.
- Ten groups reading the same topic are still sequential reads, usually served from the page cache.
- Rewind with `seek`, or `kafka-consumer-groups --reset-offsets`, to reprocess.
- A slow consumer doesn't affect the broker because the data stays until retention removes it.
::::

## 4. Client side

**Key idea:** the bottleneck is usually the **network and the request count**, not the disk; clients batch, compress and pick partitions themselves.

### 4.1. Batching

10,000 records sent one by one are 10,000 round trips; in batches of 500 they're 20 requests. The producer groups records per partition (`batch.size`, 16 KB by default) and waits up to `linger.ms`; Kafka 4.0 changed the `linger.ms` default from 0 to 5 ms (KIP-1030).

:::tradeoff[A larger `linger.ms`: more throughput, more latency]{level=senior}
- `linger.ms=0`: lowest latency, small batches, many requests.
- `linger.ms` of 5–20 ms: fuller batches, better compression, noticeably higher throughput; each record waits a few ms more. A batch that reaches `batch.size` goes out at once, so under heavy load it costs almost no latency.
:::

::::deep[Consumer-side batching and values per goal]
- `linger.ms=0` sends as soon as the I/O thread is free, costing more CPU and network per record. Linger only matters when traffic is light; waiting a few ms gives better throughput at almost no latency cost.
- Throughput-first ingestion: larger linger, 32–64 KB `batch.size`. Interactive flows that care about latency: small linger. Post 3 has a table of values per goal.
- Consumers fetch in batches too (`fetch.min.bytes`, `max.poll.records`).
- Measured `linger.ms` and compression numbers on Kafka 4.3 are in [the producer internals post](/en/posts/kafka-producer-ben-trong).
::::

### 4.2. Batch compression

Compressing a **whole batch** of structurally similar JSON often gives 3–10×; batches are compressed at the producer, stored as-is on the broker, decompressed at the consumer. Common codecs: `lz4` (balanced) or `zstd` (best ratio, more CPU).

::::deep[Compression: where it pays and the other codecs]
- Compressing small records one by one compresses badly. You win three times: less network bandwidth, less disk space, less disk I/O.
- Besides `lz4` and `zstd` there's `snappy`, and `gzip` (slow, rarely used).
::::

### 4.3. Smart clients, simple brokers

The client batches, compresses, **hashes keys to pick partitions**, retries and sends straight to the leader; the broker just appends.

| Record | How the Java producer picks a partition |
| --- | --- |
| With a **key** | `partition = toPositive(murmur2(keyBytes)) % numPartitions`: same key, always the same partition |
| Without a key | Sticky partitioning (KIP-480, uniform sticky in KIP-794 since Kafka 3.3): stick to one partition until the batch is full |

::::deep[The murmur2 experiment, and what adding partitions does]
The client also computes checksums and fetches metadata to find each leader; the broker only appends and reads sequentially, so it can serve a lot of clients. Same key, same partition, so one account's events stay in order. Sticky partitioning gives bigger batches than spraying records round-robin.

I reimplemented murmur2 and compared it with the partitions the broker actually returned for 6 keys on a 6-partition topic: all 6 matched, and resending the same key always hit the same partition. The key `acc-1` lands in partition 3 with 6 partitions, but recomputing with 8 partitions gives 5.

:::pitfall[Adding partitions moves keys and breaks per-key ordering]{level=senior}
The partition is `hash(key) % partition count`, so going from 6 to 8 partitions moves most keys (in the experiment, `acc-1` went from 3 to 5). Old `acc-1` records stay in partition 3, new ones go to partition 5; a consumer may process the new ones before the old ones, and key-based state stores (Kafka Streams) drift. Kafka also won't let you reduce the partition count.

How to avoid it: provision partitions for the next 1–2 years. If you must grow, do it when traffic is quiet and let consumers drain the old records, or create a new topic and migrate.
:::
::::

## 5. Parallelism: partitions and consumer groups

**Key idea:** within a group (same `group.id`), each partition belongs to one consumer, so useful consumers top out at the partition count.

Partitions spread write load across brokers, allow horizontal scaling, and are the unit of replication.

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

A sixth consumer reading a 5-partition topic sits idle. If one account's events must stay ordered, use the account id as the key.

:::tradeoff[More partitions: more throughput and parallelism, at a price]{level=senior}
- **Gain**: partitions ≥ max(target throughput / per-partition producer throughput, target throughput / per-consumer throughput). For 1 GB/s with consumers at 50 MB/s each → at least 20 partitions.
- **Price**: more open files, slower replication, longer rebalances; and **you can't shrink**. Typically a few dozen partitions for an important topic ([partition count and lag](/en/posts/kafka-so-partition-lag-va-tac-vu-dai)).
:::

::::deep[Rebalances and the price of many partitions]
- A **rebalance** is the group redistributing partitions: when a consumer joins, leaves or dies (no heartbeat within `session.timeout.ms`, or no `poll` within `max.poll.interval.ms`).
- Leader elections after a broker failure take longer too.
- Each partition means open segment and index files on the broker. Followers replicate more, and commits slow down when many partitions sit between one pair of brokers.
- The producer keeps a batch per partition, so more memory and smaller batches.
- Growing breaks per-key ordering. Size for future load: a few dozen, not thousands. The linked post has the detailed sizing and how to move to a new topic when you need fewer.
- One consumer can own several partitions. There's no global order. In the diagram: consumer 1 gets P0 and P1, consumer 2 gets P2 and P3, consumer 3 gets P4.
::::

## 6. Why Kafka is durable: replication, ISR, acks

**Key idea:** a record is only acked once enough replicas have it; you need all three: `replication.factor=3`, `min.insync.replicas=2`, `acks=all`.

### 6.1. Leaders, followers and the ISR

Producers write only to the **leader**; **followers** pull new records with fetch requests, like a consumer.

| Concept | Meaning |
| --- | --- |
| **ISR** (in-sync replicas) | Replicas (leader included) caught up within `replica.lag.time.max.ms` (30 s by default); a laggard is dropped and rejoins once caught up |
| **High watermark** | The highest offset every ISR replica has; consumers only read up to it, so they never see a record that could disappear |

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

| `acks` | Leader acks when | Data is lost when |
| --- | --- | --- |
| `0` | Never waits | Any network or broker failure |
| `1` | The leader has written it to its own log | The leader dies before followers copy it |
| `all` (`-1`) | Every replica **in the current ISR** has it | Only if every ISR replica is lost together |

If the ISR shrinks to just the leader, `acks=all` is no safer than `acks=1`. `min.insync.replicas` closes that hole: below the threshold the leader **refuses the write** (`NotEnoughReplicasException`).

:::pitfall[`min.insync.replicas` only applies to `acks=all`]{level=senior}
The broker only checks the ISR size for `acks=all` requests. A service still on `acks=1` gets no protection: you need `acks=all` on **every** producer writing to the topic.
:::

::::deep[The under-ISR experiment and what the app actually sees]
Each partition has `replication.factor` copies (usually 3). Followers keep sending fetch requests to the leader.

The 3-broker lab with broker 3 stopped: topic `strict` (`min.insync.replicas=3`, 2 replicas in the ISR) still accepted writes from an `acks=1` producer.

| Topic | RF | `min.insync.replicas` | ISR left | `acks=all` | `acks=1` |
| --- | --- | --- | --- | --- | --- |
| `payments` | 3 | 2 | 2 | Write succeeds | Write succeeds |
| `strict` | 3 | 3 | 2 | **Fails** after `delivery.timeout.ms` | Write succeeds |

What follows is based on the Kafka documentation. While it waits for followers, an `acks=all` request sits in the broker's "purgatory", timed by a hierarchical timing wheel. With `acks=0` the producer doesn't expect a response. `min.insync.replicas` is set on the topic/broker.

:::pitfall[The application sees `TimeoutException`, not `NotEnoughReplicasException`]{level=senior}
`NotEnoughReplicasException` is retriable, so the Java producer keeps retrying until `delivery.timeout.ms` runs out (2 minutes by default). In the experiment the callback got `TimeoutException: Expiring 1 record(s) ... ms has passed since batch creation`, not the root cause, so dashboards show "timeouts" and people blame the network. To see the real error: watch broker metrics (`UnderMinIsrPartitionCount`, `UnderReplicatedPartitions`) and producer WARN logs. Set `delivery.timeout.ms` from your SLA rather than leaving the default.
:::
::::

:::tradeoff[RF=3 with `min.insync.replicas` of 2 or 3]{level=senior}
- `min.insync.replicas=2`: survives **one** broker failure and keeps writing; acked records live on at least 2 machines. The standard for important data.
- `min.insync.replicas=3`: one broker failing or lagging, even during a rolling restart, stops writes.
- `min.insync.replicas=1`: writes always succeed, but a record may live on one machine. To survive two nodes: RF 5, min ISR 3.
:::

### 6.3. Unclean leader election

When a leader dies, the controller picks a new one **from the ISR**, so no committed record is lost. If every ISR replica is dead, you have to choose:

:::tradeoff[`unclean.leader.election.enable`: durability or availability]{level=senior}
- `false` (default): wait for the ISR to return; nothing lost, but the partition **stops reads and writes**. For payments, ledgers.
- `true`: promote an out-of-sync replica now; records it lacked are **lost forever**. For logs, metrics, clickstream.
:::

### 6.4. The idempotent producer: no duplicates, no reordering on retry

Retries cause **duplicates** (the leader wrote the batch but the ack got lost) and **reordering** (`max.in.flight.requests.per.connection` > 1, batch 1 fails and is retried after batch 2). `enable.idempotence=true` (the default since Kafka 3.0, together with `acks=all`) fixes both: each batch carries a **producer id** and a per-partition **sequence number**, and the broker drops duplicates and rejects out-of-order batches.

It only deduplicates **within one producer session**; across sessions you need a `transactional.id`. `send` is asynchronous: `try/catch` won't catch broker errors, only the callback or `future.get()` sees them.

::::deep[Reordering without idempotence, and a sample Java producer for payment events]
Unclean leader election: `false` suits orders too; with `true` consumers may see offsets go backwards. Set it as a broker default and override it per topic.

Idempotence limit: `max.in.flight.requests.per.connection` ≤ 5. `send` returns a `Future<RecordMetadata>`.

Idempotent: doing it many times has the effect of doing it once. A restarted producer gets a new id. `send` only puts the record in a buffer. How transactions work inside (coordinator, control markers, LSO, fencing) is in [the producer internals post](/en/posts/kafka-producer-ben-trong).

:::pitfall[Retries without idempotence reorder records]{level=senior}
With `enable.idempotence=false`, `retries` > 0 and `max.in.flight.requests.per.connection` > 1: batch A sent first fails transiently, batch B sent later succeeds, then A is retried and lands **after** B in the log. For a "top-up" followed by a "withdrawal" on the same account, the consumer sees them in the wrong order. Don't disable idempotence (some old configs or frameworks that override `acks=1` silently disable it); if you must, set `max.in.flight.requests.per.connection=1`.
:::

A producer for payment events, keyed by account id to keep per-account order, handling the outcome in a callback (run against the lab: three records with the same key landed in partition 1, offsets 2, 3 and 4):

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
::::

## Exercises

### Exercise 1: How many partitions?

Topic `clickstream` needs 600 MB/s at peak. One producer writes about 100 MB/s into a single partition, and one consumer processes 30 MB/s. Load is expected to double within 2 years. Pick a partition count.

::::deep[Solution to Exercise 1]
Today: max(600/100, 600/30) = max(6, 20) = 20 partitions, with consumers as the limit. With double the load in 2 years: 1,200/30 = 40. Since you can't shrink and growing breaks per-key ordering, go with about 40–48 partitions from the start (48 divides by 2, 3, 4, 6, 8 and 12, which makes balancing consumers easy). Start with about 20 consumers and scale towards 48 as needed.
::::

### Exercise 2: Losing brokers

The topic has RF=3. For each setting: when **one** broker dies, can an `acks=all` producer still write? What about **two**? Can acknowledged records be lost?

| | `min.insync.replicas=1` | `min.insync.replicas=2` | `min.insync.replicas=3` |
| --- | --- | --- | --- |
| 1 broker down | | | |
| 2 brokers down | | | |

::::deep[Solution to Exercise 2]
| | `min.insync.replicas=1` | `min.insync.replicas=2` | `min.insync.replicas=3` |
| --- | --- | --- | --- |
| 1 broker down | Writes succeed | Writes succeed | **Writes fail** |
| 2 brokers down | Writes succeed, but records live on one machine | Writes fail | Writes fail |

A record acknowledged with `acks=all` lives on every replica in the ISR at that moment, so it's only lost if all of them are lost before flushing, or if unclean leader election is enabled. With min ISR 1 after two brokers die, losing the last machine loses data. (With KRaft controllers co-located on the same 3 nodes, losing 2 nodes also loses the controller quorum, so no new leader can be elected; production clusters should run dedicated controllers.)
::::

### Exercise 3: Keeping per-account order

A wallet service publishes `TOPUP`, `PAYMENT` and `REFUND` events to a 12-partition topic `wallet-transactions`. The balance consumer sometimes sees a `REFUND` before the `PAYMENT` it refunds. Find likely causes and fixes.

::::deep[Solution to Exercise 3]
Common causes:

1. The producer sets no key, so records spread over partitions handled in parallel by different consumers.
2. The key is `transaction_id` for `PAYMENT` but `refund_id` for `REFUND`, so they land in different partitions.
3. Idempotence is disabled and retries happen with several in-flight requests.
4. The consumer processes records of one partition in parallel with a thread pool.

Fix: use **the same key for every event that must stay ordered relative to the others**, here `account_id`, since per-account order is what the balance needs; keep `enable.idempotence=true`; a consumer that wants parallelism within a partition must parallelise by key, not by record.
::::

## Remember

- [ ] "Fast" means throughput; `linger.ms` trades latency for it.
- [ ] The four broker-side reasons, and when zero-copy is disabled.
- [ ] Why adding partitions breaks per-key ordering; size partitions up front.
- [ ] The three settings against data loss; `acks=1` voids `min.insync.replicas`.
- [ ] Tell the ISR, the high watermark and unclean leader election apart.
- [ ] How the idempotent producer stops duplicates and reordering: producer id + sequence.

## Useful phrases for interviews

- "Kafka isn't low-latency by design; it trades a few milliseconds of latency for throughput."
- "Each partition is an append-only log, so both reads and writes are sequential."
- "The broker acks from the page cache without fsync — durability comes from replication, not from the disk."
- "For payment topics I'd use replication factor three, `min.insync.replicas` two, and `acks=all` on every producer."
- "`min.insync.replicas` is ignored for `acks=1`, so it only protects producers that ask for it."
- "We key by account id so all events for an account land in one partition and stay ordered."
- "Adding partitions remaps keys, so we size the topic for two years of growth up front."
- "With TLS, zero-copy is off, so we budget extra broker CPU."
