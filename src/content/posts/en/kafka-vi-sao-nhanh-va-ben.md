---
title: "Why Kafka is fast and durable: the log, zero-copy, batching and replication"
description: "Kafka isn't 'fast' in the low-latency sense; it's built for throughput: an append-only log with sequential I/O, zero-copy, writes to the page cache without fsync, cheap consumers thanks to offsets, client-side batching and compression, partitions and consumer groups. Then durability: replication, ISR, the high watermark, acks, min.insync.replicas, unclean leader election and ELR on Kafka 4.x (KRaft only); plus how to review producer config an AI wrote."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [kafka, zero-copy, replication, in-sync-replicas, partitioning, consumer-group]
---

> **Kafka and message brokers** series: [1. Message brokers: four problems with request-response and how to choose a broker](/en/posts/message-broker-va-cach-chon) · **2. Why Kafka is fast and durable: the log, zero-copy, batching and replication** · [3. Tuning Kafka for your goal: throughput, latency, durability, availability](/en/posts/cau-hinh-kafka-theo-muc-tieu)

:::summary
```mermaid
flowchart TB
  P["Producer: batch, compress, key"] --> L["Leader: append to the page cache"]
  L --> F["Followers fetch: ISR"]
  F --> HW["High watermark advances, ACK"]
  L -->|"sendfile"| C["Consumer reads by offset"]
```

- Kafka trades a few ms of latency for throughput: batching, waiting `linger.ms`, compressing whole batches.
- Brokers are fast thanks to an append-only log, **zero-copy** `sendfile`, writing to the page cache without fsync, and storing only offsets.
- Partitions are the unit of parallelism; order is guaranteed only **within a partition**; adding partitions moves keys.
- Durability comes from replication: `replication.factor=3` + `min.insync.replicas=2` + `acks=all` on **every** producer.
- `acks=1` ignores `min.insync.replicas`; with too few in-sync replicas, the app only sees `TimeoutException`.

**Read on if:** you have to explain "no fsync, yet durable", choose a partition count, or review AI-written producer configs for money flows.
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

## 1. The problem

An `acks=1` producer sends 300,000 messages at 20,000/second; both followers fall 3 seconds behind and then the leader is killed. Reading the topic back: **60,640 acknowledged messages are gone**, and the producer reported no error. The same scenario with `acks=all`: zero lost.

## 2. Key idea

The broker does as little as possible. Durability doesn't come from the disk but from **copying the record to several machines before the ACK**. Like an append-only notebook with three copies in three rooms; readers only remember which page they're on.

| Design decision | Gain | Cost |
| --- | --- | --- |
| Append-only log, sequential I/O | the disk stops being the bottleneck | no in-place updates or per-record deletes |
| Zero-copy `sendfile` | no copies through user space | lost with TLS or when the broker must recompress |
| Write to page cache, no fsync | the ACK doesn't wait on disk | one broker losing power loses data |
| Batching, client-side compression | fewer requests, less bandwidth | a few ms more latency |
| Replication, ISR, `acks=all` | losing a machine loses no records | too few replicas stops writes |

"Fast" means **high throughput**, not the lowest latency.

### 2.1 What to choose for your topic?

Ask: how many machines hold an acknowledged record, and how many brokers can go down before writes stop.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| `acks=all` + RF 3 + `min.insync.replicas=2` | money, orders, ledgers | only one service sets it while others stay on `acks=1` |
| `acks=1` | logs and metrics where loss is acceptable | data you've told users was "saved" |
| Unclean leader election on | clickstream, metrics | payments: a replica outside the ISR becomes leader and what it lacks is gone for good |
| Adding partitions while running | topics without keys | you need per-key order |

The **ISR** are replicas keeping up with the leader within `replica.lag.time.max.ms` (30 s).

## 3. In Java

A producer for payment events: the account id is the key, to keep per-account order.

```java
var props = new Properties();
props.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, "kafka-1:9092,kafka-2:9092");
props.put(ProducerConfig.ACKS_CONFIG, "all");                 // wait for every ISR replica
props.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true);    // retries don't duplicate or reorder
props.put(ProducerConfig.LINGER_MS_CONFIG, 10);
props.put(ProducerConfig.COMPRESSION_TYPE_CONFIG, "lz4");
props.put(ProducerConfig.DELIVERY_TIMEOUT_MS_CONFIG, 60_000);

try (var producer = new KafkaProducer<String, String>(props, new StringSerializer(), new StringSerializer())) {
    var record = new ProducerRecord<>("payments", "acc-42", "{\"type\":\"TOPUP\",\"amount\":200000}");
    producer.send(record, (meta, ex) -> {
        if (ex != null) log.error("publish failed", ex);   // alert, or let the outbox resend
        else log.info("partition={} offset={}", meta.partition(), meta.offset());
    });
}
// 3 records with key acc-42: same partition, increasing offsets
```

In every client (librdkafka for Go, .NET, Python), `send` is asynchronous: errors only show up in callbacks or promises.

::::deep[Why it's durable without fsync, and why adding partitions breaks order]
- The broker ACKs once the record is in the **page cache**, without calling `fsync`; the OS flushes later. One broker losing power may lose unflushed data, but with `acks=all` the record already sits on at least `min.insync.replicas` machines: you'd have to lose both at once.
- Sequential I/O beats random I/O by hundreds of times on HDDs. Each partition is a set of append-only **segments** (1 GB by default) with offset and time indexes.
- **Zero-copy** works because batches on disk are already in wire format; brokers need a large page cache so consumers read the log tail from RAM.
- Consumers don't delete on read: each group only stores offsets in `__consumer_offsets`, so extra groups are nearly free and replay is possible.
- The partitioner computes `murmur2(key) % partitions`. Going from 3 to 6 may move key `acc-42` to another partition: new events get processed before old ones still in the old partition. Partitions can't be reduced.
- Kafka 4.0 removed ZooKeeper entirely; metadata is managed by a controller quorum (KRaft).
::::

## 4. Working with AI

**Hand to AI:** a 3-broker Docker lab that kills the leader and counts lost records.

**Check in AI-written code:**

- [ ] Every producer writing to money topics uses `acks=all`, not just the service you're looking at.
- [ ] Topics have RF 3 and `min.insync.replicas=2`; unclean election is off.
- [ ] `send` callbacks handle errors instead of being empty.
- [ ] Partitions of keyed topics aren't increased in production without a migration plan.

## 5. Exercises

### Exercise 1: Review a "durable" setup

Topic `payments` has `replication.factor=3` and `min.insync.replicas=2`. The AI reports "durability configured". The `billing` service uses `acks=all`; the `refund` service (written later, AI-generated) uses an old template default: `acks=1`. Is `refund`'s data durable? Prove it, fix it.

::::deep[Solution to Exercise 1]
No. `min.insync.replicas` only applies to `acks=all` producers; an `acks=1` producer is ACKed as soon as the leader writes to its page cache, regardless of followers. If the leader dies before followers copy the record, an acknowledged record is lost.

Proof: in a 3-broker lab, have `refund` send 300,000 records, pause both followers (`docker pause`), kill the leader, and count: tens of thousands missing, no producer error.

Fix: `acks=all` (with idempotence) for **every** producer writing that topic; check it with a script scanning service configs, and in review.
::::

### Exercise 2: Read a writes-stopped incident

During a rolling restart of broker 2, `acks=all` producers on `payments` report `TimeoutException` en masse; broker logs show `NotEnoughReplicasException`. The topic has RF 3 and `min.insync.replicas=3`. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** min ISR equals RF. With one broker restarting, the ISR is 2 < 3, so every `acks=all` write is rejected. The client only sees `TimeoutException` after retrying for `delivery.timeout.ms`.
- **15 minutes:** wait for broker 2 to rejoin the ISR, or temporarily lower the topic's `min.insync.replicas` to 2 with `kafka-configs --alter`.
- **Root fix:** `min.insync.replicas=2` with RF 3: one broker can be down and writes continue, without losing acknowledged records. Add an alert on `UnderMinIsrPartitionCount`.
::::

## Summary

- Kafka trades a few ms of latency for throughput: batching, `linger.ms`, compression.
- An append-only log, zero-copy, the page cache and offset-only consumers make brokers fast.
- Order exists only within a partition; adding partitions moves keys.
- Durable with RF 3 + min ISR 2 + `acks=all` on every producer.
- `acks=1` ignores min ISR; min ISR equal to RF stops writes when one broker is down.

Read more: [Part 3: Tuning Kafka for your goal](/en/posts/cau-hinh-kafka-theo-muc-tieu).

## Useful phrases for interviews

- "Kafka isn't low-latency by design; it trades a few milliseconds of latency for throughput."
- "Each partition is an append-only log, so both reads and writes are sequential."
- "The broker acks from the page cache without fsync — durability comes from replication, not from the disk."
- "For payment topics I'd use replication factor three, `min.insync.replicas` two, and `acks=all` on every producer."
- "`min.insync.replicas` is ignored for `acks=1`, so it only protects producers that ask for it."
- "We key by account id so all events for an account land in one partition and stay ordered."
- "Adding partitions remaps keys, so we size the topic for two years of growth up front."
- "With TLS, zero-copy is off, so we budget extra broker CPU."
